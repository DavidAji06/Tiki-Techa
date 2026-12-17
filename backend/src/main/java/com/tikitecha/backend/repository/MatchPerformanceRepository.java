package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.dto.PlayerRating;
import com.tikitecha.backend.model.MatchPerformance;

public interface MatchPerformanceRepository extends JpaRepository<MatchPerformance, Long> {
    /** Best first; the first one is the player of the match. */
    List<MatchPerformance> findByMatchIdOrderByRatingDescGoalsDescAssistsDescIdAsc(Long matchId);

    /** The ratings of everyone a squad started in its latest colour league matches, newest match first. */
    @Query("select new com.tikitecha.backend.dto.PlayerRating(p.player.id, p.rating) from MatchPerformance p join p.match m "
            + "where m.type is not null and ((p.homeSide = true and m.homeSquad.id = :squadId) "
            + "or (p.homeSide = false and m.awaySquad.id = :squadId)) order by m.playedAt desc, m.id desc limit 110")
    List<PlayerRating> findLeagueRatings(@Param("squadId") Long squadId);
}
