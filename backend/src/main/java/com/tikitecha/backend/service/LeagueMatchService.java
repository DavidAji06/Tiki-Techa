package com.tikitecha.backend.service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.tikitecha.backend.model.GamePlan;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeagueLineup;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.MatchEvent;
import com.tikitecha.backend.model.MatchEventType;
import com.tikitecha.backend.model.MatchPerformance;
import com.tikitecha.backend.model.MatchType;
import com.tikitecha.backend.model.PlayerGameweek;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.PrivateLeague;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.LeagueFixtureRepository;
import com.tikitecha.backend.repository.LeagueLineupRepository;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchPerformanceRepository;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.PlayerGameweekRepository;

/** Plays one league match from the lineups that were locked at the deadline. */
@Service
class LeagueMatchService {

    private final MatchService matchService;
    private final MatchRepository matchRepository;
    private final MatchEventRepository matchEventRepository;
    private final MatchPerformanceRepository performanceRepository;
    private final LeagueFixtureRepository fixtureRepository;
    private final LeagueLineupRepository lineupRepository;
    private final PlayerGameweekRepository playerGameweekRepository;
    private final TransactionTemplate transactionTemplate;

    LeagueMatchService(MatchService matchService, MatchRepository matchRepository, MatchEventRepository matchEventRepository,
                       MatchPerformanceRepository performanceRepository, LeagueFixtureRepository fixtureRepository,
                       LeagueLineupRepository lineupRepository, PlayerGameweekRepository playerGameweekRepository,
                       PlatformTransactionManager transactionManager) {
        this.matchService = matchService;
        this.matchRepository = matchRepository;
        this.matchEventRepository = matchEventRepository;
        this.performanceRepository = performanceRepository;
        this.fixtureRepository = fixtureRepository;
        this.lineupRepository = lineupRepository;
        this.playerGameweekRepository = playerGameweekRepository;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /**
     * Everything known about one side of a league match.
     *
     * @param clubForm see LeagueRatings.clubForm; empty for AI managers
     * @param points the real points each starter scored in the gameweek, as far as it has been played
     * @param strength before the game plan is added
     */
    record Side(Squad squad, List<SquadPlayer> xi, Map<Integer, Double> clubForm, Map<Integer, Integer> points,
                LeagueRatings.Strength strength) {}

    /** The side as it was locked. */
    Side lockedSide(LeagueFixture fixture, LeaguePlace place) {
        List<LeagueLineup> lineup = lineupRepository.find(place.getId(), fixture.getGameweek());
        Squad squad = lineup.isEmpty() ? place.getSquad() : lineup.get(0).getSquad();
        return side(fixture, squad, lineup.stream()
                .map(l -> SquadPlayer.starter(squad, l.getPlayer(), l.isCaptain())).toList());
    }

    Side side(LeagueFixture fixture, Squad squad, List<SquadPlayer> xi) {
        if (fixture.getType() == MatchType.SEASON) {
            Map<Integer, Double> form = clubForm(squad, fixture.getLeague().getPrivateLeague());
            return new Side(squad, xi, form, Map.of(), LeagueRatings.season(xi, form));
        }
        Map<Integer, Integer> points = playerGameweekRepository.findByGameweekAndPlayerIdIn(fixture.getGameweek(),
                        xi.stream().map(sp -> sp.getPlayer().getId()).toList()).stream()
                .collect(Collectors.toMap(PlayerGameweek::getPlayerId, PlayerGameweek::getPoints));
        return new Side(squad, xi, Map.of(), points, LeagueRatings.gameweek(xi, points));
    }

    /** Each league has its own club form. privateLeague is null for the colour leagues. */
    Map<Integer, Double> clubForm(Squad squad, PrivateLeague privateLeague) {
        return squad.isAi() ? Map.of() : LeagueRatings.clubForm(performanceRepository.findLeagueRatings(squad.getId(),
                privateLeague == null ? 0 : privateLeague.getId()));
    }

    void play(LeagueFixture fixture) {
        Side home = lockedSide(fixture, fixture.getHome());
        Side away = lockedSide(fixture, fixture.getAway());
        LeagueRatings.Strength h = home.strength().with(fixture.getHomePlan());
        LeagueRatings.Strength a = away.strength().with(fixture.getAwayPlan());
        boolean season = fixture.getType() == MatchType.SEASON;
        boolean realManager = !home.squad().isAi() || !away.squad().isAi();

        // only the colour leagues move prices: anyone can open a private league, and the play-off is for honour.
        // the HTTP call runs before the transaction opens, so a slow or hung valuation service never holds a
        // database connection or row locks
        Map<Integer, Double> predictions = realManager && fixture.getLeague().getColours() != null
                ? matchService.fetchPredictions(home.xi(), away.xi()) : null;

        transactionTemplate.executeWithoutResult(status -> {
            LeagueFixture current = fixtureRepository.findWhole(fixture.getId()).orElseThrow();
            if (current.getMatch() != null) {
                return;
            }
            Match match = new Match();
            match.setType(fixture.getType());
            match.setGameweek(fixture.getKickoff() == null ? fixture.getGameweek() : null);
            if (fixture.getLeague().getPrivateLeague() != null) {
                match.setPrivateLeagueId(fixture.getLeague().getPrivateLeague().getId());
            }
            if (fixture.getLeague().isPlayOff()) {
                match.setPlayOff(fixture.getLeague().getSeason().getNumber());
            }
            if (!season) {
                match.setPoints(total(home), total(away));
            }
            match.setHomeSquad(home.squad());
            match.setAwaySquad(away.squad());
            match.setHomeScore(goals(season, home, h.attack(), a.defense()));
            match.setAwayScore(goals(season, away, a.attack(), h.defense()));
            match.setHomeBasis(h.attack(), h.defense(), fixture.getHomePlan());
            match.setAwayBasis(a.attack(), a.defense(), fixture.getAwayPlan());
            match.setPlayedAt(LocalDateTime.now());
            match.setPricesUpdated(predictions != null);
            matchRepository.save(match);
            current.setMatch(match);

            if (!realManager) {
                return; // nobody can open a match between two AI managers, so only its score is kept
            }
            List<MatchEvent> events = season
                    ? matchService.generateMatchEvents(match, match.getHomeScore(), match.getAwayScore(), home.xi(), away.xi())
                    : gameweekGoals(match, home, away);
            for (boolean homeSide : new boolean[] {true, false}) {
                Side side = homeSide ? home : away;
                List<MatchPerformance> performances = matchService.savePerformances(match, homeSide, side.xi(), events);
                for (MatchPerformance p : performances) {
                    Integer id = p.getPlayer().getId();
                    if (season) {
                        p.setClubForm(side.clubForm().getOrDefault(id, 0.0));
                    } else {
                        int points = side.points().getOrDefault(id, 0);
                        p.setGameweekPoints(points);
                        p.setRating(PerformanceRatings.rateGameweek(points));
                    }
                }
                performanceRepository.saveAll(performances);
            }
            if (predictions != null) {
                matchService.updatePlayerValuations(match, predictions, events.stream()
                        .filter(e -> e.getEventType() == MatchEventType.GOAL).map(e -> e.getPlayer().getId()).toList());
            }
        });
    }

    /** The real points an XI scored in the gameweek, everyone counted once. */
    static int total(Side side) {
        return side.points().values().stream().mapToInt(Integer::intValue).sum();
    }

    private static int goals(boolean season, Side side, double attack, double opponentDefense) {
        if (side.xi().stream().noneMatch(MatchService::isAttacker)) {
            return 0; // nobody left up front to score them
        }
        return season ? MatchService.samplePoissonGoals(MatchService.calculateExpectedGoals(attack, opponentDefense))
                : LeagueRatings.gameweekGoals(attack, opponentDefense);
    }

    /** The score is already decided; the goals go mostly to the attackers who scored the most real points. No invented cards. */
    private List<MatchEvent> gameweekGoals(Match match, Side home, Side away) {
        List<MatchEvent> events = new ArrayList<>();
        MatchService.generateGoalEvents(match, true, match.getHomeScore(), home.xi(), byPoints(home), events);
        MatchService.generateGoalEvents(match, false, match.getAwayScore(), away.xi(), byPoints(away), events);
        return matchEventRepository.saveAll(events);
    }

    private static ToDoubleFunction<SquadPlayer> byPoints(Side side) {
        return sp -> {
            int points = Math.max(0, side.points().getOrDefault(sp.getPlayer().getId(), 0));
            return points * points + 0.01; // someone has to score even if nobody did well
        };
    }

    /** An AI manager looks at both teams like anyone else would; weaker ones often guess. */
    GamePlan planFor(Side own, Side opponent, double roll) {
        double strength = own.squad().getLeagueStrength() == null ? 0.5 : own.squad().getLeagueStrength();
        if (roll > strength) {
            return GamePlan.values()[(int) (roll * 1000) % GamePlan.values().length];
        }
        double mine = own.strength().attack() + own.strength().defense();
        double theirs = opponent.strength().attack() + opponent.strength().defense();
        // the better side wants an open game, the weaker one wants few goals so that luck can help
        return mine > theirs * 1.15 ? GamePlan.ATTACK : mine < theirs / 1.15 ? GamePlan.DEFEND : GamePlan.BALANCED;
    }
}
