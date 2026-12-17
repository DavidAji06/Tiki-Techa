package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.League;

public interface LeagueRepository extends JpaRepository<League, Long> {
    List<League> findBySeasonIdAndColoursOrderByDivision(Long seasonId, Colours colours);
}
