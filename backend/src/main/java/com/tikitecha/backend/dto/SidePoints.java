package com.tikitecha.backend.dto;

import com.tikitecha.backend.model.Colours;

/** One Gameweek Match in a colour league: the real points each XI scored. */
public record SidePoints(Colours colours, int gameweek, Long homeSquadId, boolean homeAi, Integer homePoints,
                         Long awaySquadId, boolean awayAi, Integer awayPoints) {}
