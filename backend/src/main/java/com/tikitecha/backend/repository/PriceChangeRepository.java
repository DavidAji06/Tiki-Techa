package com.tikitecha.backend.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.dto.PriceMovement;
import com.tikitecha.backend.model.PriceChange;

public interface PriceChangeRepository extends JpaRepository<PriceChange, Long> {

    List<PriceChange> findByMatchId(Long matchId);

    /** Net price change since the given time for every player whose price moved, whatever moved it. */
    @Query("select new com.tikitecha.backend.dto.PriceMovement(pc.player.id, sum(pc.delta)) from PriceChange pc "
            + "where pc.changedAt >= :since group by pc.player.id having sum(pc.delta) <> 0")
    List<PriceMovement> sumDeltasSince(@Param("since") LocalDateTime since);

    /**
     * Net match-driven price movement for a player since the given time (zero if none). Real-world FPL
     * changes (no match) are excluded, so they don't use up the in-game daily allowance.
     */
    @Query("select coalesce(sum(pc.delta), 0) from PriceChange pc where pc.player.id = :playerId and pc.match is not null and pc.changedAt >= :since")
    BigDecimal sumMatchDeltaSince(@Param("playerId") Integer playerId, @Param("since") LocalDateTime since);
}
