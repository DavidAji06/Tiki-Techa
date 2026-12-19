package com.tikitecha.backend.service;

import java.util.ArrayList;
import java.util.List;

/**
 * Who plays in which division of a side next season. Everyone is put in one order and cut into divisions of
 * twenty: the best three real managers of a division go ahead of the worst three of the one above. Only real
 * managers are listed, so AI managers give up their places first, and a division with room takes more from below.
 */
final class Promotion {

    /** How many real managers go up from each division, and down from the one above. */
    static final int MOVE = 3;

    private Promotion() {}

    /**
     * @param divisions the real managers of each division, best first, top division first
     * @param newcomers real managers who weren't in any of them; they start at the bottom
     * @return next season's divisions, at least one, each with up to {@code places} real managers
     */
    static <T> List<List<T>> next(List<List<T>> divisions, List<T> newcomers, int places) {
        List<T> order = new ArrayList<>();
        List<T> relegated = List.of();
        for (int d = 0; d < divisions.size(); d++) {
            List<T> here = divisions.get(d);
            int up = d == 0 ? 0 : Math.min(MOVE, here.size());
            int down = d == divisions.size() - 1 ? 0 : Math.min(MOVE, here.size() - up);
            order.addAll(here.subList(0, up));
            order.addAll(relegated);
            order.addAll(here.subList(up, here.size() - down));
            relegated = here.subList(here.size() - down, here.size());
        }
        order.addAll(relegated);
        order.addAll(newcomers);
        List<List<T>> next = new ArrayList<>();
        for (int i = 0; i < order.size(); i += places) {
            next.add(List.copyOf(order.subList(i, Math.min(order.size(), i + places))));
        }
        if (next.isEmpty()) {
            next.add(List.of());
        }
        return next;
    }
}
