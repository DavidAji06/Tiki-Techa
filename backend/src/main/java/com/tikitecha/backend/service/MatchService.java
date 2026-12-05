package com.tikitecha.backend.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;

import com.tikitecha.backend.client.ValuationClient;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.MatchEvent;
import com.tikitecha.backend.model.MatchEventType;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.PriceChange;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.FixtureRepository;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.PlayerRepository;
import com.tikitecha.backend.repository.PriceChangeRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;

@Service
public class MatchService {

    private final SquadPlayerRepository squadPlayerRepository;
    private final MatchRepository matchRepository;
    private final MatchEventRepository matchEventRepository;
    private static final double BASE_RATE = 1.3;
    // added to both sides of the attack/defense ratio so a zero or negative rating can't explode it
    private static final double RATING_SMOOTHING = 1.0;
    // per-side expected goals bounds: no side is hopeless, and no mismatch produces a 40-0
    static final double MIN_EXPECTED_GOALS = 0.2;
    static final double MAX_EXPECTED_GOALS = 4.0;
    private static final Random random = new Random();
    private final SquadRepository squadRepository;
    private record SimulatedScore(int homeGoals, int awayGoals) {}
    private final PlayerRepository playerRepository;
    private final ValuationClient valuationClient;
    private final FixtureRepository fixtureRepository;
    private final PriceChangeRepository priceChangeRepository;

    private static final Logger log = LoggerFactory.getLogger(MatchService.class);

    // price mechanic: predictions at or above RISE_THRESHOLD push the price up, below FALL_THRESHOLD
    // push it down, anything in between holds. Thresholds sit either side of a regular starter's
    // typical prediction (~3.4 points per gameweek), so most established starters hold their value.
    private static final double RISE_THRESHOLD = 4.0;
    private static final double FALL_THRESHOLD = 3.0;
    private static final BigDecimal PRICE_STEP = new BigDecimal("0.1");
    private static final BigDecimal GOAL_BONUS = new BigDecimal("0.1");
    // a player's net price movement per calendar day is capped, so repeatedly simulating matches
    // can't pump (or crash) a price without limit
    private static final BigDecimal DAILY_PRICE_CAP = new BigDecimal("0.3");
    private static final BigDecimal MIN_PRICE = new BigDecimal("3.5");


    private static final double TACTIC_MODIFIER = 1.15; // placeholder value, can be adjusted based on tactics in the future

    public MatchService(
            SquadPlayerRepository squadPlayerRepository,
            MatchRepository matchRepository,
            MatchEventRepository matchEventRepository,
            SquadRepository squadRepository,
            PlayerRepository playerRepository,
            ValuationClient valuationClient,
            FixtureRepository fixtureRepository,
            PriceChangeRepository priceChangeRepository
    ) {
        this.squadPlayerRepository = squadPlayerRepository;
        this.matchRepository = matchRepository;
        this.matchEventRepository = matchEventRepository;
        this.squadRepository = squadRepository;
        this.playerRepository = playerRepository;
        this.valuationClient = valuationClient;
        this.fixtureRepository = fixtureRepository;
        this.priceChangeRepository = priceChangeRepository;
    }

    // @Transactional must sit on the public entry points: Spring's proxy never sees calls to
    // private methods, so an annotation on runSimulation would silently do nothing
    @Transactional
    public Match simulateMatch(Long homeSquadId, Long awaySquadId) {
    return runSimulation(homeSquadId, "Your squad", awaySquadId, "The opponent's squad", 1.0, 1.0);
}

@Transactional
public Match simulateVsAi(Long userSquadId, Long aiSquadId) {
    List<SquadPlayer> userStarters = loadValidStarters(userSquadId, "Your squad");
    AiTactic tactic = scoutOpponent(userStarters);
    return runSimulation(aiSquadId, "The AI manager's squad", userSquadId, "Your squad",
            tactic.attackModifier(), tactic.defenseModifier());
}

    private record AiTactic(double attackModifier, double defenseModifier) {}

    /** The AI scouts the user's weaker side and adjusts its own tactic accordingly. */
    private AiTactic scoutOpponent(List<SquadPlayer> userStarters) {
        double userAttack = calculateAttackRating(userStarters);
        double userDefense = calculateDefenseRating(userStarters);
        if (userDefense < userAttack) {
            return new AiTactic(TACTIC_MODIFIER, 1.0); // exploit the weaker defense
        }
        return new AiTactic(1.0, TACTIC_MODIFIER); // opponent's attack is weaker — sit back
    }

    /**
     * Loads a squad's starting XI and checks it is still a legal lineup: buying and selling players
     * can change who is starting after the lineup was last validated.
     */
    private List<SquadPlayer> loadValidStarters(Long squadId, String whose) {
        List<SquadPlayer> starters = squadPlayerRepository.findBySquadId(squadId).stream()
                .filter(SquadPlayer::isStarting)
                .toList();
        try {
            LineupRules.validateStartingXI(starters);
        } catch (IllegalStateException e) {
            throw new IllegalStateException(whose + " doesn't have a valid starting XI: " + e.getMessage(), e);
        }
        return starters;
    }

    private Match runSimulation(Long homeSquadId, String homeLabel, Long awaySquadId, String awayLabel,
                               double homeAttackModifier, double homeDefenseModifier) {
        Squad homeSquad = squadRepository.findById(homeSquadId)
                .orElseThrow(() -> new IllegalArgumentException(homeLabel + " was not found"));
        Squad awaySquad = squadRepository.findById(awaySquadId)
                .orElseThrow(() -> new IllegalArgumentException(awayLabel + " was not found"));

        List<SquadPlayer> homeStarters = loadValidStarters(homeSquadId, homeLabel);
        List<SquadPlayer> awayStarters = loadValidStarters(awaySquadId, awayLabel);

        SimulatedScore score = computeScore(homeStarters, awayStarters, homeAttackModifier, homeDefenseModifier);

        // call the valuation service before writing anything, so its latency never holds row locks
        // and an outage can't leave a half-applied set of price changes behind
        Map<Integer, Double> predictions = fetchPredictions(homeStarters, awayStarters);

        Match match = new Match();
        match.setHomeSquad(homeSquad);
        match.setAwaySquad(awaySquad);
        match.setHomeScore(score.homeGoals());
        match.setAwayScore(score.awayGoals());
        match.setPlayedAt(java.time.LocalDateTime.now());
        matchRepository.save(match);

        generateMatchEvents(match, score.homeGoals(), score.awayGoals(), homeStarters, awayStarters);

        List<Integer> scorerPlayerIds = matchEventRepository.findByMatchIdOrderByMinuteAsc(match.getId()).stream()
        .filter(event -> event.getEventType() == MatchEventType.GOAL)
        .map(event -> event.getPlayer().getId())
        .toList();

        if (predictions != null) {
            updatePlayerValuations(match, predictions, scorerPlayerIds);
        }

        return match;
    }

    public Map<String, Object> benchmarkVsAi(Long userSquadId, Long aiSquadId, int runs) {
        List<SquadPlayer> userStarters = loadValidStarters(userSquadId, "Your squad");
        List<SquadPlayer> aiStarters = loadValidStarters(aiSquadId, "The AI manager's squad");
        AiTactic tactic = scoutOpponent(userStarters);

        int aiWins = 0;
        int draws = 0;
        int userWins = 0;

        for (int i = 0; i < runs; i++) {
            SimulatedScore score = computeScore(aiStarters, userStarters, tactic.attackModifier(), tactic.defenseModifier());
            if (score.homeGoals() > score.awayGoals()) {
                aiWins++;
            } else if (score.homeGoals() < score.awayGoals()) {
                userWins++;
            } else {
                draws++;
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("runs", runs);
        result.put("aiWins", aiWins);
        result.put("draws", draws);
        result.put("userWins", userWins);
        result.put("aiWinRate", (double) aiWins / runs);
        return result;
    }

    

    private SimulatedScore computeScore(List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters,
                                        double homeAttackModifier, double homeDefenseModifier) {
        double homeAttack = calculateAttackRating(homeStarters) * homeAttackModifier;
        double homeDefense = calculateDefenseRating(homeStarters) * homeDefenseModifier;
        double awayAttack = calculateAttackRating(awayStarters);
        double awayDefense = calculateDefenseRating(awayStarters);

        double homeExpectedGoals = calculateExpectedGoals(homeAttack, awayDefense);
        double awayExpectedGoals = calculateExpectedGoals(awayAttack, homeDefense);

        return new SimulatedScore(samplePoissonGoals(homeExpectedGoals), samplePoissonGoals(awayExpectedGoals));
    }


    private double calculateAttackRating(List<SquadPlayer> startingXI) {
    return startingXI.stream()
            .filter(sp -> sp.getPlayer().getPositionId() == 3 || sp.getPlayer().getPositionId() == 4)
            .mapToDouble(sp -> sp.getPlayer().getGoalsScored() + sp.getPlayer().getAssists())
            .average()
            .orElse(0.0);
    }

    private double calculateDefenseRating(List<SquadPlayer> startingXI) {
        List<SquadPlayer> defenders = startingXI.stream()
                .filter(sp -> sp.getPlayer().getPositionId() == 1 || sp.getPlayer().getPositionId() == 2)
                .toList();

        double avgCleanSheets = defenders.stream()
                .mapToDouble(sp -> sp.getPlayer().getCleanSheets())
                .average()
                .orElse(0.0);

        double avgGoalsConceded = defenders.stream()
                .mapToDouble(sp -> sp.getPlayer().getGoalsConceded())
                .average()
                .orElse(0.0);

        return avgCleanSheets - (avgGoalsConceded * 0.1); //0.1 just a guess value, just to keep clean sheets more weighted but may change
    }

    /**
     * Expected goals for one side. The attack/defense ratio is smoothed so a zero or negative defense
     * rating (few clean sheets, many goals conceded) can't blow it up, and two evenly matched sides,
     * including two all-zero ones at the start of a season, both get about BASE_RATE. The result is
     * clamped so even a huge mismatch yields a believable football scoreline.
     */
    static double calculateExpectedGoals(double attackRating, double opponentDefenseRating) {
        double attack = Math.max(attackRating, 0.0);
        double defense = Math.max(opponentDefenseRating, 0.0);
        double ratio = (attack + RATING_SMOOTHING) / (defense + RATING_SMOOTHING);
        return Math.clamp(BASE_RATE * ratio, MIN_EXPECTED_GOALS, MAX_EXPECTED_GOALS);
    }

        private int samplePoissonGoals(double lambda) {
        double threshold = Math.exp(-lambda);
        int goals = 0;
        double product = 1.0;

        do {
            goals++;
            product *= random.nextDouble();
        } while (product > threshold);

        return goals - 1;
    }

    private void generateMatchEvents(Match match, int homeGoals, int awayGoals, List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters) {
    generateGoalEvents(match, homeGoals, homeStarters);
    generateGoalEvents(match, awayGoals, awayStarters);
    generateCardEvents(match, homeStarters);
    generateCardEvents(match, awayStarters);
}

    private void generateGoalEvents(Match match, int goalCount, List<SquadPlayer> starters) {
        List<SquadPlayer> attackers = starters.stream()
                .filter(sp -> sp.getPlayer().getPositionId() == 3 || sp.getPlayer().getPositionId() == 4)
                .toList();

        if (attackers.isEmpty()) {
            return; // should never happen but just in case
        }

        for (int i = 0; i < goalCount; i++) {
            SquadPlayer scorer = attackers.get(random.nextInt(attackers.size()));

            MatchEvent event = new MatchEvent();
            event.setMatch(match);
            event.setPlayer(scorer.getPlayer());
            event.setEventType(MatchEventType.GOAL);
            event.setMinute(random.nextInt(90) + 1);
            matchEventRepository.save(event);
        }
    }

    private void generateCardEvents(Match match, List<SquadPlayer> starters) {
        for (SquadPlayer sp : starters) {
            double roll = random.nextDouble();

            if (roll < 0.03) { // 3% chance of a yellow card per player
                MatchEvent event = new MatchEvent();
                event.setMatch(match);
                event.setPlayer(sp.getPlayer());
                event.setEventType(MatchEventType.YELLOW_CARD);
                event.setMinute(random.nextInt(90) + 1);
                matchEventRepository.save(event);
            } else if (roll < 0.031) { // additional ~0.1% chance of a red card
                MatchEvent event = new MatchEvent();
                event.setMatch(match);
                event.setPlayer(sp.getPlayer());
                event.setEventType(MatchEventType.RED_CARD);
                event.setMinute(random.nextInt(90) + 1);
                matchEventRepository.save(event);
            }
        }
    }

    /**
     * Returns predicted next-gameweek points for every starter in the match, or null if prices
     * should not move this match (no real gameweeks played yet, or the valuation service is down).
     * The match itself is still played either way.
     */
    private Map<Integer, Double> fetchPredictions(List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters) {
        long gameweeksPlayed = fixtureRepository.countGameweeksStartedBefore(OffsetDateTime.now());
        if (gameweeksPlayed == 0) {
            log.info("No real-world gameweeks played yet; skipping price updates");
            return null;
        }

        // the same real player can start for both squads, so dedupe by id
        Map<Integer, Player> players = Stream.concat(homeStarters.stream(), awayStarters.stream())
                .map(SquadPlayer::getPlayer)
                .collect(Collectors.toMap(Player::getId, p -> p, (a, b) -> a));

        try {
            return valuationClient.predictNextPoints(players.values(), gameweeksPlayed);
        } catch (RestClientException e) {
            log.warn("Valuation service unavailable; match will be played without price updates", e);
            return null;
        }
    }

    private void updatePlayerValuations(Match match, Map<Integer, Double> predictions, List<Integer> scorerPlayerIds) {
        Set<Integer> scorers = new LinkedHashSet<>(scorerPlayerIds);
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();

        // lock the rows so concurrent matches can't both read the same daily total and overshoot the cap
        for (Player player : playerRepository.findAllByIdForUpdate(predictions.keySet())) {
            Double predicted = predictions.get(player.getId());
            if (predicted == null) {
                continue;
            }
            BigDecimal desired = desiredPriceChange(predicted, scorers.contains(player.getId()));
            BigDecimal movedToday = priceChangeRepository.sumMatchDeltaSince(player.getId(), startOfDay);
            BigDecimal delta = capPriceChange(desired, movedToday, player.getNowCost());

            if (delta.signum() == 0) {
                continue;
            }
            player.setNowCost(player.getNowCost().add(delta));
            playerRepository.save(player);
            priceChangeRepository.save(new PriceChange(player, match, delta, now));
        }
    }

    static BigDecimal desiredPriceChange(double predictedNextPoints, boolean scored) {
        BigDecimal change = BigDecimal.ZERO;
        if (predictedNextPoints >= RISE_THRESHOLD) {
            change = change.add(PRICE_STEP);
        } else if (predictedNextPoints < FALL_THRESHOLD) {
            change = change.subtract(PRICE_STEP);
        }
        if (scored) {
            change = change.add(GOAL_BONUS);
        }
        return change;
    }

    /**
     * Clamps a desired price change so the player's net movement today stays within
     * +/- DAILY_PRICE_CAP and the price never drops below MIN_PRICE.
     */
    static BigDecimal capPriceChange(BigDecimal desired, BigDecimal movedToday, BigDecimal currentPrice) {
        BigDecimal maxUp = DAILY_PRICE_CAP.subtract(movedToday).max(BigDecimal.ZERO);
        BigDecimal maxDown = DAILY_PRICE_CAP.add(movedToday).max(BigDecimal.ZERO).negate();
        BigDecimal delta = desired.min(maxUp).max(maxDown);

        if (delta.signum() < 0) {
            // never below the floor; a price already at/below it can't fall further
            delta = delta.max(MIN_PRICE.subtract(currentPrice).min(BigDecimal.ZERO));
        }
        return delta;
    }
}
