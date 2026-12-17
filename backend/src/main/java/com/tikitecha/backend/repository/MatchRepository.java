package com.tikitecha.backend.repository;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.Match;

public interface MatchRepository extends JpaRepository<Match, Long> {

    /** Matches the given squad started since the given time that moved market prices. */
    @Query("select count(m) from Match m where m.initiatedBy.id = :squadId and m.pricesUpdated = true and m.playedAt >= :since")
    long countPriceMovingMatchesSince(@Param("squadId") Long squadId, @Param("since") LocalDateTime since);

    /** Every league match, oldest first. */
    @Query("select m from Match m where m.leagueKey is not null order by m.playedAt, m.id")
    List<Match> findLeagueMatches();

    boolean existsByLeagueKey(String leagueKey);

    /** Every match between two squads, league or friendly, oldest first. */
    @Query("select m from Match m where (m.homeSquad.id = :a and m.awaySquad.id = :b) "
            + "or (m.homeSquad.id = :b and m.awaySquad.id = :a) order by m.playedAt, m.id")
    List<Match> findBetween(@Param("a") Long a, @Param("b") Long b);

    /** The given squad's most recent matches, home or away, newest first. */
    @Query("select m from Match m where m.homeSquad.id = :squadId or m.awaySquad.id = :squadId order by m.playedAt desc, m.id desc limit 20")
    List<Match> findRecentBySquadId(@Param("squadId") Long squadId);
}
