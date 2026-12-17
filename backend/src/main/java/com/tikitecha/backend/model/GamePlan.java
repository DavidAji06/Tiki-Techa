package com.tikitecha.backend.model;

/** Picked before the deadline and kept from the opponent until the match is played. */
public enum GamePlan {
    ATTACK(1.2, 0.8), BALANCED(1.0, 1.0), DEFEND(0.8, 1.2);

    private final double attack;
    private final double defense;

    GamePlan(double attack, double defense) {
        this.attack = attack;
        this.defense = defense;
    }

    public double getAttack() { return attack; }
    public double getDefense() { return defense; }
}
