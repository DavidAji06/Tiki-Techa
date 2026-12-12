package com.tikitecha.backend.controller;

import java.util.List;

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
import com.tikitecha.backend.service.AiManagerService;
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

    private final AiManagerService aiManagerService;

    public MatchController(MatchService matchService, MatchEventRepository matchEventRepository,
                           UserRepository userRepository, SquadRepository squadRepository,
                           MatchRepository matchRepository, AiManagerService aiManagerService) {
        this.matchService = matchService;
        this.matchEventRepository = matchEventRepository;
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.matchRepository = matchRepository;
        this.aiManagerService = aiManagerService;
    }

    /** The authenticated user's squad always plays at home; they choose the opponent. */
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
            Match match = matchService.simulateMatch(mySquad.getId(), request.getOpponentSquadId());
            return ResponseEntity.ok(match);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }

    @PostMapping("/vs-ai")
    public ResponseEntity<?> simulateVsAi() {
        try {
            Squad mySquad = currentUserSquad();
            Long aiManagerSquadId = aiManagerService.requireSquadId();
            if (mySquad.getId().equals(aiManagerSquadId)) {
                throw new IllegalStateException("The AI manager can't play against itself");
            }
            Match match = matchService.simulateVsAi(mySquad.getId(), aiManagerSquadId);
            return ResponseEntity.ok(match);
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

    @GetMapping("/{id}/events")
    public List<MatchEvent> getMatchEvents(@PathVariable Long id) {
        return matchEventRepository.findByMatchIdOrderByMinuteAsc(id);
    }

    @GetMapping("/vs-ai/benchmark")
    public ResponseEntity<?> benchmarkVsAi(@RequestParam(defaultValue = "50") int runs) {
        try {
            if (runs < 1 || runs > MAX_BENCHMARK_RUNS) {
                throw new IllegalArgumentException("runs must be between 1 and " + MAX_BENCHMARK_RUNS);
            }
            Squad mySquad = currentUserSquad();
            return ResponseEntity.ok(matchService.benchmarkVsAi(mySquad.getId(), aiManagerService.requireSquadId(), runs));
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
