package com.tikitecha.backend.service;

/** Why a request was refused: an HTTP status, and a message in words for the manager who made it. Sent as plain text. */
public class Refusal extends RuntimeException {

    private final int status;

    public Refusal(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() { return status; }
}
