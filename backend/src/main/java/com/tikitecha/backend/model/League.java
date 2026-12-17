package com.tikitecha.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** Twenty places in one season of one side's league. A second division opens when the first has no AI manager left. */
@Entity
@Table(name = "leagues", uniqueConstraints = @UniqueConstraint(columnNames = {"season_id", "colours", "division"}))
public class League {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "season_id", nullable = false)
    private Season season;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Colours colours;

    @Column(nullable = false)
    private int division;

    protected League() {}

    public League(Season season, Colours colours, int division) {
        this.season = season;
        this.colours = colours;
        this.division = division;
    }

    public Long getId() { return id; }
    public Season getSeason() { return season; }
    public Colours getColours() { return colours; }
    public int getDivision() { return division; }
}
