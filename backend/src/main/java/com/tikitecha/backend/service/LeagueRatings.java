package com.tikitecha.backend.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import java.util.function.ToDoubleFunction;

import com.tikitecha.backend.dto.PlayerRating;
import com.tikitecha.backend.model.GamePlan;
import com.tikitecha.backend.model.SquadPlayer;

/** How strong an XI is in each of the two league matches. */
final class LeagueRatings {

    /** Club form looks at a player's last few league matches for this manager, and never moves him more than this. */
    static final int CLUB_FORM_MATCHES = 4;
    static final double MAX_CLUB_FORM = 0.10;
    private static final double ORDINARY_RATING = 6.5;
    private static final double FORM_PER_RATING_POINT = 0.08;

    // Gameweek Matches: goals for an attack that scored as many real points as the defence it faced
    private static final double GAMEWEEK_BASE = 1.6;
    private static final int MAX_GAMEWEEK_GOALS = 7;

    record Strength(double attack, double defense) {
        Strength with(GamePlan plan) {
            return new Strength(attack * plan.getAttack(), defense * plan.getDefense());
        }
    }

    private LeagueRatings() {}

    /** What each player's recent league matches for this manager are worth, e.g. 0.04 for 4% better. Newest ratings first. */
    static Map<Integer, Double> clubForm(List<PlayerRating> ratings) {
        Map<Integer, List<Double>> recent = new HashMap<>();
        for (PlayerRating r : ratings) {
            List<Double> his = recent.computeIfAbsent(r.playerId(), id -> new ArrayList<>());
            if (his.size() < CLUB_FORM_MATCHES) {
                his.add(r.rating().doubleValue());
            }
        }
        Map<Integer, Double> form = new HashMap<>();
        recent.forEach((id, his) -> {
            double average = his.stream().mapToDouble(Double::doubleValue).average().orElse(ORDINARY_RATING);
            double boost = Math.clamp((average - ORDINARY_RATING) * FORM_PER_RATING_POINT, -MAX_CLUB_FORM, MAX_CLUB_FORM);
            form.put(id, Math.round(boost * 1000) / 1000.0);
        });
        return form;
    }

    /** Season Match: the ratings every match uses, with each player's goals, assists and clean sheets moved by his club form. */
    static Strength season(List<SquadPlayer> xi, Map<Integer, Double> clubForm) {
        ToDoubleFunction<SquadPlayer> form = sp -> 1 + clubForm.getOrDefault(sp.getPlayer().getId(), 0.0);
        return shortHanded(xi, MatchService.attackRating(xi, form), MatchService.defenseRating(xi, form));
    }

    /** Gameweek Match: the real points the attackers and the defenders averaged that gameweek. Nothing else counts. */
    static Strength gameweek(List<SquadPlayer> xi, Map<Integer, Integer> points) {
        return shortHanded(xi, averagePoints(xi, MatchService::isAttacker, points),
                averagePoints(xi, sp -> !MatchService.isAttacker(sp), points));
    }

    private static double averagePoints(List<SquadPlayer> xi, Predicate<SquadPlayer> which, Map<Integer, Integer> points) {
        return xi.stream().filter(which).mapToDouble(sp -> {
            int his = points.getOrDefault(sp.getPlayer().getId(), 0);
            // a captain never makes a bad gameweek worse
            return sp.isCaptain() && his > 0 ? his * MatchService.CAPTAIN_WEIGHT : his;
        }).average().orElse(0.0);
    }

    /** A squad that can't field eleven plays with what it has, and is weaker for it. */
    private static Strength shortHanded(List<SquadPlayer> xi, double attack, double defense) {
        double share = Math.min(1.0, xi.size() / 11.0);
        return new Strength(attack * share, defense * share);
    }

    /** No luck: the same points always give the same score. */
    static int gameweekGoals(double attack, double opponentDefense) {
        double goals = GAMEWEEK_BASE * (Math.max(attack, 0) + 1) / (Math.max(opponentDefense, 0) + 1);
        return (int) Math.min(MAX_GAMEWEEK_GOALS, Math.round(goals));
    }
}
