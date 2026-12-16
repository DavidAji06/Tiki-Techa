package com.tikitecha.backend.repository;

import com.tikitecha.backend.model.Squad;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface SquadRepository extends JpaRepository<Squad, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Squad findByUserId(Long userId);

    Optional<Squad> findSquadByUserId(Long userId);

    Optional<Squad> findByUserUsername(String username);

    /** Locks the squad row (SELECT ... FOR UPDATE), serialising work that must happen once per squad. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Squad s where s.id = :id")
    Optional<Squad> findByIdForUpdate(@Param("id") Long id);
}
