package com.tikitecha.backend.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.service.RivalryService;

/** The latest seasons of the colour leagues, as everyone sees them, and every title won. */
@RestController
@RequestMapping("/api/seasons")
public class SeasonController {

    private final RivalryService rivalryService;
    private final SquadRepository squadRepository;

    public SeasonController(RivalryService rivalryService, SquadRepository squadRepository) {
        this.rivalryService = rivalryService;
        this.squadRepository = squadRepository;
    }

    @GetMapping
    public RivalryService.Seasons seasons(Authentication authentication) {
        return rivalryService.seasons(squadRepository.findByUserUsername(authentication.getName()).orElse(null));
    }
}
