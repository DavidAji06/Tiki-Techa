package com.tikitecha.backend.model;

import java.time.LocalDateTime;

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

/** A league friends join with a code. Each of its seasons is a League; between seasons it is a lobby. */
@Entity
@Table(name = "private_leagues")
public class PrivateLeague {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String name;

    /** null once everyone has left, so that nobody can join any more. */
    @Column(unique = true, length = 6)
    private String code;

    /** Who may change the settings, start a season and remove people. Lazy: only its id is needed. */
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_squad_id", nullable = false)
    private Squad owner;

    /** The most managers it can have, and how many it is filled up to with AI managers. */
    @Column(nullable = false)
    private int size;

    @Column(name = "fill_with_ai", nullable = false)
    private boolean fillWithAi;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Pace pace;

    /** How many times everyone plays everyone in a season. */
    @Column(nullable = false)
    private int meetings;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    protected PrivateLeague() {}

    public PrivateLeague(Squad owner, String code) {
        this.owner = owner;
        this.code = code;
        this.createdAt = LocalDateTime.now();
    }

    public void configure(String name, int size, boolean fillWithAi, Pace pace, int meetings) {
        this.name = name;
        this.size = size;
        this.fillWithAi = fillWithAi;
        this.pace = pace;
        this.meetings = meetings;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public Squad getOwner() { return owner; }
    public void setOwner(Squad owner) { this.owner = owner; }
    public int getSize() { return size; }
    public boolean isFillWithAi() { return fillWithAi; }
    public Pace getPace() { return pace; }
    public int getMeetings() { return meetings; }
}
