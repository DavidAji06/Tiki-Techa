package com.tikitecha.backend.controller;

import java.util.function.Function;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.GamePlanRequest;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.service.LeagueService;

/** The authenticated user's colour league. Its matches play themselves, so there is nothing here to start one. */
@RestController
@RequestMapping("/api/league")
public class LeagueController {

    private final LeagueService leagueService;
    private final SquadRepository squadRepository;

    public LeagueController(LeagueService leagueService, SquadRepository squadRepository) {
        this.leagueService = leagueService;
        this.squadRepository = squadRepository;
    }

    /** The season, the standings and all of the user's fixtures. */
    @GetMapping
    public ResponseEntity<?> league(Authentication authentication) {
        return withSquad(authentication, squad -> leagueService.leagueOf(squad)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(404).body("There's no league season at the moment")));
    }

    /** Both sides of one of the user's fixtures. Anyone else's is a 404. */
    @GetMapping("/fixtures/{id}")
    public ResponseEntity<?> preview(@PathVariable Long id, Authentication authentication) {
        return withSquad(authentication, squad -> leagueService.preview(squad, id)
                .<ResponseEntity<?>>map(ResponseEntity::ok).orElseGet(LeagueController::noFixture));
    }

    @PutMapping("/fixtures/{id}/plan")
    public ResponseEntity<?> choosePlan(@PathVariable Long id, @RequestBody GamePlanRequest request, Authentication authentication) {
        if (request.plan() == null) {
            return ResponseEntity.status(400).body("Pick a game plan: attack, balanced or defend");
        }
        return withSquad(authentication, squad -> {
            try {
                return leagueService.choosePlan(squad, id, request.plan()) ? ResponseEntity.ok("Game plan saved") : noFixture();
            } catch (IllegalStateException e) {
                return ResponseEntity.status(409).body(e.getMessage());
            }
        });
    }

    private ResponseEntity<?> withSquad(Authentication authentication, Function<Squad, ResponseEntity<?>> answer) {
        return squadRepository.findByUserUsername(authentication.getName()).<ResponseEntity<?>>map(answer)
                .orElseGet(() -> ResponseEntity.status(404).body("No squad found for this user"));
    }

    private static ResponseEntity<?> noFixture() {
        return ResponseEntity.status(404).body("Fixture not found");
    }
}
