package com.tikitecha.backend.service;

import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.function.IntUnaryOperator;

import com.tikitecha.backend.model.League;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.MatchType;
import com.tikitecha.backend.model.Squad;

/** Who plays whom: every place meets every other once, then again with the grounds swapped, and so on. */
final class FixtureList {

    /** In a colour league, where everyone meets twice and a gameweek has two rounds. */
    static final int PLACES = 20;
    static final int ROUNDS = 2 * (PLACES - 1);
    static final int ROUNDS_PER_GAMEWEEK = 2;

    record Pairing(int home, int away) {}

    private FixtureList() {}

    static int roundsToMeetAll(int places) {
        return places % 2 == 0 ? places - 1 : places;
    }

    /**
     * The matches in one round, counting from 0. Once everyone has met, the list repeats with the grounds
     * swapped. That takes an odd number of rounds, so two places that met in a Season Match (even rounds)
     * meet again in a Gameweek Match. With an odd number of places, someone sits out each round.
     */
    static List<Pairing> round(int round, int places) {
        int half = roundsToMeetAll(places);
        int turn = round % half;
        boolean returnMatch = round / half % 2 == 1;
        List<Pairing> pairings = new ArrayList<>();
        for (int i = 0; i < (half + 1) / 2; i++) {
            // the circle method: the last place stays put and the others move round it
            int one = (turn + i) % half;
            int other = i == 0 ? half : (turn + half - i) % half;
            if (one >= places || other >= places) {
                continue; // drawn against the place that isn't there
            }
            // alternating who is at home keeps long runs of home or away matches short
            boolean oneAtHome = (i == 0 ? turn % 2 == 0 : i % 2 == 0) != returnMatch;
            pairings.add(oneAtHome ? new Pairing(one, other) : new Pairing(other, one));
        }
        return pairings;
    }

    /** A place for each squad, in the order given. */
    static List<LeaguePlace> places(League league, List<Squad> squads) {
        List<LeaguePlace> places = new ArrayList<>();
        for (int slot = 0; slot < squads.size(); slot++) {
            places.add(new LeaguePlace(league, slot, squads.get(slot)));
        }
        return places;
    }

    /**
     * Rounds played alongside the real gameweeks: each gameweek has a Season Match round, then a Gameweek Match round.
     *
     * @param gameweek the real gameweek of the n-th gameweek of fixtures, counting from 0
     */
    static List<LeagueFixture> byGameweek(League league, List<LeaguePlace> places, int rounds, IntUnaryOperator gameweek) {
        List<LeagueFixture> fixtures = new ArrayList<>();
        for (int round = 0; round < rounds; round++) {
            MatchType type = MatchType.values()[round % ROUNDS_PER_GAMEWEEK];
            for (Pairing p : round(round, places.size())) {
                fixtures.add(new LeagueFixture(league, gameweek.applyAsInt(round / ROUNDS_PER_GAMEWEEK), type,
                        places.get(p.home()), places.get(p.away())));
            }
        }
        return fixtures;
    }

    /** One round an evening, the first at the time given. */
    static List<LeagueFixture> byEvening(League league, List<LeaguePlace> places, int rounds, ZonedDateTime first) {
        List<LeagueFixture> fixtures = new ArrayList<>();
        for (int round = 0; round < rounds; round++) {
            for (Pairing p : round(round, places.size())) {
                fixtures.add(new LeagueFixture(league, round + 1, first.plusDays(round).toOffsetDateTime(),
                        places.get(p.home()), places.get(p.away())));
            }
        }
        return fixtures;
    }
}
