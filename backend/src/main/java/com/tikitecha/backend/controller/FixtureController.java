package com.tikitecha.backend.controller;

import java.time.OffsetDateTime;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.repository.FixtureRepository;

@RestController
@RequestMapping("/api/fixtures")
public class FixtureController {

    private final FixtureRepository fixtureRepository;

    public FixtureController(FixtureRepository fixtureRepository) {
        this.fixtureRepository = fixtureRepository;
    }

    /** The next real Premier League gameweek, for the countdown. */
    @GetMapping("/next-gameweek")
    public ResponseEntity<?> nextGameweek() {
        return fixtureRepository.findNextGameweek(OffsetDateTime.now())
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(404).body("No more gameweeks this season"));
    }
}
