package com.tikitecha.backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.League;

public interface LeagueRepository extends JpaRepository<League, Long> {
    List<League> findBySeasonIdAndColoursOrderByDivision(Long seasonId, Colours colours);

    /** A private league's newest season, over or not. */
    Optional<League> findFirstByPrivateLeagueIdOrderByNumberDesc(Long privateLeagueId);

    /** A private league's past seasons that had a champion, newest first. */
    @Query("select l from League l join fetch l.champion c join fetch c.user where l.privateLeague.id = :id and l.finished = true order by l.number desc")
    List<League> findWon(@Param("id") Long privateLeagueId);

    /** Private league seasons whose last match has been played. */
    @Query("select l from League l where l.privateLeague is not null and l.finished = false "
            + "and not exists (select f.id from LeagueFixture f where f.league = l and f.match is null)")
    List<League> findPlayedOut();
}
