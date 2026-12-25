package com.tikitecha.backend.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.dto.GameweekWindow;
import com.tikitecha.backend.dto.NextGameweek;
import com.tikitecha.backend.model.Fixture;

public interface FixtureRepository extends JpaRepository<Fixture, Integer> {

    /** The first gameweek with no match kicked off by the given time; empty once the season has run out. */
    @Query("select new com.tikitecha.backend.dto.NextGameweek(f.gameweek, min(f.kickoffTime)) from Fixture f "
            + "where f.gameweek is not null and f.kickoffTime is not null group by f.gameweek "
            + "having min(f.kickoffTime) > :now order by min(f.kickoffTime) limit 1")
    Optional<NextGameweek> findNextGameweek(@Param("now") OffsetDateTime now);

    /** Every gameweek that has kick-off times, in order. */
    @Query("select new com.tikitecha.backend.dto.GameweekWindow(f.gameweek, min(f.kickoffTime), max(f.kickoffTime), "
            + "sum(case when f.finished = true then 0L else 1L end)) from Fixture f "
            + "where f.gameweek is not null and f.kickoffTime is not null group by f.gameweek order by f.gameweek")
    List<GameweekWindow> findGameweeks();

    /** findGameweeks, by gameweek number. */
    default Map<Integer, GameweekWindow> gameweekWindows() {
        return findGameweeks().stream().collect(Collectors.toMap(GameweekWindow::gameweek, w -> w));
    }
}
