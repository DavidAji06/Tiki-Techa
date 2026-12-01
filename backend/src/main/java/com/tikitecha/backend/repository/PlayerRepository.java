package com.tikitecha.backend.repository;

import com.tikitecha.backend.model.Player;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PlayerRepository extends JpaRepository<Player, Integer>, JpaSpecificationExecutor<Player> {
    List<Player> findByPositionId(Integer positionId);

    /**
     * Locks the given players (SELECT ... FOR UPDATE) for a price update. Rows are locked in id
     * order so two concurrent matches sharing players can't deadlock each other.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Player p where p.id in :ids order by p.id")
    List<Player> findAllByIdForUpdate(@Param("ids") Collection<Integer> ids);
}
