package com.tikitecha.backend.model;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** How one starter did in one match. Matches played before this was recorded have none. */
@Entity
@Table(name = "match_performances", indexes = @Index(name = "idx_match_performances_match", columnList = "match_id"))
public class MatchPerformance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @ManyToOne(optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Column(name = "home_side", nullable = false)
    private boolean homeSide;

    @Column(nullable = false)
    private boolean captain;

    /** Out of 10. */
    @Column(nullable = false, precision = 3, scale = 1)
    private BigDecimal rating;

    @Column(nullable = false)
    private int goals;

    @Column(nullable = false)
    private int assists;

    /** Gameweek Matches only: the real points that counted. */
    @Column(name = "gameweek_points")
    private Integer gameweekPoints;

    /** Season Matches only: what his club form added to his numbers, from -0.1 to 0.1. */
    @Column(name = "club_form")
    private Double clubForm;

    public Integer getGameweekPoints() { return gameweekPoints; }
    public void setGameweekPoints(Integer gameweekPoints) { this.gameweekPoints = gameweekPoints; }
    public Double getClubForm() { return clubForm; }
    public void setClubForm(Double clubForm) { this.clubForm = clubForm; }

    protected MatchPerformance() {}

    public MatchPerformance(Match match, Player player, boolean homeSide, boolean captain, BigDecimal rating, int goals, int assists) {
        this.match = match;
        this.player = player;
        this.homeSide = homeSide;
        this.captain = captain;
        this.rating = rating;
        this.goals = goals;
        this.assists = assists;
    }

    public Player getPlayer() { return player; }
    public boolean isHomeSide() { return homeSide; }
    public boolean isCaptain() { return captain; }
    public BigDecimal getRating() { return rating; }
    public void setRating(BigDecimal rating) { this.rating = rating; }
    public int getGoals() { return goals; }
    public int getAssists() { return assists; }
}
