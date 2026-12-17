package com.tikitecha.backend.dto;

import java.time.OffsetDateTime;

/** The next real gameweek and when its first match kicks off. */
public record NextGameweek(Integer gameweek, OffsetDateTime kickoff) {}
