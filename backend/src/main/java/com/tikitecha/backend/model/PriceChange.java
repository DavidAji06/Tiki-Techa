package com.tikitecha.backend.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * One applied movement of a player's market price, so every price can be explained from this log.
 * Changes caused by a simulated match reference that match; real-world FPL price changes applied by
 * data-pipeline/ingest.py have no match. Match-driven rows also drive the daily cap (see MatchService).
 */
@Entity
@Table(name = "price_changes", indexes = @Index(name = "idx_price_changes_player_time", columnList = "player_id, changed_at"))
public class PriceChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @ManyToOne
    @JoinColumn(name = "match_id")
    private Match match;

    @Column(nullable = false, precision = 5, scale = 1)
    private BigDecimal delta;

    @Column(name = "changed_at", nullable = false)
    private LocalDateTime changedAt;

    public PriceChange() {}

    public PriceChange(Player player, Match match, BigDecimal delta, LocalDateTime changedAt) {
        this.player = player;
        this.match = match;
        this.delta = delta;
        this.changedAt = changedAt;
    }

    public Long getId() { return id; }
    public Player getPlayer() { return player; }
    public Match getMatch() { return match; }
    public BigDecimal getDelta() { return delta; }
    public LocalDateTime getChangedAt() { return changedAt; }
}
