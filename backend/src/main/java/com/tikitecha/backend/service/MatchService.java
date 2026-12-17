package com.tikitecha.backend.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.Predicate;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClientException;

import com.tikitecha.backend.client.ValuationClient;
import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.DataRefresh;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.MatchEvent;
import com.tikitecha.backend.model.MatchEventType;
import com.tikitecha.backend.model.MatchPerformance;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.PriceChange;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.DataRefreshRepository;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchPerformanceRepository;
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
    private final DataRefreshRepository dataRefreshRepository;
    private final PriceChangeRepository priceChangeRepository;
    private final MatchPerformanceRepository matchPerformanceRepository;
    private final TransactionTemplate transactionTemplate;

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
    // how many matches a squad can start per calendar day that move market prices; matches past this
    // are still played, just without price changes. Stops managers replaying matches to farm price rises
    static final int MAX_PRICE_MOVING_MATCHES_PER_DAY = 1;


    // clean sheets count for most of a defense rating; just a guess value, but may change
    static final double GOALS_CONCEDED_WEIGHT = 0.1;

    // how much more a captain's goals and assists (or clean sheets) count towards his side's rating
    static final double CAPTAIN_WEIGHT = 1.25;
    // and how much likelier he is than any other attacker to be the one who scores
    private static final double CAPTAIN_SCORER_WEIGHT = 1.5;
    private static final double ASSIST_CHANCE = 0.75;

    public MatchService(
            SquadPlayerRepository squadPlayerRepository,
            MatchRepository matchRepository,
            MatchEventRepository matchEventRepository,
            SquadRepository squadRepository,
            PlayerRepository playerRepository,
            ValuationClient valuationClient,
            DataRefreshRepository dataRefreshRepository,
            PriceChangeRepository priceChangeRepository,
            MatchPerformanceRepository matchPerformanceRepository,
            PlatformTransactionManager transactionManager
    ) {
        this.squadPlayerRepository = squadPlayerRepository;
        this.matchRepository = matchRepository;
        this.matchEventRepository = matchEventRepository;
        this.squadRepository = squadRepository;
        this.playerRepository = playerRepository;
        this.valuationClient = valuationClient;
        this.dataRefreshRepository = dataRefreshRepository;
        this.priceChangeRepository = priceChangeRepository;
        this.matchPerformanceRepository = matchPerformanceRepository;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    // Not @Transactional: runSimulation calls the valuation service over HTTP first, with no
    // transaction (and so no database connection or row lock) held, then does all of its writes
    // in one short transaction.
    /**
     * Plays the user's squad against another. Only matches against other users count for anything:
     * AI opponents can't be played in the league, and never move prices.
     */
    public Match simulateMatch(Long userSquadId, Long opponentSquadId, boolean league, boolean userAtHome) {
        Squad opponent = squadRepository.findById(opponentSquadId)
                .orElseThrow(() -> new IllegalArgumentException("The opponent's squad was not found"));

        if (opponent.isAi()) {
            if (league) {
                throw new IllegalArgumentException("League matches are only played against other managers");
            }
            Tactic tactic = scoutOpponent(loadValidStarters(userSquadId, YOUR_SQUAD), opponent.getAiDifficulty());
            // the AI hosts: only the home side's tactic is applied
            return runSimulation(new MatchSetup(opponentSquadId, THEIR_SQUAD, userSquadId, YOUR_SQUAD,
                    userSquadId, tactic, null, false));
        }

        Long homeId = userAtHome ? userSquadId : opponentSquadId;
        Long awayId = userAtHome ? opponentSquadId : userSquadId;
        String leagueKey = league ? Match.leagueKey(homeId, awayId) : null;
        if (league && matchRepository.existsByLeagueKey(leagueKey)) {
            throw new IllegalStateException("This league match has already been played");
        }
        return runSimulation(new MatchSetup(homeId, userAtHome ? YOUR_SQUAD : THEIR_SQUAD,
                awayId, userAtHome ? THEIR_SQUAD : YOUR_SQUAD, userSquadId, Tactic.NONE, leagueKey, true));
    }

    private static final String YOUR_SQUAD = "Your squad";
    private static final String THEIR_SQUAD = "The opponent's squad";

    private record Tactic(double attackModifier, double defenseModifier) {
        static final Tactic NONE = new Tactic(1.0, 1.0);
    }

    /**
     * @param initiatorSquadId the squad whose manager started the match, charged against
     *                         MAX_PRICE_MOVING_MATCHES_PER_DAY
     * @param leagueKey see Match.leagueKey; null for a friendly
     * @param canMovePrices whether this kind of match may move prices at all
     */
    private record MatchSetup(Long homeSquadId, String homeLabel, Long awaySquadId, String awayLabel,
                              Long initiatorSquadId, Tactic homeTactic, String leagueKey, boolean canMovePrices) {}

    /** The AI scouts the user's weaker side and adjusts its own tactic accordingly. */
    private Tactic scoutOpponent(List<SquadPlayer> userStarters, AiDifficulty level) {
        double userAttack = calculateAttackRating(userStarters);
        double userDefense = calculateDefenseRating(userStarters);
        if (userDefense < userAttack) {
            return new Tactic(level.getTacticModifier(), 1.0); // exploit the weaker defense
        }
        return new Tactic(1.0, level.getTacticModifier()); // opponent's attack is weaker — sit back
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

    /**
     * Plays a match. Reads and the valuation-service call happen outside any transaction; the match,
     * its events and any price changes are then written in one transaction.
     */
    private Match runSimulation(MatchSetup setup) {
        Long initiatorSquadId = setup.initiatorSquadId();
        Squad homeSquad = squadRepository.findById(setup.homeSquadId())
                .orElseThrow(() -> new IllegalArgumentException(setup.homeLabel() + " was not found"));
        Squad awaySquad = squadRepository.findById(setup.awaySquadId())
                .orElseThrow(() -> new IllegalArgumentException(setup.awayLabel() + " was not found"));

        List<SquadPlayer> homeStarters = loadValidStarters(setup.homeSquadId(), setup.homeLabel());
        List<SquadPlayer> awayStarters = loadValidStarters(setup.awaySquadId(), setup.awayLabel());

        SimulatedScore score = computeScore(homeStarters, awayStarters, setup.homeTactic());

        // the HTTP call runs before the transaction opens, so a slow or hung valuation service never
        // holds a database connection or row locks; skipped entirely if this match can't move prices
        Map<Integer, Double> predictions = setup.canMovePrices() && !priceAllowanceUsed(initiatorSquadId)
                ? fetchPredictions(homeStarters, awayStarters)
                : null;

        return transactionTemplate.execute(status -> {
            // lock the initiating squad so two concurrent matches it starts can't both see an unused
            // allowance; this also serialises with its transfers and lineup changes, which take the same lock
            Squad initiator = squadRepository.findByIdForUpdate(initiatorSquadId)
                    .orElseThrow(() -> new IllegalArgumentException("Squad " + initiatorSquadId + " was not found"));
            ensureStartersUnchanged(setup.homeSquadId(), setup.homeLabel(), homeStarters);
            ensureStartersUnchanged(setup.awaySquadId(), setup.awayLabel(), awayStarters);

            boolean movePrices = predictions != null && !priceAllowanceUsed(initiatorSquadId);

            Match match = new Match();
            // the initiator is one of the two sides: use the instance just loaded in this transaction
            match.setHomeSquad(setup.homeSquadId().equals(initiatorSquadId) ? initiator : homeSquad);
            match.setAwaySquad(setup.awaySquadId().equals(initiatorSquadId) ? initiator : awaySquad);
            match.setInitiatedBy(initiator);
            match.setLeagueKey(setup.leagueKey());
            match.setHomeScore(score.homeGoals());
            match.setAwayScore(score.awayGoals());
            match.setPlayedAt(LocalDateTime.now());
            match.setPricesUpdated(movePrices);
            matchRepository.save(match);

            List<MatchEvent> events = generateMatchEvents(match, score.homeGoals(), score.awayGoals(),
                    homeStarters, awayStarters);
            savePerformances(match, true, homeStarters, events);
            savePerformances(match, false, awayStarters, events);

            if (movePrices) {
                updatePlayerValuations(match, predictions, events.stream()
                        .filter(e -> e.getEventType() == MatchEventType.GOAL).map(e -> e.getPlayer().getId()).toList());
            }
            return match;
        });
    }

    /**
     * Whether the squad has already started its quota of price-moving matches today. Without this,
     * a manager could replay matches all day and push every one of their starters to the daily cap.
     */
    private boolean priceAllowanceUsed(Long squadId) {
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        return matchRepository.countPriceMovingMatchesSince(squadId, startOfDay) >= MAX_PRICE_MOVING_MATCHES_PER_DAY;
    }

    /**
     * The starters were read before the transaction opened; refuse to play if they changed since
     * (e.g. a player was sold), rather than record a match for a lineup that no longer exists.
     */
    private void ensureStartersUnchanged(Long squadId, String whose, List<SquadPlayer> startersRead) {
        Set<Integer> expected = startersRead.stream().map(sp -> sp.getPlayer().getId()).collect(Collectors.toSet());
        Set<Integer> current = squadPlayerRepository.findBySquadId(squadId).stream()
                .filter(SquadPlayer::isStarting)
                .map(sp -> sp.getPlayer().getId())
                .collect(Collectors.toSet());
        if (!expected.equals(current)) {
            throw new IllegalStateException(whose + "'s lineup changed while the match was being set up; please try again");
        }
    }

    public Map<String, Object> benchmarkVsAi(Long userSquadId, Long aiSquadId, int runs) {
        Squad aiSquad = squadRepository.findById(aiSquadId).filter(Squad::isAi)
                .orElseThrow(() -> new IllegalArgumentException("Choose an AI manager to test against"));
        List<SquadPlayer> userStarters = loadValidStarters(userSquadId, YOUR_SQUAD);
        List<SquadPlayer> aiStarters = loadValidStarters(aiSquadId, THEIR_SQUAD);
        Tactic tactic = scoutOpponent(userStarters, aiSquad.getAiDifficulty());

        int aiWins = 0;
        int draws = 0;
        int userWins = 0;

        for (int i = 0; i < runs; i++) {
            SimulatedScore score = computeScore(aiStarters, userStarters, tactic);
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

    

    private SimulatedScore computeScore(List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters, Tactic homeTactic) {
        double homeAttack = calculateAttackRating(homeStarters) * homeTactic.attackModifier();
        double homeDefense = calculateDefenseRating(homeStarters) * homeTactic.defenseModifier();
        double awayAttack = calculateAttackRating(awayStarters);
        double awayDefense = calculateDefenseRating(awayStarters);

        double homeExpectedGoals = calculateExpectedGoals(homeAttack, awayDefense);
        double awayExpectedGoals = calculateExpectedGoals(awayAttack, homeDefense);

        return new SimulatedScore(samplePoissonGoals(homeExpectedGoals), samplePoissonGoals(awayExpectedGoals));
    }


    private static double captainWeight(SquadPlayer sp) {
        return sp.isCaptain() ? CAPTAIN_WEIGHT : 1.0;
    }

    public static double calculateAttackRating(List<SquadPlayer> startingXI) {
    return startingXI.stream()
            .filter(sp -> sp.getPlayer().getPositionId() == 3 || sp.getPlayer().getPositionId() == 4)
            .mapToDouble(sp -> (sp.getPlayer().getGoalsScored() + sp.getPlayer().getAssists()) * captainWeight(sp))
            .average()
            .orElse(0.0);
    }

    public static double calculateDefenseRating(List<SquadPlayer> startingXI) {
        List<SquadPlayer> defenders = startingXI.stream()
                .filter(sp -> sp.getPlayer().getPositionId() == 1 || sp.getPlayer().getPositionId() == 2)
                .toList();

        double avgCleanSheets = defenders.stream()
                .mapToDouble(sp -> sp.getPlayer().getCleanSheets() * captainWeight(sp))
                .average()
                .orElse(0.0);

        double avgGoalsConceded = defenders.stream()
                .mapToDouble(sp -> sp.getPlayer().getGoalsConceded())
                .average()
                .orElse(0.0);

        return avgCleanSheets - (avgGoalsConceded * GOALS_CONCEDED_WEIGHT);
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

    /** Saves and returns the match's goals and cards. */
    private List<MatchEvent> generateMatchEvents(Match match, int homeGoals, int awayGoals,
                                                 List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters) {
        List<MatchEvent> events = new ArrayList<>();
        generateGoalEvents(match, true, homeGoals, homeStarters, events);
        generateGoalEvents(match, false, awayGoals, awayStarters, events);
        generateCardEvents(match, true, homeStarters, events);
        generateCardEvents(match, false, awayStarters, events);
        matchEventRepository.saveAll(events);
        return events;
    }

    private void generateGoalEvents(Match match, boolean homeSide, int goalCount, List<SquadPlayer> starters, List<MatchEvent> events) {
        List<SquadPlayer> attackers = starters.stream().filter(MatchService::isAttacker).toList();

        if (attackers.isEmpty()) {
            return; // should never happen but just in case
        }

        for (int i = 0; i < goalCount; i++) {
            SquadPlayer scorer = pickWeighted(attackers, sp -> sp.isCaptain() ? CAPTAIN_SCORER_WEIGHT : 1.0);
            MatchEvent event = newEvent(match, homeSide, scorer, MatchEventType.GOAL);
            if (random.nextDouble() < ASSIST_CHANCE) {
                // anyone but the keeper and the scorer, though usually another attacker
                List<SquadPlayer> creators = starters.stream()
                        .filter(sp -> sp != scorer && sp.getPlayer().getPositionId() != LineupRules.GK).toList();
                event.setAssistPlayer(pickWeighted(creators, sp -> isAttacker(sp) ? 3.0 : 1.0).getPlayer());
            }
            events.add(event);
        }
    }

    private void generateCardEvents(Match match, boolean homeSide, List<SquadPlayer> starters, List<MatchEvent> events) {
        for (SquadPlayer sp : starters) {
            double roll = random.nextDouble();

            if (roll < 0.03) { // 3% chance of a yellow card per player
                events.add(newEvent(match, homeSide, sp, MatchEventType.YELLOW_CARD));
            } else if (roll < 0.031) { // additional ~0.1% chance of a red card
                events.add(newEvent(match, homeSide, sp, MatchEventType.RED_CARD));
            }
        }
    }

    private static MatchEvent newEvent(Match match, boolean homeSide, SquadPlayer sp, MatchEventType type) {
        MatchEvent event = new MatchEvent();
        event.setMatch(match);
        event.setHomeSide(homeSide);
        event.setPlayer(sp.getPlayer());
        event.setEventType(type);
        event.setMinute(random.nextInt(90) + 1);
        return event;
    }

    private static boolean isAttacker(SquadPlayer sp) {
        return sp.getPlayer().getPositionId() == LineupRules.MID || sp.getPlayer().getPositionId() == LineupRules.FWD;
    }

    private static SquadPlayer pickWeighted(List<SquadPlayer> players, ToDoubleFunction<SquadPlayer> weight) {
        double roll = random.nextDouble() * players.stream().mapToDouble(weight).sum();
        for (SquadPlayer sp : players) {
            roll -= weight.applyAsDouble(sp);
            if (roll < 0) {
                return sp;
            }
        }
        return players.get(players.size() - 1); // only reachable through rounding
    }

    private void savePerformances(Match match, boolean homeSide, List<SquadPlayer> starters, List<MatchEvent> events) {
        int scored = homeSide ? match.getHomeScore() : match.getAwayScore();
        int conceded = homeSide ? match.getAwayScore() : match.getHomeScore();
        // both squads can own the same player, so only this side's events are his
        List<MatchEvent> ours = events.stream().filter(e -> e.getHomeSide() == homeSide).toList();

        matchPerformanceRepository.saveAll(starters.stream().map(sp -> {
            Player player = sp.getPlayer();
            int goals = count(ours, e -> e.getEventType() == MatchEventType.GOAL && e.getPlayer() == player);
            int assists = count(ours, e -> e.getAssistPlayer() == player);
            boolean yellow = count(ours, e -> e.getEventType() == MatchEventType.YELLOW_CARD && e.getPlayer() == player) > 0;
            boolean red = count(ours, e -> e.getEventType() == MatchEventType.RED_CARD && e.getPlayer() == player) > 0;
            return new MatchPerformance(match, player, homeSide, sp.isCaptain(), PerformanceRatings.rate(
                    player.getPositionId(), goals, assists, scored, conceded, yellow, red,
                    random.nextDouble() * 1.2 - 0.6), goals, assists);
        }).toList());
    }

    private static int count(List<MatchEvent> events, Predicate<MatchEvent> matching) {
        return (int) events.stream().filter(matching).count();
    }

    /**
     * Returns predicted next-gameweek points for every starter in the match, or null if prices
     * should not move this match (no real gameweeks in the player stats yet, or the valuation service is down).
     * The match itself is still played either way.
     */
    private Map<Integer, Double> fetchPredictions(List<SquadPlayer> homeStarters, List<SquadPlayer> awayStarters) {
        // the gameweeks the stored totals cover, not today's count: dividing old totals by a newer count
        // would make every player look worse each week the data isn't refreshed
        int gameweeksPlayed = dataRefreshRepository.findById(DataRefresh.ID)
                .map(DataRefresh::getGameweeksPlayed)
                .orElse(0);
        if (gameweeksPlayed == 0) {
            log.info("Player stats cover no gameweeks yet (or ingest.py hasn't run); skipping price updates");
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
