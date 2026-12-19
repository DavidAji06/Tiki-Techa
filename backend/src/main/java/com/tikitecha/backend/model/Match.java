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

    /** The squad whose manager started this friendly. */
    @ManyToOne
    @JoinColumn(name = "initiated_by_squad_id")
    @JsonIgnore
    private Squad initiatedBy;

    /** null for a friendly, and for matches in the league that came before the colour leagues. */
    @Enumerated(EnumType.STRING)
    @Column(name = "type")
    private MatchType type;

    /** The real gameweek a league match belongs to; null in a league that plays every evening. */
    private Integer gameweek;

    /** Which private league it was played in, or null. Only an id: its name is its members' business. */
    @Column(name = "private_league_id")
    private Long privateLeagueId;

    /** The season whose champions' play-off this match was in, or null. Anyone may watch these. */
    @Column(name = "play_off")
    private Integer playOff;

    /** In a Gameweek Match, the real points each XI scored that gameweek, added up. The sides are compared on these. */
    @Column(name = "home_points")
    private Integer homePoints;
    @Column(name = "away_points")
    private Integer awayPoints;

    public Integer getPlayOff() { return playOff; }
    public void setPlayOff(Integer playOff) { this.playOff = playOff; }
    public Integer getHomePoints() { return homePoints; }
    public Integer getAwayPoints() { return awayPoints; }
    public void setPoints(Integer home, Integer away) {
        this.homePoints = home;
        this.awayPoints = away;
    }

    // what the score came from, after the game plans; only league matches have these
    @Column(name = "home_attack")
    private Double homeAttack;
    @Column(name = "home_defense")
    private Double homeDefense;
    @Column(name = "away_attack")
    private Double awayAttack;
    @Column(name = "away_defense")
    private Double awayDefense;
    @Enumerated(EnumType.STRING)
    @Column(name = "home_plan")
    private GamePlan homePlan;
    @Enumerated(EnumType.STRING)
    @Column(name = "away_plan")
    private GamePlan awayPlan;

    public MatchType getType() { return type; }
    public void setType(MatchType type) { this.type = type; }
    public Long getPrivateLeagueId() { return privateLeagueId; }
    public void setPrivateLeagueId(Long privateLeagueId) { this.privateLeagueId = privateLeagueId; }
    public Integer getGameweek() { return gameweek; }
    public void setGameweek(Integer gameweek) { this.gameweek = gameweek; }
    public Double getHomeAttack() { return homeAttack; }
    public Double getHomeDefense() { return homeDefense; }
    public Double getAwayAttack() { return awayAttack; }
    public Double getAwayDefense() { return awayDefense; }
    public GamePlan getHomePlan() { return homePlan; }
    public GamePlan getAwayPlan() { return awayPlan; }

    public void setHomeBasis(double attack, double defense, GamePlan plan) {
        this.homeAttack = attack;
        this.homeDefense = defense;
        this.homePlan = plan;
    }

    public void setAwayBasis(double attack, double defense, GamePlan plan) {
        this.awayAttack = attack;
        this.awayDefense = defense;
        this.awayPlan = plan;
    }

    /** Whether this match moved market prices. Only colour league matches with a real manager in them do. */
    @Column(name = "prices_updated", nullable = false, columnDefinition = "boolean not null default false")
    private boolean pricesUpdated;

    /**
     * "homeId-awayId" for a match in the old league, where every user played every other; null otherwise.
     * Kept so that those matches stay in managers' histories as league matches.
     */
    @Column(name = "league_key", unique = true)
    @JsonIgnore
    private String leagueKey;

    public boolean isLeague() {
        return type != null || leagueKey != null;
    }

    /** null for league matches, which nobody starts, and for matches played before this was recorded. */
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
