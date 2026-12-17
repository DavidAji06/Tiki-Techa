package com.tikitecha.backend.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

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
    public record SeasonInfo(int number, int firstGameweek, int lastGameweek, OffsetDateTime startsAt) {}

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
     */
    public record LeagueInfo(SeasonInfo season, Colours colours, int division, boolean joined, List<LeagueTable.Row> table,
                             List<FixtureInfo> fixtures, Map<Integer, Double> clubForm) {}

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

    /** Empty if this manager has no colours yet, or no season has been opened. */
    public Optional<LeagueInfo> leagueOf(Squad squad) {
        Map<Integer, GameweekWindow> gameweeks = gameweeks();
        Optional<LeaguePlace> mine = placeRepository.findCurrent(squad.getId()).stream().findFirst();
        Optional<League> league = mine.map(LeaguePlace::getLeague).or(() -> leagueToJoin(squad.getUser().getColours()));
        return league.map(l -> {
            Season season = l.getSeason();
            GameweekWindow first = gameweeks.get(season.getFirstGameweek());
            List<FixtureInfo> fixtures = mine.map(place -> fixtureRepository.findByPlace(place.getId()).stream()
                    .map(f -> info(f, place, gameweeks)).toList()).orElse(List.of());
            return new LeagueInfo(new SeasonInfo(season.getNumber(), season.getFirstGameweek(), season.getLastGameweek(),
                    first == null ? null : first.firstKickoff()), l.getColours(), l.getDivision(), mine.isPresent(),
                    seasonService.table(l), fixtures, leagueMatchService.clubForm(squad, null));
        });
    }

    private Optional<League> leagueToJoin(Colours colours) {
        return colours == null ? Optional.empty() : seasonRepository.findByFinishedFalseOrderByNumber().stream().findFirst()
                .flatMap(s -> leagueRepository.findBySeasonIdAndColoursOrderByDivision(s.getId(), colours).stream()
                        .reduce((first, last) -> last));
    }

    Map<Integer, GameweekWindow> gameweeks() {
        return realFixtureRepository.findGameweeks().stream().collect(Collectors.toMap(GameweekWindow::gameweek, w -> w));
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
        return mine(squad, fixtureId).map(m -> new Preview(info(m.fixture(), m.place(), gameweeks()),
                side(m.fixture(), m.fixture().getHome()), side(m.fixture(), m.fixture().getAway())));
    }

    /** @throws IllegalStateException once the deadline has passed */
    public boolean choosePlan(Squad squad, Long fixtureId, GamePlan plan) {
        Optional<Mine> found = mine(squad, fixtureId);
        if (found.isEmpty()) {
            return false;
        }
        LeagueFixture fixture = found.get().fixture();
        OffsetDateTime deadline = deadline(fixture, gameweeks());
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
