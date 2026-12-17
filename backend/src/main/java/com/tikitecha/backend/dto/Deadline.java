package com.tikitecha.backend.dto;

import java.time.OffsetDateTime;

/** A round of league matches that isn't locked yet. kickoff is null if the real gameweek decides. */
public record Deadline(Long leagueId, Integer gameweek, OffsetDateTime kickoff) {}
