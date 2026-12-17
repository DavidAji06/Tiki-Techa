package com.tikitecha.backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tikitecha.backend.model.PrivateLeague;
import com.tikitecha.backend.model.PrivateMember;

public interface PrivateMemberRepository extends JpaRepository<PrivateMember, Long> {

    /** In the order they joined. */
    @Query("select m from PrivateMember m join fetch m.squad s join fetch s.user where m.league.id = :leagueId order by m.id")
    List<PrivateMember> findByLeague(@Param("leagueId") Long leagueId);

    @Query("select l from PrivateMember m join m.league l where m.squad.id = :squadId order by m.id")
    List<PrivateLeague> findLeagues(@Param("squadId") Long squadId);
}
