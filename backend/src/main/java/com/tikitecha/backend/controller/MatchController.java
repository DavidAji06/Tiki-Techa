package com.tikitecha.backend.controller;

import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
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
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;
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


    public MatchController(MatchService matchService, MatchEventRepository matchEventRepository,
                           UserRepository userRepository, SquadRepository squadRepository,
                           MatchRepository matchRepository) {
        this.matchService = matchService;
        this.matchEventRepository = matchEventRepository;
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.matchRepository = matchRepository;
    }

    /**
     * Plays the authenticated user's squad against another user's (league match or friendly) or an AI
     * manager's (always a friendly).
     */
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
            return ResponseEntity.ok(matchService.simulateMatch(mySquad.getId(), request.getOpponentSquadId(),
                    request.isLeague(), request.isHome()));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        } catch (DataIntegrityViolationException e) {
            // both managers started the same league match at once: the other one's result stands
            return ResponseEntity.status(409).body("This league match has already been played");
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
     * A match's event timeline, only for the two squads that played it. Any other match is a 404,
     * the same as a match that doesn't exist, so match ids can't be probed.
     */
    @GetMapping("/{id}/events")
    public ResponseEntity<?> getMatchEvents(@PathVariable Long id) {
        Long mySquadId;
        try {
            mySquadId = currentUserSquad().getId();
        } catch (IllegalStateException e) {
            return ResponseEntity.status(404).body("Match not found");
        }
        boolean played = matchRepository.findById(id)
                .map(m -> m.getHomeSquad().getId().equals(mySquadId) || m.getAwaySquad().getId().equals(mySquadId))
                .orElse(false);
        if (!played) {
            return ResponseEntity.status(404).body("Match not found");
        }
        List<MatchEvent> events = matchEventRepository.findByMatchIdOrderByMinuteAsc(id);
        return ResponseEntity.ok(events);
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

    private Squad currentUserSquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
        return squadRepository.findSquadByUserId(user.getId())
                .orElseThrow(() -> new IllegalStateException("Create a squad before playing matches"));
    }
}
