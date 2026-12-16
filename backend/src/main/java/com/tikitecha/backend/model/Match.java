package com.tikitecha.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "matches")
public class Match {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    

    @ManyToOne
    @JoinColumn(name = "home_squad_id", nullable = false)
    private Squad homeSquad;

    @ManyToOne
    @JoinColumn(name = "away_squad_id", nullable = false)
    private Squad awaySquad;

    @Column(name = "home_score", nullable = false)
    private Integer homeScore;

    @Column(name = "away_score", nullable = false)
    private Integer awayScore;

    @Column(name = "played_at", nullable = false)
    private LocalDateTime playedAt;

    /** The squad whose manager started this match; it is charged for the match's price movements. */
    @ManyToOne
    @JoinColumn(name = "initiated_by_squad_id")
    @JsonIgnore
    private Squad initiatedBy;

    /** Whether this match moved market prices (see MatchService.MAX_PRICE_MOVING_MATCHES_PER_DAY). */
    @Column(name = "prices_updated", nullable = false, columnDefinition = "boolean not null default false")
    private boolean pricesUpdated;

    /**
     * "homeId-awayId" for a league match, null for a friendly. The unique constraint is what guarantees
     * each pair plays only once at each ground, even if both managers press play at the same moment.
     */
    @Column(name = "league_key", unique = true)
    @JsonIgnore
    private String leagueKey;

    public static String leagueKey(Long homeSquadId, Long awaySquadId) {
        return homeSquadId + "-" + awaySquadId;
    }

    public String getLeagueKey() {
        return leagueKey;
    }

    public void setLeagueKey(String leagueKey) {
        this.leagueKey = leagueKey;
    }

    public boolean isLeague() {
        return leagueKey != null;
    }

    /** null for matches played before this was recorded. */
    public Long getInitiatedBySquadId() {
        return initiatedBy == null ? null : initiatedBy.getId();
    }

    public Squad getInitiatedBy() {
        return initiatedBy;
    }

    public void setInitiatedBy(Squad initiatedBy) {
        this.initiatedBy = initiatedBy;
    }

    public boolean isPricesUpdated() {
        return pricesUpdated;
    }

    public void setPricesUpdated(boolean pricesUpdated) {
        this.pricesUpdated = pricesUpdated;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Squad getHomeSquad() {
        return homeSquad;
    }

    public void setHomeSquad(Squad homeSquad) {
        this.homeSquad = homeSquad;
    }

    public Squad getAwaySquad() {
        return awaySquad;
    }

    public void setAwaySquad(Squad awaySquad) {
        this.awaySquad = awaySquad;
    }

    public Integer getHomeScore() {
        return homeScore;
    }

    public void setHomeScore(Integer homeScore) {
        this.homeScore = homeScore;
    }

    public Integer getAwayScore() {
        return awayScore;
    }

    public void setAwayScore(Integer awayScore) {
        this.awayScore = awayScore;
    }

    public LocalDateTime getPlayedAt() {
        return playedAt;
    }

    public void setPlayedAt(LocalDateTime playedAt) {
        this.playedAt = playedAt;
    }
}
