package com.tikitecha.backend.service;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;

import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;

/** The league between users: everyone plays everyone else twice, once at home and once away. */
@Service
public class LeagueService {

    private final SquadRepository squadRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final MatchRepository matchRepository;
    private final AiManagerService aiManagerService;

    /** One of a squad's two matches against one opponent; match is null until it is played. */
    public record LeagueFixture(Long opponentSquadId, String opponentUsername, boolean opponentReady, boolean home, Match match) {}

    public LeagueService(SquadRepository squadRepository, SquadPlayerRepository squadPlayerRepository,
                         MatchRepository matchRepository, AiManagerService aiManagerService) {
        this.squadRepository = squadRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.matchRepository = matchRepository;
        this.aiManagerService = aiManagerService;
    }

    public List<LeagueTable.Row> table(Long mySquadId) {
        List<Match> matches = matchRepository.findLeagueMatches();
        return LeagueTable.build(members(mySquadId, matches, readySquadIds()), matches, LocalDate.now().atStartOfDay());
    }

    public List<LeagueFixture> fixtures(Long mySquadId) {
        List<Match> matches = matchRepository.findLeagueMatches();
        Set<Long> ready = readySquadIds();
        Map<String, Match> played = new HashMap<>();
        matches.forEach(m -> played.put(m.getLeagueKey(), m));

        return members(mySquadId, matches, ready).stream()
                .filter(s -> !s.getId().equals(mySquadId))
                .flatMap(s -> Stream.of(true, false).map(home -> new LeagueFixture(
                        s.getId(), s.getUser().getUsername(), ready.contains(s.getId()), home,
                        played.get(home ? Match.leagueKey(mySquadId, s.getId()) : Match.leagueKey(s.getId(), mySquadId)))))
                .toList();
    }

    /** Users who can play or already have. Abandoned half-built squads would only clutter the table. */
    private List<Squad> members(Long mySquadId, List<Match> matches, Set<Long> ready) {
        aiManagerService.ensureSquads(); // so the original ai_manager account is never counted as a person
        Set<Long> ids = new HashSet<>(ready);
        ids.add(mySquadId);
        matches.forEach(m -> {
            ids.add(m.getHomeSquad().getId());
            ids.add(m.getAwaySquad().getId());
        });
        return squadRepository.findAll().stream().filter(s -> !s.isAi() && ids.contains(s.getId())).toList();
    }

    private Set<Long> readySquadIds() {
        return squadPlayerRepository.findAll().stream()
                .filter(SquadPlayer::isStarting)
                .collect(Collectors.groupingBy(sp -> sp.getSquad().getId()))
                .entrySet().stream()
                .filter(e -> LineupRules.isValidStartingXI(e.getValue()))
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }
}
