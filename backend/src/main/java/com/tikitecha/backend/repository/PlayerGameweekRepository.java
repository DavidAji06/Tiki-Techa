package com.tikitecha.backend.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.tikitecha.backend.dto.PlayerForm;
import com.tikitecha.backend.model.PlayerGameweek;

public interface PlayerGameweekRepository extends JpaRepository<PlayerGameweek, PlayerGameweek.Key> {
    List<PlayerGameweek> findByPlayerIdInOrderByPlayerIdAscGameweekAsc(Collection<Integer> playerIds);

    /** Every player's recent gameweeks added up. */
    @Query("select new com.tikitecha.backend.dto.PlayerForm(g.playerId, sum(g.points), "
            + "sum(case when g.minutes > 0 then 1 else 0 end), count(g)) from PlayerGameweek g group by g.playerId")
    List<PlayerForm> sumForm();
}
