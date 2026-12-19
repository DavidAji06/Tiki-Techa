package com.tikitecha.backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import com.tikitecha.backend.dto.Deadline;
import com.tikitecha.backend.dto.SidePoints;
import com.tikitecha.backend.model.GamePlan;
import com.tikitecha.backend.model.LeagueFixture;
import com.tikitecha.backend.model.MatchType;

public interface LeagueFixtureRepository extends JpaRepository<LeagueFixture, Long> {

    // everything a fixture points at is fetched at once; otherwise each one costs several more queries
    String WHOLE_FIXTURE = "select f from LeagueFixture f join fetch f.league l left join fetch l.season s "
            + "join fetch f.home h join fetch h.squad hs join fetch hs.user "
            + "join fetch f.away a join fetch a.squad aw join fetch aw.user left join fetch f.match ";
    String IN_ORDER = " order by f.gameweek, f.type desc, f.id"; // the Season Match first

    @Query(WHOLE_FIXTURE + "where f.id = :id")
    Optional<LeagueFixture> findWhole(@Param("id") Long id);

    @Query(WHOLE_FIXTURE + "where l.id = :leagueId and f.match is not null" + IN_ORDER)
    List<LeagueFixture> findPlayed(@Param("leagueId") Long leagueId);

    @Query(WHOLE_FIXTURE + "where l.id = :leagueId" + IN_ORDER)
    List<LeagueFixture> findByLeague(@Param("leagueId") Long leagueId);

    /** Every Gameweek Match played in a season's colour leagues, with the real points on each side. */
    @Query("select new com.tikitecha.backend.dto.SidePoints(l.colours, f.gameweek, "
            + "hs.id, case when hs.aiDifficulty is null then false else true end, m.homePoints, "
            + "aw.id, case when aw.aiDifficulty is null then false else true end, m.awayPoints) "
            + "from LeagueFixture f join f.league l join f.match m join m.homeSquad hs join m.awaySquad aw "
            + "where l.season.id = :seasonId and l.colours is not null and f.type = com.tikitecha.backend.model.MatchType.GAMEWEEK "
            + "and m.homePoints is not null")
    List<SidePoints> findSidePoints(@Param("seasonId") Long seasonId);

    @Query(WHOLE_FIXTURE + "where h.id = :placeId or a.id = :placeId" + IN_ORDER)
    List<LeagueFixture> findByPlace(@Param("placeId") Long placeId);

    @Query(WHOLE_FIXTURE + "where l.id = :leagueId and f.gameweek = :gameweek and f.locked = false" + IN_ORDER)
    List<LeagueFixture> findUnlocked(@Param("leagueId") Long leagueId, @Param("gameweek") int gameweek);

    /** Every round that hasn't been locked yet, in all leagues, in order. */
    @Query("select distinct new com.tikitecha.backend.dto.Deadline(l.id, f.gameweek, f.kickoff) from LeagueFixture f join f.league l "
            + "where f.locked = false order by f.gameweek, l.id")
    List<Deadline> findDeadlines();

    /** Past their deadline but not played yet, in all leagues. */
    @Query(WHOLE_FIXTURE + "where f.locked = true and f.type = :type and f.match is null" + IN_ORDER)
    List<LeagueFixture> findWaiting(@Param("type") MatchType type);

    @Query("select distinct f.gameweek from LeagueFixture f where f.league.season.id = :seasonId and f.league.colours is not null "
            + "and f.locked = false order by f.gameweek")
    List<Integer> findOpenGameweeks(@Param("seasonId") Long seasonId);

    @Modifying
    @Transactional
    @Query("update LeagueFixture f set f.homePlan = :plan where f.id = :id and f.locked = false")
    void updateHomePlan(@Param("id") Long id, @Param("plan") GamePlan plan);

    @Modifying
    @Transactional
    @Query("update LeagueFixture f set f.awayPlan = :plan where f.id = :id and f.locked = false")
    void updateAwayPlan(@Param("id") Long id, @Param("plan") GamePlan plan);

    /** For a league that everyone has left. */
    @Modifying
    @Query("delete from LeagueFixture f where f.league.id = :leagueId and f.match is null")
    void deleteUnplayed(@Param("leagueId") Long leagueId);

    @Query("select count(f) from LeagueFixture f where f.league.season.id = :seasonId and f.league.colours is not null and f.match is null")
    long countUnplayed(@Param("seasonId") Long seasonId);
}
