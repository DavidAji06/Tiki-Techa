package com.tikitecha.backend.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.dto.PlayerForm;
import com.tikitecha.backend.model.PlayerGameweek;

public interface PlayerGameweekRepository extends JpaRepository<PlayerGameweek, PlayerGameweek.Key> {
    // ingest.py can keep older gameweeks for league matches still to be played, so "recent" is always the last five

    /** The given players' last five gameweeks, oldest first. */
    @Query("select g from PlayerGameweek g where g.playerId in :playerIds "
            + "and g.gameweek > (select max(x.gameweek) from PlayerGameweek x) - 5 order by g.playerId, g.gameweek")
    List<PlayerGameweek> findRecent(@Param("playerIds") Collection<Integer> playerIds);

    List<PlayerGameweek> findByGameweekAndPlayerIdIn(Integer gameweek, Collection<Integer> playerIds);

    boolean existsByGameweek(Integer gameweek);

    /** Every player's recent gameweeks added up. */
    @Query("select new com.tikitecha.backend.dto.PlayerForm(g.playerId, sum(g.points), "
            + "sum(case when g.minutes > 0 then 1 else 0 end), count(g)) from PlayerGameweek g "
            + "where g.gameweek > (select max(x.gameweek) from PlayerGameweek x) - 5 group by g.playerId")
    List<PlayerForm> sumForm();
}
