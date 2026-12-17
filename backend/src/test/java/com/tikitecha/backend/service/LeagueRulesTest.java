package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import com.tikitecha.backend.dto.GameweekWindow;
import com.tikitecha.backend.dto.PlayerRating;
import com.tikitecha.backend.model.GamePlan;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.SquadPlayer;

class LeagueRulesTest {

    // ---- fixtures

    @Test
    void everyPlacePlaysOnceARoundAndEveryOtherPlaceHomeAndAway() {
        Set<FixtureList.Pairing> all = new HashSet<>();
        for (int round = 0; round < FixtureList.ROUNDS; round++) {
            Set<Integer> busy = new HashSet<>();
            for (FixtureList.Pairing p : FixtureList.round(round, FixtureList.PLACES)) {
                assertTrue(busy.add(p.home()) && busy.add(p.away()));
                assertTrue(all.add(p));
            }
            assertEquals(20, busy.size());
        }
        assertEquals(380, all.size());
    }

    @Test
    void twoPlacesMeetOnceInEachKindOfMatch() {
        Map<Set<Integer>, Integer> seasonMatches = new HashMap<>();
        for (int round = 0; round < FixtureList.ROUNDS; round += 2) {
            FixtureList.round(round, FixtureList.PLACES).forEach(p -> seasonMatches.merge(Set.of(p.home(), p.away()), 1, Integer::sum));
        }
        assertEquals(190, seasonMatches.size());
        assertTrue(seasonMatches.values().stream().allMatch(n -> n == 1));
    }

    @Test
    void nobodyPlaysMoreThanAFewInARowAtHomeOrAway() {
        for (int place = 0; place < 20; place++) {
            int run = 0;
            Boolean last = null;
            for (int round = 0; round < FixtureList.ROUNDS; round++) {
                int me = place;
                boolean home = FixtureList.round(round, FixtureList.PLACES).stream().anyMatch(p -> p.home() == me);
                run = last != null && last == home ? run + 1 : 1;
                last = home;
                assertTrue(run <= 3, "place " + place + " round " + round);
            }
        }
    }

    @Test
    void seasonsFillTheHalvesOfTheRealOne() {
        assertEquals(Optional.of(new SeasonCalendar.Span(1, 19)), SeasonCalendar.next(1));
        assertEquals(Optional.of(new SeasonCalendar.Span(15, 19)), SeasonCalendar.next(15));
        assertEquals(Optional.of(new SeasonCalendar.Span(20, 38)), SeasonCalendar.next(16)); // December 2026
        assertEquals(Optional.of(new SeasonCalendar.Span(23, 38)), SeasonCalendar.next(23));
        assertEquals(Optional.empty(), SeasonCalendar.next(36));
    }

    @Test
    void aGameweekIsOverWhenItsLastMatchIsFinal() {
        OffsetDateTime last = OffsetDateTime.parse("2027-01-07T20:00:00Z");
        GameweekWindow playing = new GameweekWindow(20, last.minusDays(2), last, 1L);
        assertFalse(SeasonService.isOver(playing, last.plusHours(1)));
        assertTrue(SeasonService.isOver(new GameweekWindow(20, last.minusDays(2), last, 0L), last.plusHours(3)));
        assertTrue(SeasonService.isOver(playing, last.plusDays(4))); // never marked final
        assertFalse(SeasonService.isOver(new GameweekWindow(20, last.minusDays(2), last, 0L), last.minusHours(1)));
    }

    // ---- ratings

    private static SquadPlayer player(int id, int positionId, boolean starting) {
        Player p = new Player();
        p.setId(id);
        p.setPositionId(positionId);
        p.setTotalPoints(100 - id);
        p.setGoalsScored(6);
        p.setAssists(4);
        p.setCleanSheets(5);
        p.setGoalsConceded(10);
        SquadPlayer entry = SquadPlayer.starter(null, p, false);
        entry.setStarting(starting);
        return entry;
    }

    private static List<SquadPlayer> players(int firstId, boolean starting, int... positions) {
        return IntStream.range(0, positions.length).mapToObj(i -> player(firstId + i, positions[i], starting)).toList();
    }

    private static final int[] XI = {1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4};

    @Test
    void clubFormUsesTheLastFewMatchesAndIsCapped() {
        List<PlayerRating> ratings = new ArrayList<>();
        for (String r : List.of("7.5", "7.5", "7.5", "7.5", "3.0")) ratings.add(new PlayerRating(1, new BigDecimal(r)));
        ratings.add(new PlayerRating(2, new BigDecimal("10.0")));
        ratings.add(new PlayerRating(3, new BigDecimal("3.0")));
        Map<Integer, Double> form = LeagueRatings.clubForm(ratings);
        assertEquals(0.08, form.get(1), 1e-9);
        assertEquals(0.10, form.get(2), 1e-9);
        assertEquals(-0.10, form.get(3), 1e-9);
    }

    @Test
    void clubFormMovesOnlySeasonStrength() {
        List<SquadPlayer> xi = players(1, true, XI);
        Map<Integer, Double> form = new HashMap<>();
        xi.forEach(sp -> form.put(sp.getPlayer().getId(), 0.10));
        assertEquals(MatchService.calculateAttackRating(xi), LeagueRatings.season(xi, Map.of()).attack(), 1e-9);
        assertEquals(11.0, LeagueRatings.season(xi, form).attack(), 1e-9);
        assertEquals(5.5 - 1.0, LeagueRatings.season(xi, form).defense(), 1e-9);
    }

    @Test
    void gameweekStrengthIsOnlyThatGameweeksPoints() {
        List<SquadPlayer> xi = players(1, true, XI);
        Map<Integer, Integer> points = new HashMap<>();
        xi.forEach(sp -> points.put(sp.getPlayer().getId(), sp.getPlayer().getPositionId() >= 3 ? 6 : 2));
        assertEquals(new LeagueRatings.Strength(6, 2), LeagueRatings.gameweek(xi, points));
        assertEquals(new LeagueRatings.Strength(0, 0), LeagueRatings.gameweek(xi, Map.of()));
        xi.get(10).setCaptain(true);
        assertEquals((5 * 6 + 7.5) / 6, LeagueRatings.gameweek(xi, points).attack(), 1e-9);
        points.put(11, -2);
        assertEquals((5 * 6 - 2) / 6.0, LeagueRatings.gameweek(xi, points).attack(), 1e-9);
    }

    @Test
    void betterPointsNeverScoreFewerGoals() {
        assertEquals(LeagueRatings.gameweekGoals(3, 3), LeagueRatings.gameweekGoals(3, 3));
        assertEquals(2, LeagueRatings.gameweekGoals(3, 3));
        assertTrue(LeagueRatings.gameweekGoals(6, 3) > LeagueRatings.gameweekGoals(3, 3));
        assertTrue(LeagueRatings.gameweekGoals(3, 7) < LeagueRatings.gameweekGoals(3, 3));
        assertEquals(7, LeagueRatings.gameweekGoals(15, 0));
    }

    @Test
    void plansTradeOneEndForTheOther() {
        LeagueRatings.Strength s = new LeagueRatings.Strength(5, 5);
        assertEquals(s, s.with(GamePlan.BALANCED));
        assertTrue(s.with(GamePlan.ATTACK).attack() > 5 && s.with(GamePlan.ATTACK).defense() < 5);
        assertTrue(s.with(GamePlan.DEFEND).attack() < 5 && s.with(GamePlan.DEFEND).defense() > 5);
    }

    // ---- lineups nobody fixed in time

    @Test
    void aLegalSavedLineupIsPlayedAsItIs() {
        List<SquadPlayer> squad = new ArrayList<>(players(20, true, XI));
        squad.addAll(players(1, false, 1, 2, 3, 3)); // better, but on the bench
        assertEquals(squad.subList(0, 11), LineupRules.playableXI(squad));
    }

    @Test
    void aGapIsFilledFromTheBench() {
        List<SquadPlayer> squad = new ArrayList<>(players(20, true, Arrays.copyOf(XI, 10)));
        squad.addAll(players(1, false, 1, 2, 3, 3));
        List<SquadPlayer> xi = LineupRules.playableXI(squad);
        assertTrue(LineupRules.isValidStartingXI(xi));
        assertTrue(xi.containsAll(squad.subList(0, 10)));
        assertEquals(2, xi.stream().filter(sp -> !sp.isStarting()).findFirst().orElseThrow().getPlayer().getId());
    }

    @Test
    void aBrokenSquadPlaysWithWhoItHasAndIsWeakerForIt() {
        List<SquadPlayer> squad = players(1, true, 1, 2, 2, 3, 4);
        List<SquadPlayer> xi = LineupRules.playableXI(squad);
        assertEquals(5, xi.size());
        assertEquals(10.0 * 5 / 11, LeagueRatings.season(xi, Map.of()).attack(), 1e-9);
        assertEquals(List.of(), LineupRules.playableXI(List.of()));
    }

    // ---- AI managers

    @Test
    void aiManagersHaveDifferentNamesAndEvenlySpreadStrengths() {
        Set<String> names = new HashSet<>();
        for (int i = 0; i < 400; i++) names.add(LeagueAiService.name(i));
        assertEquals(400, names.size());
        double[] strengths = IntStream.range(0, 20).mapToDouble(LeagueAiService::strength).sorted().toArray();
        assertEquals(20, Arrays.stream(strengths).distinct().count());
        assertEquals(0.45, strengths[0], 1e-9);
        assertEquals(0.95, strengths[19], 1e-9);
    }

    @Test
    void everySizeOfLeagueMeetsEveryoneOnceAndThenSwapsGrounds() {
        for (int places = 2; places <= 20; places++) {
            int rounds = FixtureList.roundsToMeetAll(places);
            for (int meeting = 0; meeting < 4; meeting++) {
                Set<Set<Integer>> met = new HashSet<>();
                for (int round = 0; round < rounds; round++) {
                    Set<Integer> playing = new HashSet<>();
                    List<FixtureList.Pairing> matches = FixtureList.round(meeting * rounds + round, places);
                    assertEquals(places / 2, matches.size());
                    for (FixtureList.Pairing p : matches) {
                        assertTrue(playing.add(p.home()) && playing.add(p.away()), "nobody plays twice in a round");
                        assertTrue(met.add(Set.of(p.home(), p.away())), "nobody meets twice");
                        if (meeting > 0) {
                            assertTrue(FixtureList.round((meeting - 1) * rounds + round, places)
                                    .contains(new FixtureList.Pairing(p.away(), p.home())), "grounds are swapped");
                        }
                    }
                }
                assertEquals(places * (places - 1) / 2, met.size());
            }
        }
    }

    @Test
    void eveningLeaguesStartTonightOnlyIfThereIsTimeToGetReady() {
        assertEquals("2026-12-17T20:00Z", PrivateLeagueService.firstEvening(OffsetDateTime.parse("2026-12-17T18:59:00Z")).toOffsetDateTime().toString());
        assertEquals("2026-12-18T20:00Z", PrivateLeagueService.firstEvening(OffsetDateTime.parse("2026-12-17T19:00:00Z")).toOffsetDateTime().toString());
        // 8pm in Britain in summer, also across the change of clocks
        assertEquals("2027-06-01T20:00+01:00", PrivateLeagueService.firstEvening(OffsetDateTime.parse("2027-06-01T08:00:00Z")).toOffsetDateTime().toString());
        assertEquals("2027-03-28T20:00+01:00", PrivateLeagueService.firstEvening(OffsetDateTime.parse("2027-03-27T21:00:00Z")).toOffsetDateTime().toString());
    }
}
