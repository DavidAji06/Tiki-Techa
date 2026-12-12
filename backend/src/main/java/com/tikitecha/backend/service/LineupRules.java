package com.tikitecha.backend.service;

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
        validatePositions(starters.stream().map(sp -> sp.getPlayer().getPositionId()).toList());
    }

    /** Whether the given starters form a legal starting XI (the squad can play a match). */
    public static boolean isValidStartingXI(List<SquadPlayer> starters) {
        try {
            validateStartingXI(starters);
            return true;
        } catch (IllegalStateException e) {
            return false;
        }
    }

    /** @throws IllegalStateException describing the first rule the given starters' positions break */
    static void validatePositions(List<Integer> positionIds) {
        if (positionIds.size() != 11) {
            throw new IllegalStateException("Starting XI must contain exactly 11 players (has " + positionIds.size() + ")");
        }

        long gkCount = positionIds.stream().filter(p -> p == GK).count();
        long defCount = positionIds.stream().filter(p -> p == DEF).count();
        long midCount = positionIds.stream().filter(p -> p == MID).count();
        long fwdCount = positionIds.stream().filter(p -> p == FWD).count();

        if (gkCount != 1) {
            throw new IllegalStateException("Starting XI must contain exactly 1 goalkeeper");
        }
        if (defCount < 3 || defCount > 5) {
            throw new IllegalStateException("Starting XI must contain between 3 and 5 defenders");
        }
        if (midCount < 2 || midCount > 5) {
            throw new IllegalStateException("Starting XI must contain between 2 and 5 midfielders");
        }
        if (fwdCount < 1 || fwdCount > 3) {
            throw new IllegalStateException("Starting XI must contain between 1 and 3 forwards");
        }
    }
}
