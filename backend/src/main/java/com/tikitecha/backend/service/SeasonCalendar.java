package com.tikitecha.backend.service;

import java.util.Optional;

/** Where league seasons fall in the real one: gameweeks 1 to 19, then 20 to 38. */
final class SeasonCalendar {

    private static final int HALF = FixtureList.ROUNDS / FixtureList.ROUNDS_PER_GAMEWEEK;
    private static final int LAST_GAMEWEEK = 2 * HALF;
    /** A half with fewer gameweeks than this left isn't worth starting; the next one is waited for. */
    static final int SHORTEST = 5;

    record Span(int firstGameweek, int lastGameweek) {}

    private SeasonCalendar() {}

    /**
     * The season to open next, given the first gameweek that hasn't started. It is shorter than usual if its
     * half is already under way.
     */
    static Optional<Span> next(int nextGameweek) {
        if (nextGameweek <= HALF) {
            return Optional.of(HALF - nextGameweek + 1 >= SHORTEST
                    ? new Span(nextGameweek, HALF) : new Span(HALF + 1, LAST_GAMEWEEK));
        }
        return LAST_GAMEWEEK - nextGameweek + 1 >= SHORTEST
                ? Optional.of(new Span(nextGameweek, LAST_GAMEWEEK)) : Optional.empty();
    }
}
