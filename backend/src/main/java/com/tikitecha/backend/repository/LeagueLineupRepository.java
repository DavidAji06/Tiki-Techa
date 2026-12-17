package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.LeagueLineup;

public interface LeagueLineupRepository extends JpaRepository<LeagueLineup, Long> {

    @Query("select l from LeagueLineup l join fetch l.squad s join fetch s.user join fetch l.player p join fetch p.team "
            + "join fetch l.place where l.place.id = :placeId and l.gameweek = :gameweek order by p.positionId, p.id")
    List<LeagueLineup> find(@Param("placeId") Long placeId, @Param("gameweek") int gameweek);
}
