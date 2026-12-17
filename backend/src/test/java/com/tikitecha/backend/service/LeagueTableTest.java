package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

class LeagueTableTest {

    private static final LocalDateTime TODAY = LocalDateTime.of(2026, 12, 16, 0, 0);

    private final LeagueTable.Entry ada = new LeagueTable.Entry(1L, 101L, "ada", false);
    private final LeagueTable.Entry bob = new LeagueTable.Entry(2L, 102L, "bob", false);
    private final LeagueTable.Entry cat = new LeagueTable.Entry(3L, 103L, "cat", true);
    private final List<LeagueTable.Entry> everyone = List.of(cat, bob, ada);

    private static LeagueTable.Result match(LeagueTable.Entry home, int homeScore, int awayScore, LeagueTable.Entry away, LocalDateTime at) {
        return new LeagueTable.Result(home.key(), away.key(), homeScore, awayScore, at);
    }

    private static List<String> order(List<LeagueTable.Row> rows) {
        return rows.stream().map(LeagueTable.Row::username).toList();
    }

    @Test
    void threePointsForAWinAndOneForADraw() {
        LeagueTable.Row row = LeagueTable.build(everyone, List.of(
                match(ada, 2, 0, bob, TODAY.minusDays(3)),
                match(ada, 1, 1, cat, TODAY.minusDays(2)),
                match(bob, 3, 1, ada, TODAY.minusDays(1))), TODAY).stream()
                .filter(r -> r.username().equals("ada")).findFirst().orElseThrow();
        assertEquals(new LeagueTable.Row(101L, "ada", false, 3, 1, 1, 1, 4, 4, 4, "WDL", row.previousPosition()), row);
    }

    @Test
    void goalDifferenceThenGoalsScoredSeparateLevelPoints() {
        // all three win once and lose once
        List<LeagueTable.Row> rows = LeagueTable.build(everyone, List.of(
                match(ada, 1, 0, bob, TODAY), match(bob, 4, 0, cat, TODAY), match(cat, 2, 1, ada, TODAY)), TODAY);
        assertEquals(List.of("bob", "ada", "cat"), order(rows));

        List<LeagueTable.Row> level = LeagueTable.build(List.of(ada, bob), List.of(
                match(ada, 0, 0, cat, TODAY), match(bob, 2, 2, cat, TODAY)), TODAY);
        assertEquals(List.of("bob", "ada"), order(level));
    }

    @Test
    void everyoneIsListedBeforeAnyMatchIsPlayed() {
        assertEquals(List.of("ada", "bob", "cat"), order(LeagueTable.build(everyone, List.of(), TODAY)));
    }

    @Test
    void previousPositionIgnoresTodaysMatches() {
        List<LeagueTable.Row> rows = LeagueTable.build(everyone, List.of(
                match(ada, 1, 0, bob, TODAY.minusHours(5)),
                match(cat, 3, 0, ada, TODAY.plusHours(9))), TODAY);
        assertEquals("cat", rows.get(0).username());
        assertEquals(2, rows.get(0).previousPosition());
        assertEquals(1, rows.get(1).previousPosition());
    }

    @Test
    void formKeepsTheLastFive() {
        List<LeagueTable.Result> matches = java.util.stream.IntStream.range(0, 7)
                .mapToObj(i -> match(ada, i < 3 ? 0 : 2, 1, bob, TODAY.minusDays(10 - i))).toList();
        assertEquals("LWWWW", LeagueTable.build(List.of(ada), matches, TODAY).get(0).form());
    }
}
