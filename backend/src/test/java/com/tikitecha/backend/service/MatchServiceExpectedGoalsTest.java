package com.tikitecha.backend.service;

import static com.tikitecha.backend.service.MatchService.MAX_EXPECTED_GOALS;
import static com.tikitecha.backend.service.MatchService.MIN_EXPECTED_GOALS;
import static com.tikitecha.backend.service.MatchService.calculateExpectedGoals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class MatchServiceExpectedGoalsTest {

    @Test
    void negativeDefenseNoLongerExplodes() {
        // few clean sheets and many goals conceded give a negative defense rating; this used to be
        // floored at 0.1 and divided into, giving ~100 expected goals
        double xg = calculateExpectedGoals(8.0, -1.5);
        assertTrue(xg <= MAX_EXPECTED_GOALS, () -> "xG was " + xg);
    }

    @Test
    void zeroDefenseIsBounded() {
        assertTrue(calculateExpectedGoals(20.0, 0.0) <= MAX_EXPECTED_GOALS);
    }

    @Test
    void evenlyMatchedSidesGetTheBaseRate() {
        assertEquals(1.3, calculateExpectedGoals(0.0, 0.0), 1e-9);   // start of season: all ratings zero
        assertEquals(1.3, calculateExpectedGoals(5.0, 5.0), 1e-9);
    }

    @Test
    void strongerAttackScoresMore() {
        double weak = calculateExpectedGoals(2.0, 4.0);
        double strong = calculateExpectedGoals(6.0, 4.0);
        assertTrue(strong > weak);
    }

    @Test
    void neverBelowTheFloor() {
        assertTrue(calculateExpectedGoals(0.0, 50.0) >= MIN_EXPECTED_GOALS);
        assertTrue(calculateExpectedGoals(-3.0, 50.0) >= MIN_EXPECTED_GOALS);
    }

    @Test
    void realisticMidSeasonMatchupStaysRealistic() {
        // attack: avg season goals+assists of MID/FWD; defense: avg clean sheets - 0.1 * avg goals conceded
        double xg = calculateExpectedGoals(6.0, 5.0 - 0.1 * 18.0);
        assertTrue(xg > 1.0 && xg < 3.0, () -> "xG was " + xg);
    }
}
