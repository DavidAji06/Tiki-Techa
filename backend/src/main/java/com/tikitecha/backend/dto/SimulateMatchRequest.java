package com.tikitecha.backend.dto;

/** A friendly. The other side is always the authenticated user's own squad, so only the opponent is sent; home defaults to true. */
public class SimulateMatchRequest {
    private Long opponentSquadId;
    private boolean home = true;

    public SimulateMatchRequest() {}

    public Long getOpponentSquadId() { return opponentSquadId; }
    public void setOpponentSquadId(Long opponentSquadId) { this.opponentSquadId = opponentSquadId; }
    public boolean isHome() { return home; }
    public void setHome(boolean home) { this.home = home; }
}
