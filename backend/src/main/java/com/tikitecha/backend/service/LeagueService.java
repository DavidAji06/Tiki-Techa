package com.tikitecha.backend.service;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;

import com.tikitecha.backend.dto.GameweekWindow;
import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.GamePlan;
import com.tikitecha.backend.model.League;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.MatchType;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Season;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.FixtureRepository;
import com.tikitecha.backend.repository.LeagueFixtureRepository;
import com.tikitecha.backend.repository.LeaguePlaceRepository;
import com.tikitecha.backend.repository.LeagueRepository;
import com.tikitecha.backend.repository.SeasonRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;

/** The colour league as one manager sees it. SeasonService is what runs it. */
@Service
public class LeagueService {

    private final SeasonRepository seasonRepository;
    private final LeagueRepository leagueRepository;
    private final LeaguePlaceRepository placeRepository;
    private final LeagueFixtureRepository fixtureRepository;
    private final FixtureRepository realFixtureRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final SeasonService seasonService;
    private final LeagueMatchService leagueMatchService;

    /** startsAt is the first deadline. */
    public record SeasonInfo(int number, int firstGameweek, int lastGameweek, OffsetDateTime startsAt, boolean finished) {}

    /** Where I finished in my latest season that is over. champion: I won the side's title. */
    public record Finish(int season, Colours colours, int division, int position, int places, boolean champion) {}

    /** Who would go up and down if the season ended now. Empty if the side has a single division. */
    public record Movement(List<Long> up, List<Long> down) {}

    /**
     * One of my matches in a colour or private league.
     *
     * @param gameweek the matchday, in a league that plays every evening
     * @param deadline when my XI, captain and game plan are locked: the gameweek's first real kick-off, or that
     *                 evening's. A Season Match is played there and then
     * @param lastKickoff the gameweek's last real kick-off; a Gameweek Match is played once that match is over
     * @param match the result, or null. An AI manager played it if I took over the place later
     */
    public record FixtureInfo(Long id, int gameweek, MatchType type, boolean home, Long opponentSquadId, String opponentUsername,
                              boolean opponentAi, OffsetDateTime deadline, OffsetDateTime lastKickoff, boolean locked,
                              GamePlan plan, Match match) {}

    /**
     * @param joined false if I'm only looking: I get a place once I have a full starting XI
     * @param clubForm what my players' recent league matches add to their numbers in a Season Match, by player id
     * @param championSquadId the side's champion, once the season is over and if this is the first division
     * @param previous null if I have never finished a season
     */
    public record LeagueInfo(SeasonInfo season, Colours colours, int division, boolean joined, List<LeagueTable.Row> table,
                             List<FixtureInfo> fixtures, Map<Integer, Double> clubForm, Long championSquadId,
                             Movement movement, Finish previous) {}

    /** number is what counts for him: his share of the rating in a Season Match, his real points in a Gameweek Match. */
    public record Starter(Player player, boolean captain, double number, double clubForm) {}

    /** attack and defense are before any game plan. */
    public record SideInfo(Long squadId, String username, boolean ai, double attack, double defense, List<Starter> xi) {}

    public record Preview(FixtureInfo fixture, SideInfo home, SideInfo away) {}

    public LeagueService(SeasonRepository seasonRepository, LeagueRepository leagueRepository,
                         LeaguePlaceRepository placeRepository, LeagueFixtureRepository fixtureRepository,
                         FixtureRepository realFixtureRepository, SquadPlayerRepository squadPlayerRepository,
                         SeasonService seasonService, LeagueMatchService leagueMatchService) {
        this.seasonRepository = seasonRepository;
        this.leagueRepository = leagueRepository;
        this.placeRepository = placeRepository;
        this.fixtureRepository = fixtureRepository;
        this.realFixtureRepository = realFixtureRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.seasonService = seasonService;
        this.leagueMatchService = leagueMatchService;
    }

    /**
     * The season I'm playing, or the one I'd join. Between seasons, the one I last played or, if I haven't, my
     * side's first division. Empty if this manager has no colours yet, or no season has been opened.
     */
    public Optional<LeagueInfo> leagueOf(Squad squad) {
        Map<Integer, GameweekWindow> gameweeks = realFixtureRepository.gameweekWindows();
        Colours colours = squad.getUser().getColours();
        List<LeaguePlace> history = placeRepository.findHistory(squad.getId());
        Optional<LeaguePlace> lastFinished = history.stream().filter(p -> p.getLeague().getSeason().isFinished()).findFirst();

        // my place this season; failing that, the league I'd join; failing that, my last season if it's over;
        // failing that, my side's top division
        LeaguePlace mine = placeRepository.findCurrent(squad.getId()).stream().findFirst().orElse(null);
        League league = mine != null ? mine.getLeague() : leagueToJoin(colours).orElse(null);
        if (league == null) {
            mine = history.stream().findFirst().filter(p -> p.getLeague().getSeason().isFinished()).orElse(null);
            league = mine != null ? mine.getLeague() : latestTopDivision(colours).orElse(null);
        }
        if (league == null) {
            return Optional.empty();
        }

        Season season = league.getSeason();
        GameweekWindow first = gameweeks.get(season.getFirstGameweek());
        LeaguePlace place = mine;
        List<FixtureInfo> fixtures = mine == null ? List.of()
                : fixtureRepository.findByPlace(mine.getId()).stream().map(f -> info(f, place, gameweeks)).toList();
        return Optional.of(new LeagueInfo(new SeasonInfo(season.getNumber(), season.getFirstGameweek(), season.getLastGameweek(),
                season.isFinished() || first == null ? null : first.firstKickoff(), season.isFinished()),
                league.getColours(), league.getDivision(), mine != null, seasonService.table(league), fixtures,
                leagueMatchService.clubForm(squad, null), league.getChampion() == null ? null : league.getChampion().getId(),
                season.isFinished() ? new Movement(List.of(), List.of()) : movement(league),
                lastFinished.map(this::finish).orElse(null)));
    }

    private Optional<League> latestTopDivision(Colours colours) {
        return colours == null ? Optional.empty() : seasonRepository.findFirstByOrderByNumberDesc()
                .flatMap(s -> leagueRepository.findBySeasonIdAndColoursOrderByDivision(s.getId(), colours).stream().findFirst());
    }

    private Finish finish(LeaguePlace place) {
        League league = place.getLeague();
        List<LeagueTable.Row> table = seasonService.table(league);
        int position = 1 + table.stream().map(LeagueTable.Row::squadId).toList().indexOf(place.getSquad().getId());
        return new Finish(league.getSeason().getNumber(), league.getColours(), league.getDivision(), position, table.size(),
                league.getChampion() != null && league.getChampion().getId().equals(place.getSquad().getId()));
    }

    /** Promotion and relegation as things stand, worked out the same way as at the end of the season. */
    private Movement movement(League league) {
        List<League> divisions = leagueRepository.findBySeasonIdAndColoursOrderByDivision(league.getSeason().getId(), league.getColours());
        if (divisions.size() < 2) {
            return new Movement(List.of(), List.of());
        }
        List<List<Long>> real = divisions.stream().map(d -> seasonService.table(d).stream()
                .filter(r -> !r.ai()).map(LeagueTable.Row::squadId).toList()).toList();
        List<List<Long>> next = Promotion.next(real, List.of(), FixtureList.PLACES);
        List<Long> up = new ArrayList<>();
        List<Long> down = new ArrayList<>();
        for (int d = 0; d < next.size(); d++) {
            for (Long squadId : next.get(d)) {
                if (real.get(league.getDivision() - 1).contains(squadId)) {
                    if (d + 1 < league.getDivision()) up.add(squadId);
                    else if (d + 1 > league.getDivision()) down.add(squadId);
                }
            }
        }
        return new Movement(up, down);
    }

    private Optional<League> leagueToJoin(Colours colours) {
        return colours == null ? Optional.empty() : seasonRepository.findByFinishedFalseOrderByNumber().stream().findFirst()
                .flatMap(s -> leagueRepository.findBySeasonIdAndColoursOrderByDivision(s.getId(), colours).stream()
                        .reduce((first, last) -> last));
    }

    static FixtureInfo info(LeagueFixture f, LeaguePlace mine, Map<Integer, GameweekWindow> gameweeks) {
        boolean home = f.getHome().getId().equals(mine.getId());
        Squad opponent = (home ? f.getAway() : f.getHome()).getSquad();
        GameweekWindow window = gameweeks.get(f.getGameweek());
        return new FixtureInfo(f.getId(), f.getGameweek(), f.getType(), home, opponent.getId(), opponent.getUser().getUsername(),
                opponent.isAi(), deadline(f, gameweeks), window == null || f.getKickoff() != null ? null : window.lastKickoff(),
                f.isLocked(), home ? f.getHomePlan() : f.getAwayPlan(), f.getMatch());
    }

    private static OffsetDateTime deadline(LeagueFixture f, Map<Integer, GameweekWindow> gameweeks) {
        if (f.getKickoff() != null) {
            return f.getKickoff();
        }
        GameweekWindow window = gameweeks.get(f.getGameweek());
        return window == null ? null : window.firstKickoff();
    }

    /** Both sides of one of my fixtures, with the number that counts for each starter. Empty if it isn't mine. */
    public Optional<Preview> preview(Squad squad, Long fixtureId) {
        return mine(squad, fixtureId).map(m -> new Preview(info(m.fixture(), m.place(), realFixtureRepository.gameweekWindows()),
                side(m.fixture(), m.fixture().getHome()), side(m.fixture(), m.fixture().getAway())));
    }

    /** @throws IllegalStateException once the deadline has passed */
    public boolean choosePlan(Squad squad, Long fixtureId, GamePlan plan) {
        Optional<Mine> found = mine(squad, fixtureId);
        if (found.isEmpty()) {
            return false;
        }
        LeagueFixture fixture = found.get().fixture();
        OffsetDateTime deadline = deadline(fixture, realFixtureRepository.gameweekWindows());
        if (fixture.isLocked() || deadline != null && !deadline.isAfter(OffsetDateTime.now())) {
            throw new IllegalStateException("The deadline has passed, so this game plan can't change");
        }
        // one column at a time: the opponent may be choosing theirs at this very moment
        if (fixture.getHome().getId().equals(found.get().place().getId())) {
            fixtureRepository.updateHomePlan(fixtureId, plan);
        } else {
            fixtureRepository.updateAwayPlan(fixtureId, plan);
        }
        return true;
    }

    private record Mine(LeagueFixture fixture, LeaguePlace place) {}

    private Optional<Mine> mine(Squad squad, Long fixtureId) {
        return fixtureRepository.findWhole(fixtureId).flatMap(f ->
                f.getHome().getSquad().getId().equals(squad.getId()) ? Optional.of(new Mine(f, f.getHome()))
                        : f.getAway().getSquad().getId().equals(squad.getId()) ? Optional.of(new Mine(f, f.getAway()))
                        : Optional.empty());
    }

    private SideInfo side(LeagueFixture fixture, LeaguePlace place) {
        LeagueMatchService.Side side = fixture.isLocked() ? leagueMatchService.lockedSide(fixture, place)
                : leagueMatchService.side(fixture, place.getSquad(),
                        LineupRules.playableXI(squadPlayerRepository.findBySquadId(place.getSquad().getId())));
        return new SideInfo(side.squad().getId(), side.squad().getUser().getUsername(), side.squad().isAi(),
                side.strength().attack(), side.strength().defense(), side.xi().stream().map(sp -> {
                    Player p = sp.getPlayer();
                    double form = side.clubForm().getOrDefault(p.getId(), 0.0);
                    double number = fixture.getType() == MatchType.GAMEWEEK ? side.points().getOrDefault(p.getId(), 0)
                            : MatchService.isAttacker(sp) ? p.getGoalsScored() + p.getAssists() : p.getCleanSheets();
                    return new Starter(p, sp.isCaptain(), number, form);
                }).toList());
    }
}
