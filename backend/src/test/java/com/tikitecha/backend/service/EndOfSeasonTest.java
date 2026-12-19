package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import com.tikitecha.backend.dto.SidePoints;
import com.tikitecha.backend.model.Colours;

class EndOfSeasonTest {

    private static List<Integer> range(int from, int to) {
        return IntStream.range(from, to).boxed().toList();
    }

    @Test
    void threeGoUpAndThreeComeDownBetweenFullDivisions() {
        List<List<Integer>> next = Promotion.next(List.of(range(0, 20), range(100, 120)), List.of(), 20);
        assertEquals(2, next.size());
        assertEquals(List.of(100, 101, 102), next.get(0).subList(17, 20));
        assertEquals(List.of(17, 18, 19), next.get(1).subList(0, 3));
        assertEquals(range(103, 120), next.get(1).subList(3, 20));
    }

    @Test
    void aiManagersGiveUpTheirPlacesFirst() {
        // the first division had two AI managers, so only one real manager goes down
        List<List<Integer>> next = Promotion.next(List.of(range(0, 18), range(100, 105)), List.of(), 20);
        assertEquals(List.of(100, 101, 102, 15, 16), next.get(0).subList(15, 20));
        assertEquals(List.of(17, 103, 104), next.get(1));
    }

    @Test
    void aDivisionWithRoomTakesMoreFromBelowAndNewcomersStartAtTheBottom() {
        List<List<Integer>> next = Promotion.next(List.of(range(0, 10), range(100, 108)), List.of(200, 201, 202, 203), 20);
        assertEquals(List.of(0, 1, 2, 3, 4, 5, 6, 100, 101, 102, 7, 8, 9, 103, 104, 105, 106, 107, 200, 201), next.get(0));
        assertEquals(List.of(202, 203), next.get(1));
    }

    @Test
    void thereIsAlwaysAFirstDivision() {
        assertEquals(List.of(List.of()), Promotion.next(List.<List<Integer>>of(), List.of(), 20));
    }

    @Test
    void theChampionIsTheBestRealManagerUnlessThereAreNone() {
        LeagueTable.Row ai = new LeagueTable.Row(1L, "Ada Ashcombe", true, 38, 30, 0, 8, 80, 30, 90, "", 1);
        LeagueTable.Row real = new LeagueTable.Row(2L, "bob", false, 38, 20, 0, 18, 60, 50, 60, "", 2);
        assertEquals(2L, SeasonService.champion(List.of(ai, real)).squadId());
        assertEquals(1L, SeasonService.champion(List.of(ai)).squadId());
    }

    @Test
    void aSeededTableKeepsTheSeedsInOrderWhenAllElseIsLevel() {
        LeagueTable.Entry zed = new LeagueTable.Entry(1L, 1L, "zed", false);
        LeagueTable.Entry amy = new LeagueTable.Entry(2L, 2L, "amy", false);
        LocalDateTime now = LocalDateTime.of(2027, 5, 30, 20, 0);
        List<LeagueTable.Result> draw = List.of(new LeagueTable.Result(1L, 2L, 1, 1, now));
        assertEquals("zed", LeagueTable.build(List.of(zed, amy), draw, now, true).get(0).username());
        assertEquals("amy", LeagueTable.build(List.of(zed, amy), draw, now).get(0).username());
    }

    @Test
    void sidesAreComparedOnTheRealPointsOfTheirRealManagers() {
        List<RivalryService.Side> sides = RivalryService.sides(List.of(
                new SidePoints(Colours.TEMPO, 20, 1L, false, 60, 2L, true, 90),   // the AI manager doesn't count
                new SidePoints(Colours.TEMPO, 21, 1L, false, 50, 3L, false, 40),
                new SidePoints(Colours.RIOT, 20, 4L, false, 40, 5L, false, 50),
                new SidePoints(Colours.RIOT, 21, 4L, false, 70, 5L, false, 70),
                new SidePoints(Colours.BASTION, 20, 6L, true, 30, 7L, true, 30)));
        assertEquals(List.of(Colours.RIOT, Colours.TEMPO, Colours.BASTION), sides.stream().map(RivalryService.Side::colours).toList());
        RivalryService.Side tempo = sides.get(1);
        assertEquals(50.0, tempo.average());
        assertEquals(2, tempo.managers());
        assertEquals(1, tempo.gameweeksWon()); // gameweek 20: 60 against 45 and 30
        assertEquals(1, sides.get(0).gameweeksWon());
        RivalryService.Side bastion = sides.get(2);
        assertEquals(true, bastion.ai());
        assertEquals(30.0, bastion.average());
        assertNull(RivalryService.sides(List.of()).get(0).average());
    }
}
