package com.tikitecha.backend.repository;

import java.time.LocalDateTime;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.Match;

public interface MatchRepository extends JpaRepository<Match, Long> {

    /** Matches the given squad started since the given time that moved market prices. */
    @Query("select count(m) from Match m where m.initiatedBy.id = :squadId and m.pricesUpdated = true and m.playedAt >= :since")
    long countPriceMovingMatchesSince(@Param("squadId") Long squadId, @Param("since") LocalDateTime since);
}
