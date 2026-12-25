package com.tikitecha.backend.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.tikitecha.backend.model.SquadPlayer;

/**
 * The rules a starting XI must satisfy. Checked when a lineup is set and again before every match,
 * since buying or selling players can change a squad's starters after its lineup was validated.
 */
public final class LineupRules {

    static final int GK = 1;
    static final int DEF = 2;
    static final int MID = 3;
    static final int FWD = 4;

    private LineupRules() {}

    static void validateStartingXI(List<SquadPlayer> starters) {
        validatePositions(positionsOf(starters));
    }

    /**
     * The XI a squad plays with once the deadline has passed: the saved one if it is legal, otherwise the
     * best the squad can field. That can be fewer than eleven players, or a position short.
     */
    static List<SquadPlayer> playableXI(List<SquadPlayer> squad) {
        List<SquadPlayer> saved = squad.stream().filter(SquadPlayer::isStarting).toList();
        if (isValidStartingXI(saved)) {
            return saved;
        }
        // saved starters keep their places as far as possible, then the highest scorers come in
        List<SquadPlayer> ranked = squad.stream().sorted(Comparator.comparing(SquadPlayer::isStarting).reversed()
                .thenComparing(sp -> -sp.getPlayer().getTotalPoints())
                .thenComparing(sp -> sp.getPlayer().getId())).toList();
        List<SquadPlayer> xi = new ArrayList<>();
        for (int position = GK; position <= FWD; position++) {
            int wanted = position;
            ranked.stream().filter(sp -> sp.getPlayer().getPositionId() == wanted).limit(FEWEST[position]).forEach(xi::add);
        }
        for (SquadPlayer sp : ranked) {
            int position = sp.getPlayer().getPositionId();
            long already = xi.stream().filter(x -> x.getPlayer().getPositionId() == position).count();
            if (xi.size() < 11 && !xi.contains(sp) && already < MOST[position]) {
                xi.add(sp);
            }
        }
        return xi;
    }

    // how many of each position a starting XI may have, by position id
    private static final int[] FEWEST = {0, 1, 3, 2, 1};
    private static final int[] MOST = {0, 1, 5, 5, 3};
    private static final String[] PLURAL = {"", "", "defenders", "midfielders", "forwards"};

    /** Whether the given starters form a legal starting XI (the squad can play a match). */
    public static boolean isValidStartingXI(List<SquadPlayer> starters) {
        return problem(positionsOf(starters)) == null;
    }

    /** @throws IllegalStateException describing the first rule the given starters' positions break */
    static void validatePositions(List<Integer> positionIds) {
        String problem = problem(positionIds);
        if (problem != null) {
            throw new IllegalStateException(problem);
        }
    }

    /** The first rule the positions break, or null if they make a legal XI. */
    private static String problem(List<Integer> positionIds) {
        if (positionIds.size() != 11) {
            return "Starting XI must contain exactly 11 players (has " + positionIds.size() + ")";
        }
        for (int position = GK; position <= FWD; position++) {
            int wanted = position;
            long count = positionIds.stream().filter(p -> p == wanted).count();
            if (count < FEWEST[position] || count > MOST[position]) {
                return position == GK
                        ? "Starting XI must contain exactly 1 goalkeeper"
                        : "Starting XI must contain between " + FEWEST[position] + " and " + MOST[position] + " " + PLURAL[position];
            }
        }
        return null;
    }

    private static List<Integer> positionsOf(List<SquadPlayer> starters) {
        return starters.stream().map(sp -> sp.getPlayer().getPositionId()).toList();
    }
}
