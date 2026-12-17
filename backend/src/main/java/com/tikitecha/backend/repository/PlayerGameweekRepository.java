package com.tikitecha.backend.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.PlayerGameweek;

public interface PlayerGameweekRepository extends JpaRepository<PlayerGameweek, PlayerGameweek.Key> {
    List<PlayerGameweek> findByPlayerIdInOrderByPlayerIdAscGameweekAsc(Collection<Integer> playerIds);
}
