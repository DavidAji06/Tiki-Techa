package com.tikitecha.backend.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Turns what a player did in a simulated match into a rating out of 10. */
final class PerformanceRatings {

    private static final double BASE = 6.3;
    private static final double MIN = 3.0;
    private static final double MAX = 10.0;

    private PerformanceRatings() {}

    /** A Gameweek Match rating: real points and nothing else, so 2 for just playing is an ordinary 6. */
    static BigDecimal rateGameweek(int points) {
        return BigDecimal.valueOf(Math.clamp(5.2 + points * 0.4, MIN, MAX)).setScale(1, RoundingMode.HALF_UP);
    }

    /** @param variation the part of his game that the events don't show; about -0.6 to 0.6 */
    static BigDecimal rate(int positionId, int goals, int assists, int scored, int conceded,
                           boolean yellow, boolean red, double variation) {
        double rating = BASE + variation + goals * 1.1 + assists * 0.7;
        if (positionId == LineupRules.GK || positionId == LineupRules.DEF) {
            rating += conceded == 0 ? 0.9 : -0.3 * (conceded - 1);
        }
        rating += Integer.signum(scored - conceded) * 0.3;
        if (yellow) rating -= 0.3;
        if (red) rating -= 1.5;
        return BigDecimal.valueOf(Math.clamp(rating, MIN, MAX)).setScale(1, RoundingMode.HALF_UP);
    }
}
