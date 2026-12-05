package com.tikitecha.backend.dto;

/** Body of both buy and sell requests. Bought players always join the bench; set the XI via PATCH /api/squads/lineup. */
public class BuyPlayerRequest {
    private Integer playerId;

    public BuyPlayerRequest() {}

    public Integer getPlayerId() { return playerId; }
    public void setPlayerId(Integer playerId) { this.playerId = playerId; }
}
