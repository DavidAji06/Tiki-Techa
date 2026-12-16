package com.tikitecha.backend.model;

/**
 * The AI managers a user can choose to play, one per level. Squads are rebuilt from current player
 * stats (see AiSquadBuilder), so a level stays as hard as it was when real-life form changes.
 */
public enum AiDifficulty {
    EASY("ai_sunday_league", 0.45, 1.0),
    MEDIUM("ai_mid_table", 0.70, 1.08),
    HARD("ai_title_contender", 0.88, 1.15),
    EXPERT("ai_invincibles", 1.0, 1.20);

    private final String username;
    private final double strength;
    private final double tacticModifier;

    AiDifficulty(String username, double strength, double tacticModifier) {
        this.username = username;
        this.strength = strength;
        this.tacticModifier = tacticModifier;
    }

    public String getUsername() { return username; }

    /** Squad quality as a share of the best squad the £100m budget can buy. */
    public double getStrength() { return strength; }

    /** How much the AI gains from exploiting its opponent's weaker side; 1.0 means it doesn't adapt. */
    public double getTacticModifier() { return tacticModifier; }
}
