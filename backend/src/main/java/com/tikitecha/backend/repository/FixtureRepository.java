package com.tikitecha.backend.repository;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.dto.NextGameweek;
import com.tikitecha.backend.model.Fixture;

public interface FixtureRepository extends JpaRepository<Fixture, Integer> {

    /** The first gameweek with no match kicked off by the given time; empty once the season has run out. */
    @Query("select new com.tikitecha.backend.dto.NextGameweek(f.gameweek, min(f.kickoffTime)) from Fixture f "
            + "where f.gameweek is not null and f.kickoffTime is not null group by f.gameweek "
            + "having min(f.kickoffTime) > :now order by min(f.kickoffTime) limit 1")
    Optional<NextGameweek> findNextGameweek(@Param("now") OffsetDateTime now);
}
