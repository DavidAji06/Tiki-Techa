package com.tikitecha.backend.controller;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.SimulateMatchRequest;
import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.MatchEvent;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.PriceChange;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchPerformanceRepository;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.PriceChangeRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;
import com.tikitecha.backend.service.LeagueTable;
import com.tikitecha.backend.service.MatchService;

@RestController
@RequestMapping("/api/matches")
public class MatchController {
    private static final int MAX_BENCHMARK_RUNS = 500;

    private final MatchService matchService;
    private final MatchEventRepository matchEventRepository;
    private final MatchRepository matchRepository;
    private final UserRepository userRepository;
    private final SquadRepository squadRepository;
    private final MatchPerformanceRepository matchPerformanceRepository;
    private final PriceChangeRepository priceChangeRepository;


    public MatchController(MatchService matchService, MatchEventRepository matchEventRepository,
                           UserRepository userRepository, SquadRepository squadRepository,
                           MatchRepository matchRepository, MatchPerformanceRepository matchPerformanceRepository,
                           PriceChangeRepository priceChangeRepository) {
        this.matchService = matchService;
        this.matchEventRepository = matchEventRepository;
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.matchRepository = matchRepository;
        this.matchPerformanceRepository = matchPerformanceRepository;
        this.priceChangeRepository = priceChangeRepository;
    }

    /** Plays a friendly between the authenticated user's squad and any other. League matches play themselves. */
    @PostMapping
    public ResponseEntity<?> simulateMatch(@RequestBody SimulateMatchRequest request) {
        try {
            Squad mySquad = currentUserSquad();
            if (request.getOpponentSquadId() == null) {
                throw new IllegalArgumentException("opponentSquadId is required");
            }
            if (request.getOpponentSquadId().equals(mySquad.getId())) {
                throw new IllegalArgumentException("A squad can't play against itself");
            }
            return ResponseEntity.ok(matchService.simulateMatch(mySquad.getId(), request.getOpponentSquadId(), request.isHome()));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }

    /** The authenticated user's 20 most recent matches, newest first. */
    @GetMapping("/me")
    public ResponseEntity<?> getMyMatches() {
        try {
            return ResponseEntity.ok(matchRepository.findRecentBySquadId(currentUserSquad().getId()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }

    /**
     * A match's event timeline, only for the two squads that played it, or for anyone in a play-off. Any other
     * match is a 404, the same as a match that doesn't exist, so match ids can't be probed.
     */
    @GetMapping("/{id}/events")
    public ResponseEntity<?> getMatchEvents(@PathVariable Long id) {
        if (!playedByCurrentUser(id)) {
            return ResponseEntity.status(404).body("Match not found");
        }
        List<MatchEvent> events = matchEventRepository.findByMatchIdOrderByMinuteAsc(id);
        return ResponseEntity.ok(events);
    }

    /**
     * One starter's match. priceChange is what the match did to his price, 0 if nothing. gameweekPoints is set for
     * Gameweek Matches and clubForm for Season Matches.
     */
    public record Performance(Player player, boolean homeSide, boolean captain, BigDecimal rating, int goals, int assists,
                              BigDecimal priceChange, Integer gameweekPoints, Double clubForm) {}

    /** Every starter's rating, best first. Same access as the timeline; empty for matches from before ratings. */
    @GetMapping("/{id}/performances")
    public ResponseEntity<?> getPerformances(@PathVariable Long id) {
        if (!playedByCurrentUser(id)) {
            return ResponseEntity.status(404).body("Match not found");
        }
        Map<Integer, BigDecimal> priceChanges = priceChangeRepository.findByMatchId(id).stream()
                .collect(Collectors.toMap(pc -> pc.getPlayer().getId(), PriceChange::getDelta, BigDecimal::add));
        return ResponseEntity.ok(matchPerformanceRepository.findByMatchIdOrderByRatingDescGoalsDescAssistsDescIdAsc(id).stream()
                .map(p -> new Performance(p.getPlayer(), p.isHomeSide(), p.isCaptain(), p.getRating(), p.getGoals(), p.getAssists(),
                        priceChanges.getOrDefault(p.getPlayer().getId(), BigDecimal.ZERO), p.getGameweekPoints(), p.getClubForm()))
                .toList());
    }

    /** form is the last five results from the user's side, most recent last, e.g. "WWDL". */
    public record HeadToHead(int won, int drawn, int lost, int goalsFor, int goalsAgainst, String form) {}

    /** The authenticated user's record against one squad, league matches and friendlies together. */
    @GetMapping("/head-to-head/{squadId}")
    public ResponseEntity<?> getHeadToHead(@PathVariable Long squadId) {
        Squad mySquad;
        try {
            mySquad = currentUserSquad();
        } catch (IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
        // the league table's own tally, so a win means the same thing in both places
        LeagueTable.Row row = LeagueTable.build(List.of(new LeagueTable.Entry(mySquad.getId(), mySquad.getId(), "", false)),
                matchRepository.findBetween(mySquad.getId(), squadId).stream().map(m -> new LeagueTable.Result(m.getHomeSquad().getId(),
                        m.getAwaySquad().getId(), m.getHomeScore(), m.getAwayScore(), m.getPlayedAt())).toList(),
                LocalDateTime.now()).get(0);
        return ResponseEntity.ok(new HeadToHead(row.won(), row.drawn(), row.lost(), row.goalsFor(), row.goalsAgainst(), row.form()));
    }

    @GetMapping("/vs-ai/benchmark")
    public ResponseEntity<?> benchmarkVsAi(@RequestParam Long aiSquadId, @RequestParam(defaultValue = "50") int runs) {
        try {
            if (runs < 1 || runs > MAX_BENCHMARK_RUNS) {
                throw new IllegalArgumentException("runs must be between 1 and " + MAX_BENCHMARK_RUNS);
            }
            Squad mySquad = currentUserSquad();
            return ResponseEntity.ok(matchService.benchmarkVsAi(mySquad.getId(), aiSquadId, runs));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }

    private boolean playedByCurrentUser(Long matchId) {
        Long mySquadId;
        try {
            mySquadId = currentUserSquad().getId();
        } catch (IllegalStateException e) {
            return false;
        }
        return matchRepository.findById(matchId)
                .map(m -> m.getPlayOff() != null || m.getHomeSquad().getId().equals(mySquadId) || m.getAwaySquad().getId().equals(mySquadId))
                .orElse(false);
    }

    private Squad currentUserSquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
        return squadRepository.findSquadByUserId(user.getId())
                .orElseThrow(() -> new IllegalStateException("Create a squad before playing matches"));
    }
}
