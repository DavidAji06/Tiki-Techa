package com.tikitecha.backend.model;

/** The two league matches every manager plays each gameweek. They share one deadline but are judged differently. */
public enum MatchType {
    /** Kicks off when the gameweek starts. Judged on season totals and on club form. */
    SEASON,
    /** Kicks off once the gameweek's last real match has finished. Judged only on what the XI did that gameweek. */
    GAMEWEEK
}
