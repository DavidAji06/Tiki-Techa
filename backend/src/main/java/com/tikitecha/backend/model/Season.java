package com.tikitecha.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** One season of the colour leagues: the same gameweeks for all three sides. Two fit in a real season. */
@Entity
@Table(name = "seasons")
public class Season {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** 1 for the first ever, then counting up. */
    @Column(nullable = false, unique = true)
    private int number;

    @Column(name = "first_gameweek", nullable = false)
    private int firstGameweek;

    @Column(name = "last_gameweek", nullable = false)
    private int lastGameweek;

    /** Every match has been played. */
    @Column(nullable = false)
    private boolean finished;

    protected Season() {}

    public Season(int number, int firstGameweek, int lastGameweek) {
        this.number = number;
        this.firstGameweek = firstGameweek;
        this.lastGameweek = lastGameweek;
    }

    public Long getId() { return id; }
    public int getNumber() { return number; }
    public int getFirstGameweek() { return firstGameweek; }
    public int getLastGameweek() { return lastGameweek; }
    public boolean isFinished() { return finished; }
    public void finish() { this.finished = true; }
}
