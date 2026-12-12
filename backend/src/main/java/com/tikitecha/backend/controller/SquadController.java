package com.tikitecha.backend.controller;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.SetLineupRequest;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;
import com.tikitecha.backend.service.AiManagerService;
import com.tikitecha.backend.service.LineupRules;
import com.tikitecha.backend.service.TransferService;

@RestController
@RequestMapping("/api/squads")
public class SquadController {

    private final SquadRepository squadRepository;
    private final UserRepository userRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final TransferService transferService;

    private final AiManagerService aiManagerService;

    /** One row of the opponent list: enough to pick an opponent, nothing private. */
    public record SquadSummary(Long id, String username, boolean ai, int playerCount, boolean readyToPlay) {}

    public SquadController(SquadRepository squadRepository, UserRepository userRepository, SquadPlayerRepository squadPlayerRepository, TransferService transferService, AiManagerService aiManagerService) {
        this.squadRepository = squadRepository;
        this.userRepository = userRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.transferService = transferService;
        this.aiManagerService = aiManagerService;
    }

    @PostMapping
    public ResponseEntity<?> createSquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication.getName();

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        if (squadRepository.findSquadByUserId(user.getId()).isPresent()) {
            return ResponseEntity.status(409).body("Squad already exists for this user");
        }

        Squad squad = new Squad();
        squad.setUser(user);
        try {
            squadRepository.save(squad);
        } catch (DataIntegrityViolationException e) {
            // a concurrent request created this user's squad between the check above and the insert
            return ResponseEntity.status(409).body("Squad already exists for this user");
        }

        return ResponseEntity.status(201).body(squad);
    }

    /** Every squad, for choosing an opponent; readyToPlay means it has a legal starting XI. */
    @GetMapping
    public List<SquadSummary> listSquads() {
        Map<Long, List<SquadPlayer>> playersBySquad = squadPlayerRepository.findAll().stream()
                .collect(Collectors.groupingBy(sp -> sp.getSquad().getId()));
        Long aiManagerSquadId = aiManagerService.findSquadId().orElse(null);

        return squadRepository.findAll().stream()
                .map(squad -> {
                    List<SquadPlayer> players = playersBySquad.getOrDefault(squad.getId(), List.of());
                    List<SquadPlayer> starters = players.stream().filter(SquadPlayer::isStarting).toList();
                    return new SquadSummary(squad.getId(), squad.getUser().getUsername(),
                            squad.getId().equals(aiManagerSquadId), players.size(),
                            LineupRules.isValidStartingXI(starters));
                })
                .sorted((a, b) -> Long.compare(a.id(), b.id()))
                .toList();
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMySquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication.getName();

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        Squad squad = squadRepository.findSquadByUserId(user.getId())
                .orElse(null);

        if (squad == null) {
            return ResponseEntity.status(404).body("No squad found for this user");
        }

        List<SquadPlayer> players = squadPlayerRepository.findBySquadId(squad.getId());

        Map<String, Object> response = new HashMap<>();
        response.put("squad", squad);
        response.put("players", players);

        return ResponseEntity.ok(response);
    }
    
    @PatchMapping("/lineup")
    public ResponseEntity<?> setLineup(@RequestBody SetLineupRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication.getName();

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        try {
            transferService.setLineup(user.getId(), request.getStartingPlayerIds());
            return ResponseEntity.ok("Lineup updated successfully");
        } catch (IllegalStateException | IllegalArgumentException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }
}
