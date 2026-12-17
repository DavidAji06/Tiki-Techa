package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.SquadPlayer;

class MatchPerformancesTest {

    private static SquadPlayer starter(int positionId, int goals, int cleanSheets, int conceded) {
        Player player = new Player();
        player.setPositionId(positionId);
        player.setGoalsScored(goals);
        player.setAssists(0);
        player.setCleanSheets(cleanSheets);
        player.setGoalsConceded(conceded);
        SquadPlayer entry = new SquadPlayer();
        entry.setPlayer(player);
        return entry;
    }

    @Test
    void anAttackingCaptainOnlyLiftsTheAttack() {
        List<SquadPlayer> side = List.of(starter(4, 8, 0, 0), starter(3, 4, 0, 0), starter(2, 0, 4, 10));
        assertEquals(6.0, MatchService.calculateAttackRating(side), 1e-9);
        side.get(0).setCaptain(true);
        assertEquals((8 * MatchService.CAPTAIN_WEIGHT + 4) / 2, MatchService.calculateAttackRating(side), 1e-9);
        assertEquals(3.0, MatchService.calculateDefenseRating(side), 1e-9);
    }

    @Test
    void aDefensiveCaptainNeverMakesTheDefenseWorse() {
        List<SquadPlayer> side = List.of(starter(1, 0, 0, 30), starter(2, 0, 1, 30));
        double before = MatchService.calculateDefenseRating(side);
        for (SquadPlayer captain : side) {
            side.forEach(sp -> sp.setCaptain(sp == captain));
            assertTrue(MatchService.calculateDefenseRating(side) >= before);
        }
    }

    @Test
    void ratingsRewardWhatHappenedAndStayInRange() {
        BigDecimal quiet = PerformanceRatings.rate(4, 0, 0, 1, 1, false, false, 0);
        assertEquals(new BigDecimal("6.3"), quiet);
        assertTrue(PerformanceRatings.rate(4, 1, 0, 1, 1, false, false, 0).compareTo(quiet) > 0);
        assertTrue(PerformanceRatings.rate(4, 0, 0, 1, 1, false, true, 0).compareTo(quiet) < 0);
        assertTrue(PerformanceRatings.rate(1, 0, 0, 0, 0, false, false, 0).compareTo(quiet) > 0); // clean sheet
        assertEquals(new BigDecimal("10.0"), PerformanceRatings.rate(4, 6, 2, 8, 0, false, false, 0.6));
        assertEquals(new BigDecimal("3.0"), PerformanceRatings.rate(1, 0, 0, 0, 9, true, true, -0.6));
    }
}
