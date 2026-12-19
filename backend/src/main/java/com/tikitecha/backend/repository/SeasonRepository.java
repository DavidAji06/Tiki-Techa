package com.tikitecha.backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.Season;

public interface SeasonRepository extends JpaRepository<Season, Long> {

    List<Season> findByFinishedFalseOrderByNumber();

    Optional<Season> findFirstByOrderByNumberDesc();

    List<Season> findTop2ByOrderByNumberDesc();
}
