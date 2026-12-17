package com.tikitecha.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * One season of one table. In a colour league that is twenty places on one side, and a second division opens
 * when the first has no AI manager left; season and colours are set. In a private league privateLeague and
 * number are set instead.
 */
@Entity
@Table(name = "leagues", uniqueConstraints = @UniqueConstraint(columnNames = {"season_id", "colours", "division"}))
public class League {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "season_id")
    private Season season;

    @Enumerated(EnumType.STRING)
    private Colours colours;

    @Column(nullable = false)
    private int division;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "private_league_id")
    private PrivateLeague privateLeague;

    /** Which of the private league's seasons this is, counting from 1. */
    private Integer number;

    /** Whether a private league's season is over. Colour leagues end with their Season instead. */
    @Column(nullable = false, columnDefinition = "boolean not null default false")
    private boolean finished;

    /** Who won a private league's season. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "champion_squad_id")
    private Squad champion;

    protected League() {}

    public League(Season season, Colours colours, int division) {
        this.season = season;
        this.colours = colours;
        this.division = division;
    }

    public League(PrivateLeague privateLeague, int number) {
        this.privateLeague = privateLeague;
        this.number = number;
        this.division = 1;
    }

    /** champion is null if the season was given up. */
    public void finish(Squad champion) {
        this.finished = true;
        this.champion = champion;
    }

    public PrivateLeague getPrivateLeague() { return privateLeague; }
    public Integer getNumber() { return number; }
    public boolean isFinished() { return finished; }
    public Squad getChampion() { return champion; }
    public Long getId() { return id; }
    public Season getSeason() { return season; }
    public Colours getColours() { return colours; }
    public int getDivision() { return division; }
}
