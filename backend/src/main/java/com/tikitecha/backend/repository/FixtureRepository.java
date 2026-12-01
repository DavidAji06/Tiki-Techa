package com.tikitecha.backend.repository;

import com.tikitecha.backend.model.Fixture;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;

public interface FixtureRepository extends JpaRepository<Fixture, Integer> {

    /** Number of real-world gameweeks that have kicked off before the given time. */
    @Query("select count(distinct f.gameweek) from Fixture f where f.gameweek is not null and f.kickoffTime < :now")
    long countGameweeksStartedBefore(@Param("now") OffsetDateTime now);
}
