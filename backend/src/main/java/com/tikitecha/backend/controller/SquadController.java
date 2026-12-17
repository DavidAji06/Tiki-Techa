package com.tikitecha.backend.controller;

import java.util.Comparator;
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
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.SetLineupRequest;
import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;
import com.tikitecha.backend.service.AiManagerService;
import com.tikitecha.backend.service.LineupRules;
import com.tikitecha.backend.service.MatchService;
import com.tikitecha.backend.service.SeasonService;
import com.tikitecha.backend.service.TransferService;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/squads")
public class SquadController {

    private final SquadRepository squadRepository;
    private final UserRepository userRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final TransferService transferService;

    private final AiManagerService aiManagerService;
    private final SeasonService seasonService;

    /** One row of the opponent list. inLeagues marks the AI managers who fill the leagues rather than offer friendlies. The ratings are those of the saved XI, 0 if it isn't ready to play. */
    public record SquadSummary(Long id, String username, Colours colours, boolean ai, boolean inLeagues, AiDifficulty difficulty, int playerCount,
                               boolean readyToPlay, double attackRating, double defenseRating) {}

    /** Another manager's squad as anyone may see it: no budget and no purchase prices. */
    public record SquadDetail(SquadSummary summary, List<SquadMember> players) {}
    public record SquadMember(Player player, boolean starting, boolean captain) {}

    public SquadController(SquadRepository squadRepository, UserRepository userRepository, SquadPlayerRepository squadPlayerRepository, TransferService transferService, AiManagerService aiManagerService, SeasonService seasonService) {
        this.squadRepository = squadRepository;
        this.userRepository = userRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.transferService = transferService;
        this.aiManagerService = aiManagerService;
        this.seasonService = seasonService;
    }

    @PostMapping
    public ResponseEntity<?> createSquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication.getName();

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));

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
        aiManagerService.ensureSquads();
        Map<Long, List<SquadPlayer>> playersBySquad = squadPlayerRepository.findAll().stream()
                .collect(Collectors.groupingBy(sp -> sp.getSquad().getId()));

        return squadRepository.findAll().stream()
                .map(squad -> summarise(squad, playersBySquad.getOrDefault(squad.getId(), List.of())))
                .sorted(Comparator.comparing(SquadSummary::id))
                .toList();
    }

    /** Any manager's squad, so users can look at an opponent before playing. */
    @GetMapping("/{id}")
    public ResponseEntity<?> getSquad(@PathVariable Long id) {
        return squadRepository.findById(id)
                .<ResponseEntity<?>>map(squad -> {
                    List<SquadPlayer> players = squadPlayerRepository.findBySquadId(id);
                    return ResponseEntity.ok(new SquadDetail(summarise(squad, players),
                            players.stream().map(sp -> new SquadMember(sp.getPlayer(), sp.isStarting(), sp.isCaptain())).toList()));
                })
                .orElseGet(() -> ResponseEntity.status(404).body("Squad not found"));
    }

    private static SquadSummary summarise(Squad squad, List<SquadPlayer> players) {
        List<SquadPlayer> starters = players.stream().filter(SquadPlayer::isStarting).toList();
        boolean ready = LineupRules.isValidStartingXI(starters);
        return new SquadSummary(squad.getId(), squad.getUser().getUsername(), squad.getUser().getColours(), squad.isAi(), squad.getLeagueStrength() != null, squad.getAiDifficulty(),
                players.size(), ready,
                ready ? MatchService.calculateAttackRating(starters) : 0,
                ready ? MatchService.calculateDefenseRating(starters) : 0);
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMySquad() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication.getName();

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));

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
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));

        try {
            transferService.setLineup(user.getId(), request.getStartingPlayerIds(), request.getCaptainId());
            seasonService.placeNewManagers(); // a first full XI earns a place in the league
            return ResponseEntity.ok("Lineup updated successfully");
        } catch (IllegalStateException | IllegalArgumentException e) {
            return ResponseEntity.status(400).body(e.getMessage());
        }
    }
}
