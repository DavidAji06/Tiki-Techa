package com.tikitecha.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.service.LeagueService;

@RestController
@RequestMapping("/api/league")
public class LeagueController {

    private final LeagueService leagueService;
    private final SquadRepository squadRepository;

    public LeagueController(LeagueService leagueService, SquadRepository squadRepository) {
        this.leagueService = leagueService;
        this.squadRepository = squadRepository;
    }

    /** Standings, best first. The authenticated user's squad is always included. */
    @GetMapping("/table")
    public ResponseEntity<?> table(Authentication authentication) {
        return squadRepository.findByUserUsername(authentication.getName())
                .<ResponseEntity<?>>map(squad -> ResponseEntity.ok(leagueService.table(squad.getId())))
                .orElseGet(LeagueController::noSquad);
    }

    /** The authenticated user's league matches, played or not: two per opponent. */
    @GetMapping("/fixtures")
    public ResponseEntity<?> fixtures(Authentication authentication) {
        return squadRepository.findByUserUsername(authentication.getName())
                .map(Squad::getId)
                .<ResponseEntity<?>>map(id -> ResponseEntity.ok(leagueService.fixtures(id)))
                .orElseGet(LeagueController::noSquad);
    }

    private static ResponseEntity<?> noSquad() {
        return ResponseEntity.status(404).body("No squad found for this user");
    }
}
