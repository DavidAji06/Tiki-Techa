package com.tikitecha.backend.controller;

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
import com.tikitecha.backend.service.LeagueService;
import com.tikitecha.backend.service.Refusal;

/** The authenticated user's colour league. Its matches play themselves, so there is nothing here to start one. */
@RestController
@RequestMapping("/api/league")
public class LeagueController {

    private final LeagueService leagueService;
    private final CurrentUser currentUser;

    public LeagueController(LeagueService leagueService, CurrentUser currentUser) {
        this.leagueService = leagueService;
        this.currentUser = currentUser;
    }

    /** The season, the standings and all of the user's fixtures. */
    @GetMapping
    public LeagueService.LeagueInfo league(Authentication authentication) {
        return leagueService.leagueOf(squad(authentication))
                .orElseThrow(() -> new Refusal(404, "There's no league season at the moment"));
    }

    /** Both sides of one of the user's fixtures. Anyone else's is a 404. */
    @GetMapping("/fixtures/{id}")
    public LeagueService.Preview preview(@PathVariable Long id, Authentication authentication) {
        return leagueService.preview(squad(authentication), id).orElseThrow(LeagueController::noFixture);
    }

    @PutMapping("/fixtures/{id}/plan")
    public ResponseEntity<String> choosePlan(@PathVariable Long id, @RequestBody GamePlanRequest request, Authentication authentication) {
        if (request.plan() == null) {
            throw new Refusal(400, "Pick a game plan: attack, balanced or defend");
        }
        Squad squad = squad(authentication);
        try {
            if (!leagueService.choosePlan(squad, id, request.plan())) {
                throw noFixture();
            }
        } catch (IllegalStateException e) {
            throw new Refusal(409, e.getMessage());
        }
        return ResponseEntity.ok("Game plan saved");
    }

    private Squad squad(Authentication authentication) {
        return currentUser.squad(authentication, 404, "No squad found for this user");
    }

    private static Refusal noFixture() {
        return new Refusal(404, "Fixture not found");
    }
}
