package com.tikitecha.backend.service;

import java.security.SecureRandom;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.tikitecha.backend.dto.GameweekWindow;
import com.tikitecha.backend.model.League;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.MatchType;
import com.tikitecha.backend.model.Pace;
import com.tikitecha.backend.model.PrivateLeague;
import com.tikitecha.backend.model.PrivateMember;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.LeagueFixtureRepository;
import com.tikitecha.backend.repository.LeaguePlaceRepository;
import com.tikitecha.backend.repository.LeagueRepository;
import com.tikitecha.backend.repository.PrivateLeagueRepository;
import com.tikitecha.backend.repository.PrivateMemberRepository;

/**
 * Private leagues: creating, joining and leaving them, and starting their seasons. Once a season has started,
 * SeasonService plays it like any other league. Every refusal is a LeagueProblem.
 */
@Service
public class PrivateLeagueService {

    static final int FEWEST = 4;
    static final int MOST = 20;
    private static final int MOST_MEETINGS = 4;
    /** Every league a manager is in is worked out on each refresh, and each can be playing every evening. */
    private static final int LEAGUES_PER_MANAGER = 5;

    // no letters or digits that are easily taken for each other
    private static final String CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 6;

    static final ZoneId HOME = ZoneId.of("Europe/London");
    private static final LocalTime EVENING_KICKOFF = LocalTime.of(20, 0);
    /** Starting a season later than this leaves too little time to get ready, so it begins the next evening. */
    private static final LocalTime LATEST_START = LocalTime.of(19, 0);

    public record Settings(String name, Integer size, Boolean fillWithAi, Pace pace, Integer meetings) {}

    public record Member(Long squadId, String username) {}

    /** season is the number of the season they won. */
    public record Champion(int season, Long squadId, String username, boolean ai) {}

    /**
     * The season being played, or the last one if the league is in its lobby.
     *
     * @param joined whether I have a place in it; my fixtures are empty if not
     */
    public record SeasonView(int number, boolean finished, boolean joined, List<LeagueTable.Row> table,
                             List<LeagueService.FixtureInfo> fixtures, Map<Integer, Double> clubForm) {}

    /** season is null before the first one. The champions are newest first. */
    public record View(Long id, String name, String code, Long ownerSquadId, int size, boolean fillWithAi, Pace pace,
                       int meetings, List<Member> members, SeasonView season, List<Champion> champions) {}

    private final SecureRandom random = new SecureRandom();
    private final PrivateLeagueRepository privateLeagueRepository;
    private final PrivateMemberRepository memberRepository;
    private final LeagueRepository leagueRepository;
    private final LeaguePlaceRepository placeRepository;
    private final LeagueFixtureRepository fixtureRepository;
    private final SeasonService seasonService;
    private final LeagueService leagueService;
    private final LeagueMatchService leagueMatchService;
    private final LeagueAiService leagueAiService;

    public PrivateLeagueService(PrivateLeagueRepository privateLeagueRepository, PrivateMemberRepository memberRepository,
                                LeagueRepository leagueRepository, LeaguePlaceRepository placeRepository,
                                LeagueFixtureRepository fixtureRepository, SeasonService seasonService,
                                LeagueService leagueService, LeagueMatchService leagueMatchService,
                                LeagueAiService leagueAiService) {
        this.privateLeagueRepository = privateLeagueRepository;
        this.memberRepository = memberRepository;
        this.leagueRepository = leagueRepository;
        this.placeRepository = placeRepository;
        this.fixtureRepository = fixtureRepository;
        this.seasonService = seasonService;
        this.leagueService = leagueService;
        this.leagueMatchService = leagueMatchService;
        this.leagueAiService = leagueAiService;
    }

    // ------------------------------------------------------------ looking

    public List<View> leaguesOf(Squad squad) {
        Map<Integer, GameweekWindow> gameweeks = leagueService.gameweeks();
        return memberRepository.findLeagues(squad.getId()).stream().map(l -> view(l, squad, gameweeks)).toList();
    }

    private View view(PrivateLeague l, Squad me, Map<Integer, GameweekWindow> gameweeks) {
        List<Member> members = memberRepository.findByLeague(l.getId()).stream()
                .map(m -> new Member(m.getSquad().getId(), m.getSquad().getUser().getUsername())).toList();
        SeasonView season = leagueRepository.findFirstByPrivateLeagueIdOrderByNumberDesc(l.getId()).map(s -> {
            Optional<LeaguePlace> mine = placeOf(s, me.getId());
            return new SeasonView(s.getNumber(), s.isFinished(), mine.isPresent(), seasonService.table(s),
                    mine.map(p -> fixtureRepository.findByPlace(p.getId()).stream()
                            .map(f -> LeagueService.info(f, p, gameweeks)).toList()).orElse(List.of()),
                    leagueMatchService.clubForm(me, l));
        }).orElse(null);
        List<Champion> champions = leagueRepository.findWon(l.getId()).stream().map(s -> new Champion(s.getNumber(),
                s.getChampion().getId(), s.getChampion().getUser().getUsername(), s.getChampion().isAi())).toList();
        return new View(l.getId(), l.getName(), l.getCode(), l.getOwner().getId(), l.getSize(), l.isFillWithAi(),
                l.getPace(), l.getMeetings(), members, season, champions);
    }

    // ------------------------------------------------------------ the lobby

    public View create(Squad me, Settings settings) {
        return change(me, () -> {
            checkCanJoinAnother(me);
            PrivateLeague league = new PrivateLeague(me, newCode());
            configure(league, settings, 1);
            privateLeagueRepository.save(league);
            memberRepository.save(new PrivateMember(league, me));
            return league;
        });
    }

    public View update(Squad me, Long id, Settings settings) {
        return change(me, () -> {
            PrivateLeague league = owned(me, id);
            if (running(league).isPresent()) {
                throw new LeagueProblem(409, "You can change the settings once this season is over");
            }
            configure(league, settings, memberRepository.findByLeague(id).size());
            return privateLeagueRepository.save(league);
        });
    }

    private static void configure(PrivateLeague league, Settings s, int members) {
        String name = s.name() == null ? "" : s.name().strip();
        if (name.length() < 3 || name.length() > 30 || name.codePoints().anyMatch(Character::isISOControl)) {
            throw new LeagueProblem(400, "Give your league a name of 3 to 30 characters");
        }
        if (s.pace() == null || s.fillWithAi() == null) {
            throw new LeagueProblem(400, "Choose when matches are played and whether AI managers may fill in");
        }
        if (s.meetings() == null || s.meetings() < 1 || s.meetings() > MOST_MEETINGS) {
            throw new LeagueProblem(400, "Everyone can play everyone 1 to " + MOST_MEETINGS + " times");
        }
        int size = s.fillWithAi() ? s.size() == null ? 0 : s.size() : MOST;
        if (size < FEWEST || size > MOST || size % 2 != 0) {
            throw new LeagueProblem(400, "A league has an even number of places, from " + FEWEST + " to " + MOST);
        }
        if (size < members) {
            throw new LeagueProblem(409, members + " managers have already joined, so it can't be smaller than that");
        }
        league.configure(name, size, s.fillWithAi(), s.pace(), s.meetings());
    }

    /** Joins by code. If a season is being played, this takes over an AI manager's place in it, if there is one. */
    public View join(Squad me, String typed) {
        String code = typed == null ? "" : typed.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return change(me, () -> {
            PrivateLeague league = privateLeagueRepository.findByCode(code)
                    .orElseThrow(() -> new LeagueProblem(404, "No league has that code. Check it with whoever sent it"));
            List<PrivateMember> members = memberRepository.findByLeague(league.getId());
            if (members.stream().anyMatch(m -> m.getSquad().getId().equals(me.getId()))) {
                return league;
            }
            checkCanJoinAnother(me);
            if (members.size() >= league.getSize()) {
                throw new LeagueProblem(409, league.getName() + " is full");
            }
            memberRepository.save(new PrivateMember(league, me));
            running(league).flatMap(seasonService::middleAiPlace).ifPresent(place -> {
                place.setSquad(me);
                placeRepository.save(place);
            });
            return league;
        });
    }

    private void checkCanJoinAnother(Squad me) {
        if (!seasonService.hasFullXI(me)) {
            throw new LeagueProblem(409, "Pick a full starting XI first");
        }
        if (memberRepository.findLeagues(me.getId()).size() >= LEAGUES_PER_MANAGER) {
            throw new LeagueProblem(409, "You can be in " + LEAGUES_PER_MANAGER + " private leagues at once. Leave one first");
        }
    }

    /**
     * Takes a member out: yourself, or anyone if you own the league. If they are in the middle of a season an AI
     * manager plays the rest of it. The league closes when its last member leaves.
     */
    public void remove(Squad me, Long id, Long squadId) {
        seasonService.exclusively(() -> {
            boolean leaving = squadId.equals(me.getId());
            PrivateLeague league = leaving ? joined(me, id) : owned(me, id);
            List<PrivateMember> members = memberRepository.findByLeague(id);
            PrivateMember member = members.stream().filter(m -> m.getSquad().getId().equals(squadId)).findFirst()
                    .orElseThrow(() -> new LeagueProblem(404, "That manager isn't in this league"));
            memberRepository.delete(member);
            Optional<League> season = running(league);
            if (members.size() == 1) {
                league.setCode(null);
                privateLeagueRepository.save(league);
                season.ifPresent(s -> {
                    fixtureRepository.deleteUnplayed(s.getId());
                    s.finish(null);
                    leagueRepository.save(s);
                });
                return null;
            }
            season.flatMap(s -> placeOf(s, squadId)).ifPresent(place -> {
                List<Squad> ai = leagueAiService.take(playingIn(place.getLeague()), null, 1);
                place.setSquad(ai.get(0));
                placeRepository.save(place);
            });
            if (!leaving) {
                league.setCode(newCode()); // or they could walk straight back in
            } else if (league.getOwner().getId().equals(squadId)) {
                league.setOwner(members.stream().filter(m -> m != member).findFirst().orElseThrow().getSquad());
            }
            privateLeagueRepository.save(league);
            return null;
        });
    }

    // ------------------------------------------------------------ starting a season

    public View start(Squad me, Long id) {
        return change(me, () -> {
            PrivateLeague league = owned(me, id);
            if (running(league).isPresent()) {
                throw new LeagueProblem(409, "This season has already started");
            }
            List<Squad> managers = new ArrayList<>(memberRepository.findByLeague(id).stream().map(PrivateMember::getSquad).toList());
            if (league.isFillWithAi()) {
                Set<Long> members = managers.stream().map(Squad::getId).collect(Collectors.toSet());
                managers.addAll(leagueAiService.take(members, null, league.getSize() - managers.size()));
            }
            if (managers.size() < 2) {
                throw new LeagueProblem(409, "It takes at least two managers. Share the code, or let AI managers fill the empty places");
            }
            Collections.shuffle(managers, random);
            int number = leagueRepository.findFirstByPrivateLeagueIdOrderByNumberDesc(id).map(League::getNumber).orElse(0) + 1;
            League season = leagueRepository.save(new League(league, number));
            List<LeaguePlace> places = new ArrayList<>();
            for (int slot = 0; slot < managers.size(); slot++) {
                places.add(new LeaguePlace(season, slot, managers.get(slot)));
            }
            placeRepository.saveAll(places);
            fixtureRepository.saveAll(schedule(season, places, league, OffsetDateTime.now()));
            return league;
        });
    }

    private List<LeagueFixture> schedule(League season, List<LeaguePlace> places, PrivateLeague league, OffsetDateTime now) {
        int rounds = league.getMeetings() * FixtureList.roundsToMeetAll(places.size());
        List<LeagueFixture> fixtures = new ArrayList<>();
        if (league.getPace() == Pace.EVENING) {
            ZonedDateTime first = firstEvening(now);
            for (int round = 0; round < rounds; round++) {
                for (FixtureList.Pairing p : FixtureList.round(round, places.size())) {
                    fixtures.add(new LeagueFixture(season, round + 1, first.plusDays(round).toOffsetDateTime(),
                            places.get(p.home()), places.get(p.away())));
                }
            }
            return fixtures;
        }
        List<Integer> gameweeks = leagueService.gameweeks().values().stream().filter(w -> w.firstKickoff().isAfter(now))
                .sorted(Comparator.comparing(GameweekWindow::gameweek)).map(GameweekWindow::gameweek).toList();
        int needed = (rounds + 1) / FixtureList.ROUNDS_PER_GAMEWEEK;
        if (needed > gameweeks.size()) {
            throw new LeagueProblem(409, "This season needs " + needed + " gameweeks, but the Premier League has "
                    + (gameweeks.isEmpty() ? "none" : "only " + gameweeks.size()) + " left. Play each other fewer times, or every evening");
        }
        for (int round = 0; round < rounds; round++) {
            MatchType type = MatchType.values()[round % FixtureList.ROUNDS_PER_GAMEWEEK];
            for (FixtureList.Pairing p : FixtureList.round(round, places.size())) {
                fixtures.add(new LeagueFixture(season, gameweeks.get(round / FixtureList.ROUNDS_PER_GAMEWEEK), type,
                        places.get(p.home()), places.get(p.away())));
            }
        }
        return fixtures;
    }

    /** 8pm in Britain tomorrow: a day's notice. */
    static ZonedDateTime eveningAfter(OffsetDateTime now) {
        return now.atZoneSameInstant(HOME).plusDays(1).with(EVENING_KICKOFF);
    }

    /** 8pm in Britain, whatever the clocks are doing. */
    static ZonedDateTime firstEvening(OffsetDateTime now) {
        ZonedDateTime here = now.atZoneSameInstant(HOME);
        ZonedDateTime tonight = here.with(EVENING_KICKOFF);
        return here.toLocalTime().isBefore(LATEST_START) ? tonight : tonight.plusDays(1);
    }

    // ------------------------------------------------------------ helpers

    private View change(Squad me, Supplier<PrivateLeague> change) {
        PrivateLeague league = seasonService.exclusively(change);
        return view(league, me, leagueService.gameweeks());
    }

    /** Someone who isn't a member can't tell this from a league that doesn't exist. */
    private PrivateLeague joined(Squad me, Long id) {
        return memberRepository.findLeagues(me.getId()).stream().filter(l -> l.getId().equals(id)).findFirst()
                .orElseThrow(() -> new LeagueProblem(404, "League not found"));
    }

    private PrivateLeague owned(Squad me, Long id) {
        PrivateLeague league = joined(me, id);
        if (!league.getOwner().getId().equals(me.getId())) {
            throw new LeagueProblem(403, "Only the manager who runs this league can do that");
        }
        return league;
    }

    private Optional<League> running(PrivateLeague league) {
        return leagueRepository.findFirstByPrivateLeagueIdOrderByNumberDesc(league.getId()).filter(s -> !s.isFinished());
    }

    private Optional<LeaguePlace> placeOf(League season, Long squadId) {
        return placeRepository.findByLeague(season.getId()).stream().filter(p -> p.getSquad().getId().equals(squadId)).findFirst();
    }

    private Set<Long> playingIn(League season) {
        return placeRepository.findByLeague(season.getId()).stream().map(p -> p.getSquad().getId()).collect(Collectors.toSet());
    }

    private String newCode() {
        String code;
        do {
            code = random.ints(CODE_LENGTH, 0, CODE_LETTERS.length())
                    .mapToObj(i -> String.valueOf(CODE_LETTERS.charAt(i))).collect(Collectors.joining());
        } while (privateLeagueRepository.findByCode(code).isPresent());
        return code;
    }
}
