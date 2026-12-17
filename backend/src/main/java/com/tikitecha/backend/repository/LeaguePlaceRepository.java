package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.LeaguePlace;

public interface LeaguePlaceRepository extends JpaRepository<LeaguePlace, Long> {

    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season join fetch p.squad s join fetch s.user "
            + "where l.id = :leagueId order by p.slot")
    List<LeaguePlace> findByLeague(@Param("leagueId") Long leagueId);

    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where s.id = :seasonId order by p.id")
    List<LeaguePlace> findBySeason(@Param("seasonId") Long seasonId);

    /** A squad's places in seasons that are still going or about to start; normally one. */
    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where q.id = :squadId and s.finished = false order by s.number")
    List<LeaguePlace> findCurrent(@Param("squadId") Long squadId);
}
