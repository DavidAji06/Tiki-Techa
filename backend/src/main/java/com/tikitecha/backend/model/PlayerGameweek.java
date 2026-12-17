package com.tikitecha.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/** A player's real stats in one recent gameweek. data-pipeline/ingest.py keeps the last five. */
@Entity
@Table(name = "player_gameweeks")
@IdClass(PlayerGameweek.Key.class)
public class PlayerGameweek {

    public record Key(Integer playerId, Integer gameweek) {}

    @Id
    @Column(name = "player_id")
    private Integer playerId;

    @Id
    private Integer gameweek;

    @Column(nullable = false)
    private Integer points;

    @Column(nullable = false)
    private Integer minutes;

    @Column(nullable = false)
    private Integer goals;

    @Column(nullable = false)
    private Integer assists;

    protected PlayerGameweek() {}

    public Integer getPlayerId() { return playerId; }
    public Integer getGameweek() { return gameweek; }
    public Integer getPoints() { return points; }
    public Integer getMinutes() { return minutes; }
    public Integer getGoals() { return goals; }
    public Integer getAssists() { return assists; }
}
