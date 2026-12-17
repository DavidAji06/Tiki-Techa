package com.tikitecha.backend.model;

import jakarta.persistence.*;

@Entity
@Table(name = "match_events")
public class MatchEvent{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @ManyToOne
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false)
    private MatchEventType eventType;

    @Column(name = "minute", nullable = false)
    private Integer minute;

    /** Whether the player was on the home side (both squads can own him). null for older matches. */
    @Column(name = "home_side")
    private Boolean homeSide;

    /** Who set up a goal; null for solo goals, cards and older matches. */
    @ManyToOne
    @JoinColumn(name = "assist_player_id")
    private Player assistPlayer;

    public Player getAssistPlayer() {
        return assistPlayer;
    }

    public void setAssistPlayer(Player assistPlayer) {
        this.assistPlayer = assistPlayer;
    }

    public Boolean getHomeSide() {
        return homeSide;
    }

    public void setHomeSide(Boolean homeSide) {
        this.homeSide = homeSide;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Match getMatch() {
        return match;
    }

    public void setMatch(Match match) {
        this.match = match;
    }

    public Player getPlayer() {
        return player;
    }

    public void setPlayer(Player player) {
        this.player = player;
    }

    public MatchEventType getEventType() {
        return eventType;
    }

    public void setEventType(MatchEventType eventType) {
        this.eventType = eventType;
    }

    public Integer getMinute() {
        return minute;
    }

    public void setMinute(Integer minute) {
        this.minute = minute;
    }
}