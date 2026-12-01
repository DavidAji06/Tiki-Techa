package com.tikitecha.backend.dto;

/** The home side is always the authenticated user's own squad, so only the opponent is sent. */
public class SimulateMatchRequest {
    private Long opponentSquadId;

    public SimulateMatchRequest() {}

    public Long getOpponentSquadId() { return opponentSquadId; }
    public void setOpponentSquadId(Long opponentSquadId) { this.opponentSquadId = opponentSquadId; }
}
