package com.tikitecha.backend.dto;

/** A player's recent real gameweeks added up. appearances counts the gameweeks he played in. */
public record PlayerForm(Integer playerId, Long points, Long appearances, Long gameweeks) {}
