package com.tikitecha.backend.dto;

import com.tikitecha.backend.model.Colours;

public class RegisterRequest {
    private String username;
    private String password;
    private Colours colours;

    public RegisterRequest() {} // no args constructior for JSON deserialization

    public Colours getColours() {
        return colours;
    }

    public void setColours(Colours colours) {
        this.colours = colours;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}

