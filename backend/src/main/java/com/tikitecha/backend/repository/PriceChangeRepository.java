package com.tikitecha.backend.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.PriceChange;

public interface PriceChangeRepository extends JpaRepository<PriceChange, Long> {

    /** Net price movement applied to a player since the given time (zero if none). */
    @Query("select coalesce(sum(pc.delta), 0) from PriceChange pc where pc.player.id = :playerId and pc.changedAt >= :since")
    BigDecimal sumDeltaSince(@Param("playerId") Integer playerId, @Param("since") LocalDateTime since);
}
