package com.tikitecha.backend.model;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    @JsonIgnore
    private String passwordHash;

    @Column(nullable = false)
    final LocalDateTime createdAt = LocalDateTime.now();

    /** null until chosen: accounts from before colours existed pick theirs at their next login. */
    @Enumerated(EnumType.STRING)
    @Column(name = "colours")
    private Colours colours;

    /** Never matches a BCrypt hash, so nobody can log in to the account. */
    private static final String NO_LOGIN = "!";

    protected User() {}

    public User(String username, String passwordHash) {
        this.username = username;
        this.passwordHash = passwordHash;
    }

    /** An account for the game itself to use, such as an AI manager. */
    public static User withoutLogin(String username) {
        return new User(username, NO_LOGIN);
    }

    public void disableLogin() { this.passwordHash = NO_LOGIN; }
    public boolean canLogIn() { return !NO_LOGIN.equals(passwordHash); }

    public Colours getColours() { return colours; }
    public void setColours(Colours colours) { this.colours = colours; }

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPasswordHash() { return passwordHash; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}