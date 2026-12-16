package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Team;

class AiSquadBuilderTest {

    private final List<Player> market = market(7);

    /** 20 clubs of 25 players, where better players usually cost more. */
    private static List<Player> market(long seed) {
        Random random = new Random(seed);
        List<Player> players = new ArrayList<>();
        int[] positions = {1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4};
        for (int team = 1; team <= 20; team++) {
            for (int position : positions) {
                double quality = Math.pow(random.nextDouble(), 2);
                Player p = new Player();
                p.setId(players.size() + 1);
                p.setTeam(new Team(team, "Team " + team, "T" + team));
                p.setPositionId(position);
                p.setGoalsScored(position >= 3 ? (int) (quality * 14) : 0);
                p.setAssists(position >= 3 ? (int) (quality * 8) : 0);
                p.setCleanSheets((int) (quality * 9));
                p.setGoalsConceded((int) (25 - quality * 12));
                p.setMinutes((int) (quality * 1400));
                double price = 4 + quality * (position >= 3 ? 9 : 2.5) + random.nextDouble() * 0.8;
                p.setNowCost(BigDecimal.valueOf(price).setScale(1, RoundingMode.HALF_UP));
                players.add(p);
            }
        }
        return players;
    }

    private static List<Player> all(AiSquadBuilder.Selection s) {
        return Stream.concat(s.starters().stream(), s.bench().stream()).toList();
    }

    @Test
    void everySquadFollowsTheSameRulesAsUsers() {
        Map<AiDifficulty, AiSquadBuilder.Selection> squads = AiSquadBuilder.buildAll(market);
        assertEquals(AiDifficulty.values().length, squads.size());

        squads.forEach((level, squad) -> {
            List<Player> players = all(squad);
            assertEquals(15, players.stream().distinct().count(), level + " has 15 different players");
            assertTrue(squad.cost().compareTo(new BigDecimal("100")) <= 0, () -> level + " cost " + squad.cost());
            LineupRules.validatePositions(squad.starters().stream().map(Player::getPositionId).toList());

            Map<Integer, Long> byPosition = players.stream().collect(Collectors.groupingBy(Player::getPositionId, Collectors.counting()));
            assertEquals(Map.of(1, 2L, 2, 5L, 3, 5L, 4, 3L), byPosition, level.toString());
            players.stream().collect(Collectors.groupingBy(p -> p.getTeam().getId(), Collectors.counting()))
                    .forEach((team, count) -> assertTrue(count <= 3, () -> level + " has " + count + " from team " + team));
        });
    }

    @Test
    void harderLevelsAreStrongerAtBothEnds() {
        Map<AiDifficulty, AiSquadBuilder.Selection> squads = AiSquadBuilder.buildAll(market);
        AiDifficulty[] levels = AiDifficulty.values();
        for (int i = 1; i < levels.length; i++) {
            AiSquadBuilder.Selection easier = squads.get(levels[i - 1]);
            AiSquadBuilder.Selection harder = squads.get(levels[i]);
            assertTrue(harder.attack() > easier.attack(), levels[i] + " attack");
            assertTrue(harder.defense() > easier.defense(), levels[i] + " defense");
        }
    }

    @Test
    void lowerLevelsLandNearTheirShareOfTheBestSquad() {
        Map<AiDifficulty, AiSquadBuilder.Selection> squads = AiSquadBuilder.buildAll(market);
        double best = squads.get(AiDifficulty.EXPERT).attack();
        assertEquals(best * AiDifficulty.MEDIUM.getStrength(), squads.get(AiDifficulty.MEDIUM).attack(), best * 0.12);
        assertEquals(best * AiDifficulty.EASY.getStrength(), squads.get(AiDifficulty.EASY).attack(), best * 0.12);
    }

    @Test
    void sameStatsGiveTheSameSquads() {
        assertEquals(all(AiSquadBuilder.buildAll(market).get(AiDifficulty.HARD)), all(AiSquadBuilder.buildAll(market).get(AiDifficulty.HARD)));
    }

    @Test
    void worksBeforeAnyMatchHasBeenPlayed() {
        market.forEach(p -> { p.setGoalsScored(0); p.setAssists(0); p.setCleanSheets(0); p.setGoalsConceded(0); });
        assertEquals(AiDifficulty.values().length, AiSquadBuilder.buildAll(market).size());
    }

    @Test
    void noSquadsUntilPlayersAreIngested() {
        assertTrue(AiSquadBuilder.buildAll(List.of()).isEmpty());
        assertTrue(AiSquadBuilder.buildAll(market.subList(0, 10)).isEmpty());
    }
}
