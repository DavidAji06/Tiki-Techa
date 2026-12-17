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
 * One of the places in a league. Points and fixtures belong to the place, not to whoever holds it,
 * so a new manager who takes over from an AI manager carries on from where that one stood.
 */
@Entity
@Table(name = "league_places", uniqueConstraints = @UniqueConstraint(columnNames = {"league_id", "slot"}))
public class LeaguePlace {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "league_id", nullable = false)
    private League league;

    /** Counting from 0; decides the fixtures (see FixtureList). */
    @Column(nullable = false)
    private int slot;

    @ManyToOne(optional = false)
    @JoinColumn(name = "squad_id", nullable = false)
    private Squad squad;

    protected LeaguePlace() {}

    public LeaguePlace(League league, int slot, Squad squad) {
        this.league = league;
        this.slot = slot;
        this.squad = squad;
    }

    public Long getId() { return id; }
    public League getLeague() { return league; }
    public int getSlot() { return slot; }
    public Squad getSquad() { return squad; }
    public void setSquad(Squad squad) { this.squad = squad; }
}
