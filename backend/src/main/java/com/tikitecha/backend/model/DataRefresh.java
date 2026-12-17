package com.tikitecha.backend.model;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * When data-pipeline/ingest.py last refreshed the players, and how many gameweeks their season totals
 * cover. One row, written in the same transaction as the totals, so the two always match.
 */
@Entity
@Table(name = "data_refresh")
public class DataRefresh {

    /** The id of the only row; ingest.py uses the same one. */
    public static final int ID = 1;

    @Id
    private Integer id;

    @Column(name = "refreshed_at", nullable = false)
    private OffsetDateTime refreshedAt;

    @Column(name = "gameweeks_played", nullable = false)
    private Integer gameweeksPlayed;

    protected DataRefresh() {}

    public DataRefresh(OffsetDateTime refreshedAt, int gameweeksPlayed) {
        this.id = ID;
        this.refreshedAt = refreshedAt;
        this.gameweeksPlayed = gameweeksPlayed;
    }

    public OffsetDateTime getRefreshedAt() { return refreshedAt; }
    public Integer getGameweeksPlayed() { return gameweeksPlayed; }
}
