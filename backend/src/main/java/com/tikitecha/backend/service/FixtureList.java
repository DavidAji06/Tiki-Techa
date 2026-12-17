package com.tikitecha.backend.service;

import java.util.ArrayList;
import java.util.List;

/** Who plays whom: every place meets every other twice, once at home and once away, two rounds to a gameweek. */
final class FixtureList {

    static final int PLACES = 20;
    static final int ROUNDS = 2 * (PLACES - 1);
    static final int ROUNDS_PER_GAMEWEEK = 2;

    record Pairing(int home, int away) {}

    private FixtureList() {}

    /**
     * The matches in one round, 0 to 37. The second half of the season repeats the first with the grounds
     * swapped. A half is 19 rounds, an odd number, so two places that met in a Season Match (even rounds)
     * meet again in a Gameweek Match.
     */
    static List<Pairing> round(int round) {
        int half = PLACES - 1;
        int turn = round % half;
        boolean returnMatch = round >= half;
        List<Pairing> pairings = new ArrayList<>();
        for (int i = 0; i < PLACES / 2; i++) {
            // the circle method: the last place stays put and the others move round it
            int one = (turn + i) % half;
            int other = i == 0 ? half : (turn + half - i) % half;
            // alternating who is at home keeps long runs of home or away matches short
            boolean oneAtHome = (i == 0 ? turn % 2 == 0 : i % 2 == 0) != returnMatch;
            pairings.add(oneAtHome ? new Pairing(one, other) : new Pairing(other, one));
        }
        return pairings;
    }
}
