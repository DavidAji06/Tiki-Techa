package com.tikitecha.backend.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.tikitecha.backend.dto.Deadline;
import com.tikitecha.backend.dto.GameweekWindow;
import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.League;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeagueLineup;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.MatchType;
import com.tikitecha.backend.model.Season;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.FixtureRepository;
import com.tikitecha.backend.repository.LeagueFixtureRepository;
import com.tikitecha.backend.repository.LeagueLineupRepository;
import com.tikitecha.backend.repository.LeaguePlaceRepository;
import com.tikitecha.backend.repository.LeagueRepository;
import com.tikitecha.backend.repository.PlayerGameweekRepository;
import com.tikitecha.backend.repository.SeasonRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;

/**
 * Runs every league: locks lineups at each deadline and plays the matches. For the colour leagues it also
 * opens seasons and finds new managers a place; PrivateLeagueService does that for private ones. Every step looks at what is already stored, so it can stop anywhere and carry on later.
 * Methods that change anything are synchronized: one backend runs the leagues.
 */
@Service
public class SeasonService {

    private static final Logger log = LoggerFactory.getLogger(SeasonService.class);

    /** If the real data never says a match is over (it was abandoned, say), the gameweek counts as done after this. */
    private static final Duration GIVE_UP_WAITING = Duration.ofDays(3);

    /** Promotion and relegation wait for the final tables, but results still missing this close to the next season don't hold it up. */
    private static final Duration WAIT_FOR_FINAL_TABLES = Duration.ofHours(24);

    private final Random random = new Random();
    private final SeasonRepository seasonRepository;
    private final LeagueRepository leagueRepository;
    private final LeaguePlaceRepository placeRepository;
    private final LeagueFixtureRepository fixtureRepository;
    private final LeagueLineupRepository lineupRepository;
    private final FixtureRepository realFixtureRepository;
    private final PlayerGameweekRepository playerGameweekRepository;
    private final SquadRepository squadRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final LeagueAiService leagueAiService;
    private final LeagueMatchService leagueMatchService;
    private final TransactionTemplate transactionTemplate;

    public SeasonService(SeasonRepository seasonRepository, LeagueRepository leagueRepository,
                         LeaguePlaceRepository placeRepository, LeagueFixtureRepository fixtureRepository,
                         LeagueLineupRepository lineupRepository, FixtureRepository realFixtureRepository,
                         PlayerGameweekRepository playerGameweekRepository, SquadRepository squadRepository,
                         SquadPlayerRepository squadPlayerRepository, LeagueAiService leagueAiService,
                         LeagueMatchService leagueMatchService, PlatformTransactionManager transactionManager) {
        this.seasonRepository = seasonRepository;
        this.leagueRepository = leagueRepository;
        this.placeRepository = placeRepository;
        this.fixtureRepository = fixtureRepository;
        this.lineupRepository = lineupRepository;
        this.realFixtureRepository = realFixtureRepository;
        this.playerGameweekRepository = playerGameweekRepository;
        this.squadRepository = squadRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.leagueAiService = leagueAiService;
        this.leagueMatchService = leagueMatchService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /** Does whatever is due. Called every half minute. */
    public synchronized void run(OffsetDateTime now) {
        Map<Integer, GameweekWindow> gameweeks = realFixtureRepository.findGameweeks().stream()
                .collect(Collectors.toMap(GameweekWindow::gameweek, w -> w));
        // deadlines first: whoever takes a place after this moment starts with the next gameweek
        lockDueRounds(gameweeks, now);
        playDueMatches(gameweeks, now);
        finishSeasons(now);
        openNextSeason(gameweeks, now);
        leagueAiService.refreshDaily();
        placeNewManagers();
    }

    /** Runs a change to who is in which league without the clock ticking in the middle of it. */
    synchronized <T> T exclusively(Supplier<T> change) {
        return transactionTemplate.execute(status -> change.get());
    }

    // ------------------------------------------------------------ seasons and places

    private void openNextSeason(Map<Integer, GameweekWindow> gameweeks, OffsetDateTime now) {
        Optional<Integer> next = nextGameweek(gameweeks, now);
        if (next.isEmpty()) {
            return;
        }
        // the last season still has gameweeks to come, or is the one being waited for
        boolean covered = seasonRepository.findByFinishedFalseOrderByNumber().stream()
                .anyMatch(s -> !fixtureRepository.findOpenGameweeks(s.getId()).isEmpty());
        Optional<SeasonCalendar.Span> span = SeasonCalendar.next(next.get());
        // only ever open a season whose own first deadline is known and still to come
        GameweekWindow first = span.map(s -> gameweeks.get(s.firstGameweek())).orElse(null);
        if (covered || first == null || !first.firstKickoff().isAfter(now)) {
            return;
        }
        Optional<Season> previous = seasonRepository.findFirstByOrderByNumberDesc();
        if (previous.isPresent() && !previous.get().isFinished() && first.firstKickoff().isAfter(now.plus(WAIT_FOR_FINAL_TABLES))) {
            return;
        }
        transactionTemplate.executeWithoutResult(status -> {
            int number = previous.map(Season::getNumber).orElse(0) + 1;
            Season season = seasonRepository.save(new Season(number, span.get().firstGameweek(), span.get().lastGameweek()));
            for (Colours colours : Colours.values()) {
                List<List<Squad>> last = previous.map(p -> lastDivisions(p, colours)).orElse(List.of());
                Set<Long> listed = new HashSet<>();
                last.forEach(division -> division.forEach(s -> listed.add(s.getId())));
                List<List<Squad>> divisions = Promotion.next(last, newcomers(colours, listed), FixtureList.PLACES);
                for (int d = 0; d < divisions.size(); d++) {
                    if (openLeague(season, colours, d + 1, season.getFirstGameweek(), divisions.get(d)).isEmpty()) {
                        status.setRollbackOnly(); // no players to build squads from yet
                        log.warn("Not enough players to fill the leagues; run data-pipeline/ingest.py");
                        return;
                    }
                }
            }
            log.info("Opened season {}, gameweeks {} to {}", number, season.getFirstGameweek(), season.getLastGameweek());
        });
    }

    /** A side's real managers in each of last season's divisions, best first, if they are still on that side. */
    List<List<Squad>> lastDivisions(Season season, Colours colours) {
        return leagueRepository.findBySeasonIdAndColoursOrderByDivision(season.getId(), colours).stream()
                .map(league -> table(league).stream().filter(r -> !r.ai())
                        .map(r -> squadRepository.findById(r.squadId()).orElseThrow())
                        .filter(s -> s.getUser().getColours() == colours).toList())
                .toList();
    }

    /** Real managers of a side with a full XI who weren't in last season's leagues, in the order they joined the game. */
    private List<Squad> newcomers(Colours colours, Set<Long> listed) {
        return squadRepository.findAll().stream()
                .filter(s -> !s.isAi() && s.getUser().getColours() == colours && !listed.contains(s.getId()))
                .filter(this::hasFullXI)
                .sorted(Comparator.comparing(Squad::getId)).toList();
    }

    /** The first gameweek with no match kicked off yet. */
    private static Optional<Integer> nextGameweek(Map<Integer, GameweekWindow> gameweeks, OffsetDateTime now) {
        return gameweeks.values().stream().filter(w -> w.firstKickoff().isAfter(now))
                .min(Comparator.comparing(GameweekWindow::firstKickoff)).map(GameweekWindow::gameweek);
    }

    /** The real managers given, AI managers in the other places, and fixtures from the given gameweek on. No places if there aren't any squads. */
    private List<LeaguePlace> openLeague(Season season, Colours colours, int division, int fromGameweek, List<Squad> real) {
        List<Squad> managers = new ArrayList<>(real);
        managers.addAll(leagueAiService.take(playingIn(season), colours, FixtureList.PLACES - real.size()));
        if (managers.size() < FixtureList.PLACES) {
            return List.of();
        }
        Collections.shuffle(managers, random);
        League league = leagueRepository.save(new League(season, colours, division));
        List<LeaguePlace> places = new ArrayList<>();
        for (int slot = 0; slot < FixtureList.PLACES; slot++) {
            places.add(new LeaguePlace(league, slot, managers.get(slot)));
        }
        placeRepository.saveAll(places);

        List<LeagueFixture> fixtures = new ArrayList<>();
        for (int gameweek = fromGameweek, round = 0; gameweek <= season.getLastGameweek(); gameweek++) {
            for (MatchType type : MatchType.values()) {
                for (FixtureList.Pairing p : FixtureList.round(round++, FixtureList.PLACES)) {
                    fixtures.add(new LeagueFixture(league, gameweek, type, places.get(p.home()), places.get(p.away())));
                }
            }
        }
        fixtureRepository.saveAll(fixtures);
        return places;
    }

    private Set<Long> playingIn(Season season) {
        return placeRepository.findBySeason(season.getId()).stream().map(p -> p.getSquad().getId()).collect(Collectors.toSet());
    }

    /** Gives every real manager with colours and a full XI a place, taking over from an AI manager. */
    public synchronized void placeNewManagers() {
        for (Season season : seasonRepository.findByFinishedFalseOrderByNumber()) {
            List<Integer> open = fixtureRepository.findOpenGameweeks(season.getId());
            if (open.isEmpty()) {
                continue; // nothing left to play for
            }
            Set<Long> placed = playingIn(season);
            List<Squad> waiting = squadRepository.findAll().stream()
                    .filter(s -> !s.isAi() && s.getUser().getColours() != null && !placed.contains(s.getId()))
                    .filter(this::hasFullXI)
                    .sorted(Comparator.comparing(Squad::getId)).toList();
            for (Squad squad : waiting) {
                transactionTemplate.executeWithoutResult(status -> takePlace(season, squad, open.get(0)));
            }
        }
    }

    boolean hasFullXI(Squad squad) {
        return LineupRules.isValidStartingXI(squadPlayerRepository.findBySquadId(squad.getId()).stream()
                .filter(SquadPlayer::isStarting).toList());
    }

    private void takePlace(Season season, Squad squad, int nextGameweek) {
        Colours colours = squad.getUser().getColours();
        List<League> leagues = leagueRepository.findBySeasonIdAndColoursOrderByDivision(season.getId(), colours);
        for (League league : leagues) {
            Optional<LeaguePlace> free = middleAiPlace(league);
            if (free.isPresent()) {
                log.info("A new manager takes over from {} in {}", free.get().getSquad().getUser().getUsername(), colours);
                free.get().setSquad(squad);
                placeRepository.save(free.get());
                return;
            }
        }
        openLeague(season, colours, leagues.size() + 1, nextGameweek, List.of(squad));
    }

    /** The AI manager in the middle of the AI managers: a newcomer gets neither the title nor the wooden spoon. */
    Optional<LeaguePlace> middleAiPlace(League league) {
        Map<Long, LeaguePlace> bySquad = new HashMap<>();
        placeRepository.findByLeague(league.getId()).forEach(p -> bySquad.put(p.getSquad().getId(), p));
        List<LeaguePlace> ai = table(league).stream().map(r -> bySquad.get(r.squadId())).filter(p -> p.getSquad().isAi()).toList();
        return ai.isEmpty() ? Optional.empty() : Optional.of(ai.get(ai.size() / 2));
    }

    List<LeagueTable.Row> table(League league) {
        List<LeagueTable.Entry> entries = placeRepository.findByLeague(league.getId()).stream()
                .map(p -> new LeagueTable.Entry(p.getId(), p.getSquad().getId(), p.getSquad().getUser().getUsername(), p.getSquad().isAi()))
                .toList();
        List<LeagueTable.Result> results = fixtureRepository.findPlayed(league.getId()).stream()
                .map(f -> new LeagueTable.Result(f.getHome().getId(), f.getAway().getId(),
                        f.getMatch().getHomeScore(), f.getMatch().getAwayScore(), f.getMatch().getPlayedAt()))
                .toList();
        return LeagueTable.build(entries, results, LocalDateTime.now().toLocalDate().atStartOfDay(), league.isPlayOff());
    }

    /**
     * Lets go of a squad's place so its manager can change sides; an AI manager takes it.
     *
     * @throws IllegalStateException if their season has already started
     */
    public synchronized void leaveBeforeSeasonStarts(Squad squad) {
        List<LeaguePlace> places = placeRepository.findCurrent(squad.getId());
        for (LeaguePlace place : places) {
            Season season = place.getLeague().getSeason();
            List<Integer> open = fixtureRepository.findOpenGameweeks(season.getId());
            if (open.isEmpty() || open.get(0) != season.getFirstGameweek() || hasStarted(season)) {
                throw new IllegalStateException("Your season has started, so you can change sides once it's over");
            }
        }
        transactionTemplate.executeWithoutResult(status -> {
            for (LeaguePlace place : places) {
                place.setSquad(leagueAiService.take(playingIn(place.getLeague().getSeason()), place.getLeague().getColours(), 1).get(0));
                placeRepository.save(place);
            }
        });
    }

    private boolean hasStarted(Season season) {
        return realFixtureRepository.findGameweeks().stream().filter(w -> w.gameweek() == season.getFirstGameweek())
                .anyMatch(w -> !w.firstKickoff().isAfter(OffsetDateTime.now()));
    }

    // ------------------------------------------------------------ deadlines and matches

    private void lockDueRounds(Map<Integer, GameweekWindow> gameweeks, OffsetDateTime now) {
        for (Deadline d : fixtureRepository.findDeadlines()) {
            GameweekWindow window = gameweeks.get(d.gameweek());
            OffsetDateTime due = d.kickoff() != null ? d.kickoff() : window == null ? null : window.firstKickoff();
            if (due == null || due.isAfter(now)) {
                continue;
            }
            // one league that can't be locked must not hold up the others; it is tried again next time
            try {
                transactionTemplate.executeWithoutResult(status -> lock(d.leagueId(), d.gameweek()));
                log.info("League {}: round {} is locked", d.leagueId(), d.gameweek());
            } catch (RuntimeException e) {
                log.error("League {}: round {} couldn't be locked", d.leagueId(), d.gameweek(), e);
            }
        }
    }

    private void lock(Long leagueId, int gameweek) {
        List<LeagueFixture> fixtures = fixtureRepository.findUnlocked(leagueId, gameweek);
        Map<Long, List<LeagueLineup>> lineups = new HashMap<>();
        for (LeagueFixture f : fixtures) {
            for (LeaguePlace place : List.of(f.getHome(), f.getAway())) {
                lineups.computeIfAbsent(place.getId(), id -> lineup(place, gameweek));
            }
        }
        lineupRepository.saveAll(lineups.values().stream().flatMap(List::stream).toList());
        for (LeagueFixture f : fixtures) {
            LeagueMatchService.Side home = leagueMatchService.lockedSide(f, f.getHome());
            LeagueMatchService.Side away = leagueMatchService.lockedSide(f, f.getAway());
            if (home.squad().isAi()) f.setHomePlan(leagueMatchService.planFor(home, away, random.nextDouble()));
            if (away.squad().isAi()) f.setAwayPlan(leagueMatchService.planFor(away, home, random.nextDouble()));
            f.lock();
        }
        fixtureRepository.saveAll(fixtures);
    }

    private List<LeagueLineup> lineup(LeaguePlace place, int gameweek) {
        Squad squad = place.getSquad();
        return LineupRules.playableXI(squadPlayerRepository.findBySquadId(squad.getId())).stream()
                .map(sp -> new LeagueLineup(place, gameweek, squad, sp.getPlayer(), sp.isCaptain())).toList();
    }

    private void playDueMatches(Map<Integer, GameweekWindow> gameweeks, OffsetDateTime now) {
        fixtureRepository.findWaiting(MatchType.SEASON).forEach(this::play);
        Map<Integer, List<LeagueFixture>> waiting = fixtureRepository.findWaiting(MatchType.GAMEWEEK).stream()
                .collect(Collectors.groupingBy(LeagueFixture::getGameweek));
        waiting.forEach((gameweek, fixtures) -> {
            if (isOver(gameweeks.get(gameweek), now) && playerGameweekRepository.existsByGameweek(gameweek)) {
                fixtures.forEach(this::play);
            }
        });
    }

    private void finishSeasons(OffsetDateTime now) {
        for (Season season : seasonRepository.findByFinishedFalseOrderByNumber()) {
            if (fixtureRepository.countUnplayed(season.getId()) == 0) {
                transactionTemplate.executeWithoutResult(status -> crown(season, now));
            }
        }
        for (League league : leagueRepository.findPlayedOut()) {
            Long winner = table(league).get(0).squadId();
            league.finish(squadRepository.getReferenceById(winner));
            leagueRepository.save(league);
            log.info(league.isPlayOff() ? "The play-off of season {} is over" : "Private league season {} is over",
                    league.isPlayOff() ? league.getSeason().getNumber() : league.getId());
        }
    }

    /** Ends a season. Each side's champion is the best real manager in its first division, and the three meet in a play-off. */
    private void crown(Season season, OffsetDateTime now) {
        season.finish();
        seasonRepository.save(season);
        List<LeagueTable.Row> champions = new ArrayList<>();
        for (Colours colours : Colours.values()) {
            for (League league : leagueRepository.findBySeasonIdAndColoursOrderByDivision(season.getId(), colours)) {
                Squad champion = null;
                if (league.getDivision() == 1) {
                    LeagueTable.Row row = champion(table(league));
                    champions.add(row);
                    champion = squadRepository.getReferenceById(row.squadId());
                }
                league.finish(champion);
                leagueRepository.save(league);
            }
        }
        openPlayOff(season, champions, now);
        log.info("Season {} is over", season.getNumber());
    }

    /** The best-placed real manager. An AI manager only wins a table that has no real managers in it. */
    static LeagueTable.Row champion(List<LeagueTable.Row> table) {
        return table.stream().filter(r -> !r.ai()).findFirst().orElse(table.get(0));
    }

    /** One match an evening from tomorrow, so that everyone can pick a game plan. Seeded by league record: the first seed wins a tie. */
    private void openPlayOff(Season season, List<LeagueTable.Row> champions, OffsetDateTime now) {
        List<LeagueTable.Row> seeded = champions.stream().sorted(Comparator.comparingInt(LeagueTable.Row::points)
                .thenComparingInt(r -> r.goalsFor() - r.goalsAgainst()).thenComparingInt(LeagueTable.Row::goalsFor).reversed()).toList();
        League playOff = leagueRepository.save(League.playOff(season));
        List<LeaguePlace> places = new ArrayList<>();
        for (int slot = 0; slot < seeded.size(); slot++) {
            places.add(new LeaguePlace(playOff, slot, squadRepository.getReferenceById(seeded.get(slot).squadId())));
        }
        placeRepository.saveAll(places);
        ZonedDateTime first = PrivateLeagueService.eveningAfter(now);
        List<LeagueFixture> fixtures = new ArrayList<>();
        for (int round = 0; round < FixtureList.roundsToMeetAll(places.size()); round++) {
            for (FixtureList.Pairing p : FixtureList.round(round, places.size())) {
                fixtures.add(new LeagueFixture(playOff, round + 1, first.plusDays(round).toOffsetDateTime(),
                        places.get(p.home()), places.get(p.away())));
            }
        }
        fixtureRepository.saveAll(fixtures);
    }

    static boolean isOver(GameweekWindow window, OffsetDateTime now) {
        return window != null && window.lastKickoff().isBefore(now)
                && (window.unfinished() == 0 || window.lastKickoff().plus(GIVE_UP_WAITING).isBefore(now));
    }

    /** One match that can't be played must not hold up the rest; it is tried again next time. */
    private void play(LeagueFixture fixture) {
        try {
            leagueMatchService.play(fixture);
        } catch (RuntimeException e) {
            log.error("League fixture {} couldn't be played", fixture.getId(), e);
        }
    }
}
