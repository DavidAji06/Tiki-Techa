package com.tikitecha.backend.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.service.LeagueProblem;
import com.tikitecha.backend.service.PrivateLeagueService;
import com.tikitecha.backend.service.PrivateLeagueService.Settings;
import com.tikitecha.backend.service.PrivateLeagueService.View;

/** The authenticated user's private leagues. Their fixtures and game plans work through /api/league/fixtures. */
@RestController
@RequestMapping("/api/private-leagues")
public class PrivateLeagueController {

    private final PrivateLeagueService privateLeagueService;
    private final SquadRepository squadRepository;

    public record JoinRequest(String code) {}

    public PrivateLeagueController(PrivateLeagueService privateLeagueService, SquadRepository squadRepository) {
        this.privateLeagueService = privateLeagueService;
        this.squadRepository = squadRepository;
    }

    @GetMapping
    public List<View> list(Authentication authentication) {
        return squadRepository.findByUserUsername(authentication.getName()).map(privateLeagueService::leaguesOf).orElse(List.of());
    }

    @PostMapping
    public View create(@RequestBody Settings settings, Authentication authentication) {
        return privateLeagueService.create(squad(authentication), settings);
    }

    @PostMapping("/join")
    public View join(@RequestBody JoinRequest request, Authentication authentication) {
        return privateLeagueService.join(squad(authentication), request.code());
    }

    @PutMapping("/{id}")
    public View update(@PathVariable Long id, @RequestBody Settings settings, Authentication authentication) {
        return privateLeagueService.update(squad(authentication), id, settings);
    }

    @PostMapping("/{id}/start")
    public View start(@PathVariable Long id, Authentication authentication) {
        return privateLeagueService.start(squad(authentication), id);
    }

    /** Leaves the league, or removes someone else from a league you run. */
    @DeleteMapping("/{id}/members/{squadId}")
    public ResponseEntity<Void> remove(@PathVariable Long id, @PathVariable Long squadId, Authentication authentication) {
        privateLeagueService.remove(squad(authentication), id, squadId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(LeagueProblem.class)
    ResponseEntity<String> refused(LeagueProblem problem) {
        return ResponseEntity.status(problem.getStatus()).body(problem.getMessage());
    }

    private Squad squad(Authentication authentication) {
        return squadRepository.findByUserUsername(authentication.getName())
                .orElseThrow(() -> new LeagueProblem(409, "Create your squad first"));
    }
}
