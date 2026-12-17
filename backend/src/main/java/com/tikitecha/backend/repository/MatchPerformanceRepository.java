package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.MatchPerformance;

public interface MatchPerformanceRepository extends JpaRepository<MatchPerformance, Long> {
    /** Best first; the first one is the player of the match. */
    List<MatchPerformance> findByMatchIdOrderByRatingDescGoalsDescAssistsDescIdAsc(Long matchId);
}
