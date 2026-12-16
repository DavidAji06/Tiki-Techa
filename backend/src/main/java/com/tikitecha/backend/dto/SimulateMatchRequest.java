package com.tikitecha.backend.dto;

/**
 * The other side is always the authenticated user's own squad, so only the opponent is sent.
 * league defaults to false (a friendly) and home to true.
 */
public class SimulateMatchRequest {
    private Long opponentSquadId;
    private boolean league = false;
    private boolean home = true;

    public SimulateMatchRequest() {}

    public Long getOpponentSquadId() { return opponentSquadId; }
    public void setOpponentSquadId(Long opponentSquadId) { this.opponentSquadId = opponentSquadId; }
    public boolean isLeague() { return league; }
    public void setLeague(boolean league) { this.league = league; }
    public boolean isHome() { return home; }
    public void setHome(boolean home) { this.home = home; }
}
