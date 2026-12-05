package com.tikitecha.backend.service;

import static com.tikitecha.backend.service.LineupRules.DEF;
import static com.tikitecha.backend.service.LineupRules.FWD;
import static com.tikitecha.backend.service.LineupRules.GK;
import static com.tikitecha.backend.service.LineupRules.MID;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import org.junit.jupiter.api.Test;

class LineupRulesTest {

    private static List<Integer> lineup(int gk, int def, int mid, int fwd) {
        List<Integer> positions = new ArrayList<>();
        positions.addAll(Collections.nCopies(gk, GK));
        positions.addAll(Collections.nCopies(def, DEF));
        positions.addAll(Collections.nCopies(mid, MID));
        positions.addAll(Collections.nCopies(fwd, FWD));
        return positions;
    }

    private static void assertRejected(List<Integer> positions, String messageFragment) {
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> LineupRules.validatePositions(positions));
        assertTrue(e.getMessage().contains(messageFragment), () -> "unexpected message: " + e.getMessage());
    }

    @Test
    void acceptsCommonFormations() {
        assertDoesNotThrow(() -> LineupRules.validatePositions(lineup(1, 4, 4, 2)));
        assertDoesNotThrow(() -> LineupRules.validatePositions(lineup(1, 3, 4, 3)));
        assertDoesNotThrow(() -> LineupRules.validatePositions(lineup(1, 5, 4, 1)));
        assertDoesNotThrow(() -> LineupRules.validatePositions(lineup(1, 3, 5, 2)));
    }

    @Test
    void rejectsWrongPlayerCount() {
        assertRejected(lineup(1, 4, 4, 1), "exactly 11");    // 10, e.g. after selling a starter
        assertRejected(lineup(2, 5, 5, 3), "exactly 11");    // a whole squad marked as starting
        assertRejected(List.of(), "exactly 11");
    }

    @Test
    void rejectsGoalkeeperCount() {
        assertRejected(lineup(0, 5, 4, 2), "goalkeeper");
        assertRejected(lineup(2, 4, 3, 2), "goalkeeper");
    }

    @Test
    void rejectsOutfieldBounds() {
        assertRejected(lineup(1, 2, 5, 3), "defenders");
        assertRejected(lineup(1, 5, 1, 4), "midfielders");
        assertRejected(lineup(1, 5, 5, 0), "forwards");
    }
}
