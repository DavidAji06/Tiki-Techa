package com.tikitecha.backend.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.PrivateLeague;

public interface PrivateLeagueRepository extends JpaRepository<PrivateLeague, Long> {
    Optional<PrivateLeague> findByCode(String code);
}
