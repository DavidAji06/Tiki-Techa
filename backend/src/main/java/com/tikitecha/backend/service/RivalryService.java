package com.tikitecha.backend.service;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tikitecha.backend.dto.SidePoints;
import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.League;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.Season;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.LeagueFixtureRepository;
import com.tikitecha.backend.repository.LeaguePlaceRepository;
import com.tikitecha.backend.repository.LeagueRepository;
import com.tikitecha.backend.repository.SeasonRepository;

/** The seasons as everyone sees them: Tempo, Riot and Bastion against each other, their champions, and the play-off. */
@Service
public class RivalryService {

    /**
     * One side, judged on the real points its managers' XIs score: league points can't compare sides, as every
     * colour league match is between two managers of the same side. Only gameweeks whose Gameweek Matches have
     * been played count.
     *
     * @param ai a side with no real managers yet is judged by its AI managers
     * @param average points per manager per gameweek; null before any gameweek counts
     * @param lastGameweek the same, in the latest gameweek that counts
     * @param gameweeksWon gameweeks in which this side had the best average of the sides that played it
     */
    public record Side(Colours colours, int managers, boolean ai, Double average, Double lastGameweek, int gameweeksWon, int gameweeks) {}

    /** decided: the season is over. Until then this is whoever leads the race. */
    public record Champion(Colours colours, Long squadId, String username, boolean ai, int points, int played, boolean decided) {}

    public record PlayOffFixture(Long id, int matchday, OffsetDateTime kickoff, Long homeSquadId, String homeUsername,
                                 Long awaySquadId, String awayUsername, boolean locked, Match match) {}

    /** mine: my own fixtures, if I'm in it. */
    public record PlayOff(boolean finished, Long championSquadId, List<LeagueTable.Row> table, List<PlayOffFixture> fixtures,
                          List<LeagueService.FixtureInfo> mine) {}

    /** playOff is null until the season is over. */
    public record Review(int number, int firstGameweek, int lastGameweek, boolean finished, List<Side> sides,
                         List<Champion> champions, PlayOff playOff) {}

    /** A title: colours is null for the play-off. */
    public record Honour(int season, Colours colours, Long squadId, String username, boolean ai) {}

    /** seasons: the latest two, newest first. honours: every title ever won, newest first. */
    public record Seasons(List<Review> seasons, List<Honour> honours) {}

    private final SeasonRepository seasonRepository;
    private final LeagueRepository leagueRepository;
    private final LeaguePlaceRepository placeRepository;
    private final LeagueFixtureRepository fixtureRepository;
    private final SeasonService seasonService;

    public RivalryService(SeasonRepository seasonRepository, LeagueRepository leagueRepository, LeaguePlaceRepository placeRepository,
                          LeagueFixtureRepository fixtureRepository, SeasonService seasonService) {
        this.seasonRepository = seasonRepository;
        this.leagueRepository = leagueRepository;
        this.placeRepository = placeRepository;
        this.fixtureRepository = fixtureRepository;
        this.seasonService = seasonService;
    }

    /** me may be null: someone without a squad sees everything but their own fixtures. */
    @Transactional(readOnly = true)
    public Seasons seasons(Squad me) {
        List<Review> reviews = seasonRepository.findTop2ByOrderByNumberDesc().stream().map(s -> review(s, me)).toList();
        List<Honour> honours = leagueRepository.findHonours().stream()
                .sorted(Comparator.comparing((League l) -> -l.getSeason().getNumber())
                        .thenComparing(l -> l.getColours() == null ? Colours.values().length : l.getColours().ordinal()))
                .map(l -> new Honour(l.getSeason().getNumber(), l.getColours(), l.getChampion().getId(),
                        l.getChampion().getUser().getUsername(), l.getChampion().isAi()))
                .toList();
        return new Seasons(reviews, honours);
    }

    private Review review(Season season, Squad me) {
        List<League> leagues = leagueRepository.findBySeasonId(season.getId());
        List<Champion> champions = new ArrayList<>();
        for (Colours colours : Colours.values()) {
            leagues.stream().filter(l -> l.getColours() == colours && l.getDivision() == 1).findFirst().ifPresent(league -> {
                List<LeagueTable.Row> table = seasonService.table(league);
                LeagueTable.Row row = Optional.ofNullable(league.getChampion())
                        .flatMap(c -> table.stream().filter(r -> r.squadId().equals(c.getId())).findFirst())
                        .orElseGet(() -> SeasonService.champion(table));
                champions.add(new Champion(colours, row.squadId(), row.username(), row.ai(), row.points(), row.played(), league.isFinished()));
            });
        }
        PlayOff playOff = leagues.stream().filter(League::isPlayOff).findFirst().map(l -> playOff(l, me)).orElse(null);
        return new Review(season.getNumber(), season.getFirstGameweek(), season.getLastGameweek(), season.isFinished(),
                sides(fixtureRepository.findSidePoints(season.getId())), champions, playOff);
    }

    private PlayOff playOff(League league, Squad me) {
        List<LeagueFixture> fixtures = fixtureRepository.findByLeague(league.getId());
        Optional<LeaguePlace> mine = me == null ? Optional.empty() : placeRepository.findByLeague(league.getId()).stream()
                .filter(p -> p.getSquad().getId().equals(me.getId())).findFirst();
        return new PlayOff(league.isFinished(), league.getChampion() == null ? null : league.getChampion().getId(),
                seasonService.table(league),
                fixtures.stream().map(f -> new PlayOffFixture(f.getId(), f.getGameweek(), f.getKickoff(),
                        f.getHome().getSquad().getId(), f.getHome().getSquad().getUser().getUsername(),
                        f.getAway().getSquad().getId(), f.getAway().getSquad().getUser().getUsername(), f.isLocked(), f.getMatch())).toList(),
                mine.map(place -> fixtures.stream().filter(f -> f.getHome().getId().equals(place.getId()) || f.getAway().getId().equals(place.getId()))
                        .map(f -> LeagueService.info(f, place, Map.of())).toList()).orElse(List.of()));
    }

    private record Score(int gameweek, Long squadId, boolean ai, int points) {}

    /** Best average first; a side with nothing to count yet comes last. */
    static List<Side> sides(List<SidePoints> matches) {
        Map<Colours, List<Score>> scores = new HashMap<>();
        for (SidePoints m : matches) {
            List<Score> side = scores.computeIfAbsent(m.colours(), c -> new ArrayList<>());
            side.add(new Score(m.gameweek(), m.homeSquadId(), m.homeAi(), m.homePoints()));
            side.add(new Score(m.gameweek(), m.awaySquadId(), m.awayAi(), m.awayPoints() == null ? 0 : m.awayPoints()));
        }
        Map<Colours, List<Score>> counted = new HashMap<>();
        Map<Colours, TreeMap<Integer, Double>> byGameweek = new HashMap<>();
        for (Colours colours : Colours.values()) {
            List<Score> all = scores.getOrDefault(colours, List.of());
            boolean ai = all.stream().allMatch(Score::ai);
            List<Score> mine = all.stream().filter(s -> s.ai() == ai).toList();
            counted.put(colours, mine);
            TreeMap<Integer, List<Integer>> points = new TreeMap<>();
            mine.forEach(s -> points.computeIfAbsent(s.gameweek(), g -> new ArrayList<>()).add(s.points()));
            TreeMap<Integer, Double> averages = new TreeMap<>();
            points.forEach((g, p) -> averages.put(g, p.stream().mapToInt(Integer::intValue).average().orElse(0)));
            byGameweek.put(colours, averages);
        }
        Map<Colours, Integer> won = new HashMap<>();
        Set<Integer> gameweeks = new HashSet<>();
        byGameweek.values().forEach(a -> gameweeks.addAll(a.keySet()));
        for (int g : gameweeks) {
            List<Colours> playing = byGameweek.keySet().stream().filter(c -> byGameweek.get(c).containsKey(g)).toList();
            if (playing.size() > 1) {
                double best = playing.stream().mapToDouble(c -> byGameweek.get(c).get(g)).max().orElse(0);
                List<Colours> top = playing.stream().filter(c -> byGameweek.get(c).get(g) == best).toList();
                if (top.size() == 1) {
                    won.merge(top.get(0), 1, Integer::sum); // a shared gameweek goes to nobody
                }
            }
        }
        return java.util.Arrays.stream(Colours.values()).map(c -> {
            List<Score> mine = counted.get(c);
            TreeMap<Integer, Double> averages = byGameweek.get(c);
            return new Side(c, (int) mine.stream().map(Score::squadId).distinct().count(),
                    mine.isEmpty() || mine.get(0).ai(),
                    mine.isEmpty() ? null : mine.stream().mapToInt(Score::points).average().orElse(0),
                    averages.isEmpty() ? null : averages.lastEntry().getValue(), won.getOrDefault(c, 0), averages.size());
        }).sorted(Comparator.comparing((Side s) -> s.average() == null ? Double.NEGATIVE_INFINITY : s.average()).reversed()).toList();
    }
}
