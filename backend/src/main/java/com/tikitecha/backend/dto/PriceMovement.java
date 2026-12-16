package com.tikitecha.backend.dto;

import java.math.BigDecimal;

/** A player's net price change over some period. */
public record PriceMovement(Integer playerId, BigDecimal delta) {}
