package com.tikitecha.backend.model;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

/** A match in a colour or private league. The game plays it by itself when its time comes (see SeasonService). */
@Entity
@Table(name = "league_fixtures", indexes = @Index(name = "idx_league_fixtures_league", columnList = "league_id, gameweek"))
public class LeagueFixture {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "league_id", nullable = false)
    private League league;

    /** The real gameweek or, in a league that plays every evening, the matchday, counting from 1. */
    @Column(nullable = false)
    private int gameweek;

    /** The deadline and kick-off in a league that plays every evening; null if the real gameweek decides. */
    private OffsetDateTime kickoff;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MatchType type;

    @ManyToOne(optional = false)
    @JoinColumn(name = "home_place_id", nullable = false)
    private LeaguePlace home;

    @ManyToOne(optional = false)
    @JoinColumn(name = "away_place_id", nullable = false)
    private LeaguePlace away;

    @Enumerated(EnumType.STRING)
    @Column(name = "home_plan", nullable = false)
    private GamePlan homePlan = GamePlan.BALANCED;

    @Enumerated(EnumType.STRING)
    @Column(name = "away_plan", nullable = false)
    private GamePlan awayPlan = GamePlan.BALANCED;

    /** The deadline has passed: both XIs are copied to league_lineups and the plans can't change. */
    @Column(nullable = false)
    private boolean locked;

    /** null until it is played; unique, so a fixture can never have two results. */
    @OneToOne
    @JoinColumn(name = "match_id", unique = true)
    private Match match;

    protected LeagueFixture() {}

    public LeagueFixture(League league, int gameweek, MatchType type, LeaguePlace home, LeaguePlace away) {
        this.league = league;
        this.gameweek = gameweek;
        this.type = type;
        this.home = home;
        this.away = away;
    }

    public LeagueFixture(League league, int matchday, OffsetDateTime kickoff, LeaguePlace home, LeaguePlace away) {
        this(league, matchday, MatchType.SEASON, home, away);
        this.kickoff = kickoff;
    }

    public OffsetDateTime getKickoff() { return kickoff; }
    public Long getId() { return id; }
    public League getLeague() { return league; }
    public int getGameweek() { return gameweek; }
    public MatchType getType() { return type; }
    public LeaguePlace getHome() { return home; }
    public LeaguePlace getAway() { return away; }
    public GamePlan getHomePlan() { return homePlan; }
    public void setHomePlan(GamePlan homePlan) { this.homePlan = homePlan; }
    public GamePlan getAwayPlan() { return awayPlan; }
    public void setAwayPlan(GamePlan awayPlan) { this.awayPlan = awayPlan; }
    public boolean isLocked() { return locked; }
    public void lock() { this.locked = true; }
    public Match getMatch() { return match; }
    public void setMatch(Match match) { this.match = match; }
}
