package com.tikitecha.backend.dto;

import java.util.List;

public class SetLineupRequest {
    private List<Integer> startingPlayerIds;
    private Integer captainId; // optional: without it the current captain stays, if he still starts

    public SetLineupRequest() {}

    public List<Integer> getStartingPlayerIds() { return startingPlayerIds; }
    public Integer getCaptainId() { return captainId; }
    public void setCaptainId(Integer captainId) { this.captainId = captainId; }
    public void setStartingPlayerIds(List<Integer> startingPlayerIds) { this.startingPlayerIds = startingPlayerIds; }
}