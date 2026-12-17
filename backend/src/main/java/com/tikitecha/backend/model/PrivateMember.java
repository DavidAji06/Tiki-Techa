package com.tikitecha.backend.model;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** Someone who belongs to a private league, whether or not they have a place in its current season. */
@Entity
@Table(name = "private_league_members", uniqueConstraints = @UniqueConstraint(columnNames = {"private_league_id", "squad_id"}))
public class PrivateMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "private_league_id", nullable = false)
    private PrivateLeague league;

    @ManyToOne(optional = false)
    @JoinColumn(name = "squad_id", nullable = false)
    private Squad squad;

    protected PrivateMember() {}

    public PrivateMember(PrivateLeague league, Squad squad) {
        this.league = league;
        this.squad = squad;
    }

    public Long getId() { return id; }
    public PrivateLeague getLeague() { return league; }
    public Squad getSquad() { return squad; }
}
