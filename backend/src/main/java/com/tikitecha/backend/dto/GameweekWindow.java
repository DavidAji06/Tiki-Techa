package com.tikitecha.backend.dto;

import java.time.OffsetDateTime;

/** When a real gameweek's first and last matches kick off, and how many of its matches aren't over yet. */
public record GameweekWindow(Integer gameweek, OffsetDateTime firstKickoff, OffsetDateTime lastKickoff, Long unfinished) {}
