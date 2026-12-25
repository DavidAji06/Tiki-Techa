package com.tikitecha.backend.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.LeaguePlace;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.LeaguePlaceRepository;
import com.tikitecha.backend.repository.PlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;

import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** The named AI managers who hold the league places no real manager has taken yet. */
@Service
class LeagueAiService {

    private static final Logger log = LoggerFactory.getLogger(LeagueAiService.class);

    // invented names. The space keeps them apart from real accounts, whose usernames can't have one
    private static final String[] FIRST = {
            "Ada", "Alby", "Bea", "Bram", "Cass", "Cleo", "Dara", "Dex", "Edie", "Ezra", "Faye", "Finn", "Greta",
            "Gus", "Hattie", "Hal", "Ines", "Ivo", "Jem", "Juno", "Kit", "Kaya", "Lars", "Lotte", "Mabel", "Milo",
            "Nell", "Nico", "Orla", "Otis", "Pia", "Perry", "Quinn", "Ray", "Rosa", "Sid", "Tess", "Toby", "Una",
            "Uri", "Vera", "Vic", "Wren", "Wilf", "Yara", "Zeb"};
    private static final String[] LAST = {
            "Ashcombe", "Barrowby", "Coldwell", "Dunmarsh", "Eastlake", "Fennimore", "Garside", "Hollins", "Inkpen",
            "Jessop", "Kettering", "Larkrise", "Merrow", "Northgate", "Oakhurst", "Pennick", "Quarrie", "Ravensby",
            "Stanmoor", "Tarrant", "Underhill", "Vellacott", "Wexcombe", "Yardley"};

    private static final double WEAKEST = 0.45;
    private static final double STRONGEST = 0.95;

    private final UserRepository userRepository;
    private final SquadRepository squadRepository;
    private final PlayerRepository playerRepository;
    private final LeaguePlaceRepository placeRepository;
    private final AiManagerService aiManagerService;
    private final TransactionTemplate transactionTemplate;

    private LocalDate refreshedOn;

    LeagueAiService(UserRepository userRepository, SquadRepository squadRepository, PlayerRepository playerRepository,
                    LeaguePlaceRepository placeRepository, AiManagerService aiManagerService, PlatformTransactionManager transactionManager) {
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.playerRepository = playerRepository;
        this.placeRepository = placeRepository;
        this.aiManagerService = aiManagerService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /**
     * AI managers who aren't busy, creating more if there are too few. Empty if no players have been ingested
     * yet. Call inside a transaction.
     *
     * @param colours the side they must be on, or null for a random mix
     */
    List<Squad> take(Set<Long> busy, Colours colours, int count) {
        List<Squad> all = squadRepository.findAll().stream().filter(s -> s.getLeagueStrength() != null).toList();
        List<Squad> free = new ArrayList<>(all.stream()
                .filter(s -> (colours == null || s.getUser().getColours() == colours) && !busy.contains(s.getId()))
                .sorted(Comparator.comparing(Squad::getId)).toList());
        if (colours == null) {
            Collections.shuffle(free);
        }
        free = new ArrayList<>(free.subList(0, Math.min(count, free.size())));
        if (free.size() == count) {
            return free;
        }
        List<Player> players = playerRepository.findAll();
        Optional<AiSquadBuilder.Selection> best = AiSquadBuilder.best(players);
        if (best.isEmpty()) {
            return List.of();
        }
        Set<String> names = new HashSet<>(all.stream().map(s -> s.getUser().getUsername()).toList());
        int ofThisSide = (int) all.stream().filter(s -> colours == null || s.getUser().getColours() == colours).count();
        for (int i = all.size(); free.size() < count; i++) {
            if (names.size() >= FIRST.length * LAST.length) {
                throw new IllegalStateException("Out of names for AI managers");
            }
            String name = name(i);
            if (!names.add(name)) {
                continue;
            }
            User user = User.withoutLogin(name);
            user.setColours(colours != null ? colours : Colours.values()[i % Colours.values().length]);
            Squad squad = new Squad();
            squad.setUser(userRepository.save(user));
            squad.setLeagueStrength(strength(ofThisSide++));
            squad.setAiDifficulty(level(squad.getLeagueStrength()));
            aiManagerService.save(squad, build(players, best.get(), squad));
            free.add(squad);
        }
        return free;
    }

    /** Rebuilds the squads of everyone playing this season from today's stats, so they keep up with the real season. */
    void refreshDaily() {
        LocalDate today = LocalDate.now();
        if (today.equals(refreshedOn)) {
            return;
        }
        List<Player> players = playerRepository.findAll();
        Optional<AiSquadBuilder.Selection> best = AiSquadBuilder.best(players);
        if (best.isEmpty()) {
            return;
        }
        // an AI manager can have places in several leagues, but its squad is rebuilt once
        Collection<Squad> playing = placeRepository.findPlaying().stream().map(LeaguePlace::getSquad)
                .filter(s -> s.getLeagueStrength() != null)
                .collect(Collectors.toMap(Squad::getId, s -> s, (a, b) -> a)).values();
        Map<Squad, AiSquadBuilder.Selection> selections = playing.stream()
                .collect(Collectors.toMap(s -> s, s -> build(players, best.get(), s)));
        transactionTemplate.executeWithoutResult(status -> selections.forEach(aiManagerService::save));
        refreshedOn = today;
        log.info("Refreshed {} league AI squads", playing.size());
    }

    private static AiSquadBuilder.Selection build(List<Player> players, AiSquadBuilder.Selection best, Squad squad) {
        return AiSquadBuilder.build(players, best, squad.getLeagueStrength(), squad.getUser().getUsername().hashCode())
                .orElse(best);
    }

    /** Different for every index below the number of names there are. */
    static String name(int index) {
        int first = index % FIRST.length;
        int last = (index * 7 + index / FIRST.length) % LAST.length;
        return FIRST[first] + " " + LAST[last];
    }

    /** Twenty managers in a row cover the whole range evenly, in a mixed order. */
    static double strength(int index) {
        return WEAKEST + (STRONGEST - WEAKEST) * (index * 7 % 20) / 19.0;
    }

    private static AiDifficulty level(double strength) {
        return strength < 0.6 ? AiDifficulty.EASY : strength < 0.75 ? AiDifficulty.MEDIUM
                : strength < 0.9 ? AiDifficulty.HARD : AiDifficulty.EXPERT;
    }
}
