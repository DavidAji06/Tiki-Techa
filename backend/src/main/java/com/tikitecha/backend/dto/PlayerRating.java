package com.tikitecha.backend.dto;

import java.math.BigDecimal;

/** One player's rating in one match. */
public record PlayerRating(Integer playerId, BigDecimal rating) {}
