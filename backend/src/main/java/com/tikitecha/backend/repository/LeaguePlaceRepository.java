package com.tikitecha.backend.repository;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.LeaguePlace;

public interface LeaguePlaceRepository extends JpaRepository<LeaguePlace, Long> {

    @Query("select p from LeaguePlace p join fetch p.league l left join fetch l.season join fetch p.squad s join fetch s.user "
            + "where l.id = :leagueId order by p.slot")
    List<LeaguePlace> findByLeague(@Param("leagueId") Long leagueId);

    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where s.id = :seasonId and l.colours is not null order by p.id")
    List<LeaguePlace> findBySeason(@Param("seasonId") Long seasonId);

    /** The squads with a place in one of the season's colour leagues. */
    default Set<Long> squadIdsInSeason(Long seasonId) {
        return findBySeason(seasonId).stream().map(p -> p.getSquad().getId()).collect(Collectors.toSet());
    }

    /** The squads with a place in the league. */
    default Set<Long> squadIdsInLeague(Long leagueId) {
        return findByLeague(leagueId).stream().map(p -> p.getSquad().getId()).collect(Collectors.toSet());
    }

    /** Every place in a season that isn't over, colour and private leagues alike. */
    @Query("select p from LeaguePlace p join fetch p.league l left join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where (l.colours is not null and s.finished = false) or (l.colours is null and l.finished = false)")
    List<LeaguePlace> findPlaying();

    /** A squad's colour league places in seasons that are still going or about to start; normally one. */
    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where q.id = :squadId and s.finished = false and l.colours is not null order by s.number")
    List<LeaguePlace> findCurrent(@Param("squadId") Long squadId);

    /** Every colour league place a squad has had, newest season first. */
    @Query("select p from LeaguePlace p join fetch p.league l join fetch l.season s join fetch p.squad q join fetch q.user "
            + "where q.id = :squadId and l.colours is not null order by s.number desc")
    List<LeaguePlace> findHistory(@Param("squadId") Long squadId);
}
