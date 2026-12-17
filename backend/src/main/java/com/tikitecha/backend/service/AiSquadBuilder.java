package com.tikitecha.backend.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.function.ToDoubleFunction;

import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.Player;

/**
 * Picks the AI managers' squads from current player stats, under the same rules users follow:
 * £100m, 2 GK / 5 DEF / 5 MID / 3 FWD and at most 3 players per club.
 *
 * <p>The expert squad is the strongest one found. The other levels aim for a share of its attack and
 * defense ratings (AiDifficulty.getStrength), so every level keeps pace with the real season.
 */
final class AiSquadBuilder {

    private static final BigDecimal BUDGET = new BigDecimal("100.0");
    private static final int MAX_PER_TEAM = 3;

    /** The XI to fill, a 4-3-3. Shares give each side a star and some squad players; attacking ones average 1. */
    private record Slot(int positionId, double share) {
        boolean attacking() { return positionId >= LineupRules.MID; }
    }
    private static final List<Slot> STARTING_SLOTS = List.of(
            new Slot(LineupRules.FWD, 1.5), new Slot(LineupRules.MID, 1.2), new Slot(LineupRules.FWD, 1.0),
            new Slot(LineupRules.MID, 0.9), new Slot(LineupRules.FWD, 0.8), new Slot(LineupRules.MID, 0.6),
            new Slot(LineupRules.GK, 1.0), new Slot(LineupRules.DEF, 1.0), new Slot(LineupRules.DEF, 1.0),
            new Slot(LineupRules.DEF, 1.0), new Slot(LineupRules.DEF, 1.0));
    private static final List<Integer> BENCH_POSITIONS =
            List.of(LineupRules.GK, LineupRules.DEF, LineupRules.MID, LineupRules.MID);

    record Selection(List<Player> starters, List<Player> bench) {
        BigDecimal cost() {
            BigDecimal total = BigDecimal.ZERO;
            for (Player p : starters) total = total.add(p.getNowCost());
            for (Player p : bench) total = total.add(p.getNowCost());
            return total;
        }
        double attack() { return average(starters, true); }
        double defense() { return average(starters, false); }

        private static double average(List<Player> players, boolean attacking) {
            return players.stream()
                    .filter(p -> (p.getPositionId() >= LineupRules.MID) == attacking)
                    .mapToDouble(AiSquadBuilder::score)
                    .average().orElse(0.0);
        }
    }

    private interface Value {
        double of(Player player, Slot slot);
    }

    private AiSquadBuilder() {}

    /** A squad for every level, or an empty map if there aren't enough players yet (nothing ingested). */
    static Map<AiDifficulty, Selection> buildAll(List<Player> players) {
        Map<AiDifficulty, Selection> squads = new EnumMap<>(AiDifficulty.class);
        Optional<Selection> best = best(players);
        if (best.isEmpty()) {
            return squads;
        }
        for (AiDifficulty level : AiDifficulty.values()) {
            if (level.getStrength() >= 1.0) {
                squads.put(level, best.get());
                continue;
            }
            double attack = best.get().attack() * level.getStrength();
            double defense = best.get().defense() * level.getStrength();
            pick(players, (player, slot) -> -Math.abs(score(player) - slot.share() * (slot.attacking() ? attack : defense)))
                    .ifPresent(selection -> squads.put(level, selection));
        }
        return squads;
    }

    /**
     * A squad of the given strength for a manager in a colour league. Managers have their own taste in
     * players, worked out from the seed, so two of the same strength don't turn up with the same team.
     */
    static Optional<Selection> build(List<Player> players, Selection best, double strength, long seed) {
        Random random = new Random(seed);
        Map<Integer, Double> taste = new HashMap<>();
        players.stream().sorted(Comparator.comparing(Player::getId))
                .forEach(p -> taste.put(p.getId(), random.nextDouble()));
        double attack = best.attack() * strength;
        double defense = best.defense() * strength;
        return pick(players, (player, slot) -> {
            double target = slot.share() * (slot.attacking() ? attack : defense);
            return taste.get(player.getId()) * 0.3 * Math.max(target, 1) - Math.abs(score(player) - target);
        });
    }

    /** The strongest squad, which the others are measured against; empty if nothing has been ingested. */
    static Optional<Selection> best(List<Player> players) {
        return pick(players, (player, slot) -> score(player));
    }

    /** What a player adds to the rating MatchService works out for his half of the pitch. */
    static double score(Player p) {
        return p.getPositionId() >= LineupRules.MID
                ? p.getGoalsScored() + p.getAssists()
                : p.getCleanSheets() - p.getGoalsConceded() * MatchService.GOALS_CONCEDED_WEIGHT;
    }

    /**
     * Fills each slot with the player worth most after paying for him. Cost starts out nearly free and
     * is made to matter more until the squad fits the budget, so money goes where it buys the most.
     */
    private static Optional<Selection> pick(List<Player> players, Value value) {
        for (double costWeight = 0.001; costWeight < 20; costWeight += 0.05) {
            Optional<Selection> selection = fill(players, value, costWeight);
            if (selection.isEmpty() || selection.get().cost().compareTo(BUDGET) <= 0) {
                return selection;
            }
        }
        return Optional.empty();
    }

    private static Optional<Selection> fill(List<Player> players, Value value, double costWeight) {
        List<Player> chosen = new ArrayList<>();
        Map<Integer, Integer> perTeam = new HashMap<>();
        for (Slot slot : STARTING_SLOTS) {
            if (!add(players, slot.positionId(), p -> value.of(p, slot) - costWeight * p.getNowCost().doubleValue(), chosen, perTeam)) {
                return Optional.empty();
            }
        }
        // the bench never plays, so it is as cheap as possible; minutes only break ties between equal prices
        for (int positionId : BENCH_POSITIONS) {
            if (!add(players, positionId, p -> p.getMinutes() * 1e-6 - p.getNowCost().doubleValue(), chosen, perTeam)) {
                return Optional.empty();
            }
        }
        int xi = STARTING_SLOTS.size();
        return Optional.of(new Selection(List.copyOf(chosen.subList(0, xi)), List.copyOf(chosen.subList(xi, chosen.size()))));
    }

    private static boolean add(List<Player> players, int positionId, ToDoubleFunction<Player> worth,
                               List<Player> chosen, Map<Integer, Integer> perTeam) {
        Optional<Player> pick = players.stream()
                .filter(p -> p.getPositionId() == positionId && !chosen.contains(p))
                .filter(p -> perTeam.getOrDefault(p.getTeam().getId(), 0) < MAX_PER_TEAM)
                // the id makes ties predictable: the same stats always give the same squad
                .max(Comparator.comparingDouble(worth).thenComparing(Player::getId));
        pick.ifPresent(p -> {
            chosen.add(p);
            perTeam.merge(p.getTeam().getId(), 1, Integer::sum);
        });
        return pick.isPresent();
    }
}
