package com.tikitecha.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * One starter as he was when a gameweek's deadline passed. Both of the gameweek's matches use these, so
 * nobody can bring in a player who has already scored.
 */
@Entity
@Table(name = "league_lineups", uniqueConstraints = @UniqueConstraint(columnNames = {"place_id", "gameweek", "player_id"}))
public class LeagueLineup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "place_id", nullable = false)
    private LeaguePlace place;

    /** The same number as the fixture's: a matchday in a league that plays every evening. */
    @Column(nullable = false)
    private int gameweek;

    /** Whoever held the place at the deadline; the place may change hands before the Gameweek Match. */
    @ManyToOne(optional = false)
    @JoinColumn(name = "squad_id", nullable = false)
    private Squad squad;

    @ManyToOne(optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Column(nullable = false)
    private boolean captain;

    protected LeagueLineup() {}

    public LeagueLineup(LeaguePlace place, int gameweek, Squad squad, Player player, boolean captain) {
        this.place = place;
        this.gameweek = gameweek;
        this.squad = squad;
        this.player = player;
        this.captain = captain;
    }

    public LeaguePlace getPlace() { return place; }
    public int getGameweek() { return gameweek; }
    public Squad getSquad() { return squad; }
    public Player getPlayer() { return player; }
    public boolean isCaptain() { return captain; }
}
