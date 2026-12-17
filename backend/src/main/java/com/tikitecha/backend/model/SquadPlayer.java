package com.tikitecha.backend.model;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "squad_players")
public class SquadPlayer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "squad_id", nullable = false)
    private Squad squad;

    @ManyToOne
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Column(name = "purchase_price", nullable = false)
    private BigDecimal purchasePrice;

    @Column(name = "is_starting", nullable = false)
    private boolean isStarting;

    /** One starter at most. He counts a little extra in matches (see MatchService.CAPTAIN_WEIGHT). */
    @Column(name = "is_captain", nullable = false, columnDefinition = "boolean not null default false")
    private boolean isCaptain;

    public SquadPlayer() {}

    /** A starter from a lineup that was saved elsewhere. Only for the match engine: never stored. */
    public static SquadPlayer starter(Squad squad, Player player, boolean captain) {
        SquadPlayer entry = new SquadPlayer();
        entry.squad = squad;
        entry.player = player;
        entry.isStarting = true;
        entry.isCaptain = captain;
        return entry;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Squad getSquad() { return squad; }
    public void setSquad(Squad squad) { this.squad = squad; }
    public Player getPlayer() { return player; }
    public void setPlayer(Player player) { this.player = player; }
    public BigDecimal getPurchasePrice() { return purchasePrice; }
    public void setPurchasePrice(BigDecimal purchasePrice) { this.purchasePrice = purchasePrice; }
    public boolean isStarting() { return isStarting; }
    public void setStarting(boolean starting) { this.isStarting = starting; }
    public boolean isCaptain() { return isCaptain; }
    public void setCaptain(boolean captain) { this.isCaptain = captain; }
}