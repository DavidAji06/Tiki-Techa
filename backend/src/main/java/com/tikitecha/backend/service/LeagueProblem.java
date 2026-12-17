package com.tikitecha.backend.service;

/** Why something can't be done in a private league, in words for the manager who tried it. */
public class LeagueProblem extends RuntimeException {

    private final int status;

    public LeagueProblem(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() { return status; }
}
