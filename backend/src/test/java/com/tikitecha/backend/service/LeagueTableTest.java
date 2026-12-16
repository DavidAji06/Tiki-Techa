package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.User;

class LeagueTableTest {

    private static final LocalDateTime TODAY = LocalDateTime.of(2026, 12, 16, 0, 0);

    private final Squad ada = squad(1, "ada");
    private final Squad bob = squad(2, "bob");
    private final Squad cat = squad(3, "cat");
    private final List<Squad> everyone = List.of(cat, bob, ada);

    private static Squad squad(long id, String username) {
        Squad squad = new Squad();
        squad.setId(id);
        squad.setUser(new User(username, "hash"));
        return squad;
    }

    private static Match match(Squad home, int homeScore, int awayScore, Squad away, LocalDateTime at) {
        Match match = new Match();
        match.setHomeSquad(home);
        match.setAwaySquad(away);
        match.setHomeScore(homeScore);
        match.setAwayScore(awayScore);
        match.setPlayedAt(at);
        match.setLeagueKey(Match.leagueKey(home.getId(), away.getId()));
        return match;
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
        assertEquals(new LeagueTable.Row(1L, "ada", 3, 1, 1, 1, 4, 4, 4, "WDL", row.previousPosition()), row);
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
        List<Match> matches = java.util.stream.IntStream.range(0, 7)
                .mapToObj(i -> match(ada, i < 3 ? 0 : 2, 1, bob, TODAY.minusDays(10 - i))).toList();
        assertEquals("LWWWW", LeagueTable.build(List.of(ada), matches, TODAY).get(0).form());
    }
}
