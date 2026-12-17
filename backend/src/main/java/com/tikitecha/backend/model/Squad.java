package com.tikitecha.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "squads")
public class Squad {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private BigDecimal budgetRemaining = new BigDecimal("100.00");

    // one squad per user, enforced by the database: concurrent create requests can't both succeed
    @OneToOne
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    /** Set only for the AI managers' squads; null for a user's. */
    @Enumerated(EnumType.STRING)
    @Column(name = "ai_difficulty")
    private AiDifficulty aiDifficulty;

    /** Set only for the AI managers who fill the colour leagues: their quality as a share of the best squad £100m buys. */
    @Column(name = "league_strength")
    private Double leagueStrength;

    @Column(nullable = false)
    final LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public BigDecimal getBudgetRemaining() {
        return budgetRemaining;
    }

    public void setBudgetRemaining(BigDecimal budgetRemaining) {
        this.budgetRemaining = budgetRemaining;
    }

    public AiDifficulty getAiDifficulty() {
        return aiDifficulty;
    }

    public void setAiDifficulty(AiDifficulty aiDifficulty) {
        this.aiDifficulty = aiDifficulty;
    }

    @JsonIgnore
    public Double getLeagueStrength() {
        return leagueStrength;
    }

    public void setLeagueStrength(Double leagueStrength) {
        this.leagueStrength = leagueStrength;
    }

    public boolean isAi() {
        return aiDifficulty != null;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}