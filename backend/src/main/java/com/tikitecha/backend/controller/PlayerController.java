package com.tikitecha.backend.controller;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.PlayerForm;
import com.tikitecha.backend.dto.PriceMovement;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.PlayerGameweek;
import com.tikitecha.backend.repository.PlayerGameweekRepository;
import com.tikitecha.backend.repository.PlayerRepository;
import com.tikitecha.backend.repository.PriceChangeRepository;
import com.tikitecha.backend.specification.PlayerSpecification;


@RestController
@RequestMapping("/api/players")
public class PlayerController {

    private static final int MAX_MOVEMENT_DAYS = 30;

    private final PlayerRepository playerRepository;
    private final PriceChangeRepository priceChangeRepository;
    private final PlayerGameweekRepository playerGameweekRepository;

    public PlayerController(PlayerRepository playerRepository, PriceChangeRepository priceChangeRepository,
                            PlayerGameweekRepository playerGameweekRepository) {
        this.playerRepository = playerRepository;
        this.priceChangeRepository = priceChangeRepository;
        this.playerGameweekRepository = playerGameweekRepository;
    }

    /** Net price change over the last few days, for players whose price moved. */
    @GetMapping("/price-movements")
    public List<PriceMovement> getPriceMovements(@RequestParam(defaultValue = "7") int days) {
        return priceChangeRepository.sumDeltasSince(LocalDateTime.now().minusDays(Math.clamp(days, 1, MAX_MOVEMENT_DAYS)));
    }

    /** The given players' last few real gameweeks, oldest first. */
    @GetMapping("/gameweeks")
    public List<PlayerGameweek> getGameweeks(@RequestParam List<Integer> ids) {
        return playerGameweekRepository.findByPlayerIdInOrderByPlayerIdAscGameweekAsc(ids);
    }

    /** Every player's last few real gameweeks added up, for spotting who is in form. */
    @GetMapping("/form")
    public List<PlayerForm> getForm() {
        return playerGameweekRepository.sumForm();
    }

    @GetMapping
    public List<Player> getPlayers(
            @RequestParam(required = false) Integer positionId,
            @RequestParam(required = false) Integer teamId,
            @RequestParam(required = false) BigDecimal maxCost
) {
    ArrayList<Specification<Player>> filters = new ArrayList<>();

    if (positionId != null) {
        filters.add(PlayerSpecification.hasPosition(positionId));
    }
    if (teamId != null) {
        filters.add(PlayerSpecification.hasTeam(teamId));
    }
    if (maxCost != null) {
        filters.add(PlayerSpecification.costLessThanOrEqual(maxCost));
    }

    if (filters.isEmpty()) {
        return playerRepository.findAll();
    }

    Specification<Player> spec = filters.get(0);
    for (int i = 1; i < filters.size(); i++) {
        spec = spec.and(filters.get(i));
    }

    return playerRepository.findAll(spec);
}
}