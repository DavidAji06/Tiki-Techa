package com.tikitecha.backend.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.tikitecha.backend.model.AiDifficulty;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.PlayerRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;

/**
 * Keeps one AI manager per difficulty level for friendlies, each with a real squad (the ones in the leagues are
 * LeagueAiService's). They are created the first time
 * they're needed and rebuilt once a day, so their strength follows the real season.
 */
@Service
public class AiManagerService {

    private static final Logger log = LoggerFactory.getLogger(AiManagerService.class);
    private static final BigDecimal STARTING_BUDGET = new BigDecimal("100.0");

    private final UserRepository userRepository;
    private final SquadRepository squadRepository;
    private final SquadPlayerRepository squadPlayerRepository;
    private final PlayerRepository playerRepository;
    private final TransactionTemplate transactionTemplate;
    private final String originalUsername;

    private LocalDate builtOn;

    public AiManagerService(UserRepository userRepository, SquadRepository squadRepository,
                            SquadPlayerRepository squadPlayerRepository, PlayerRepository playerRepository,
                            PlatformTransactionManager transactionManager,
                            @Value("${ai.manager.username}") String originalUsername) {
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.squadPlayerRepository = squadPlayerRepository;
        this.playerRepository = playerRepository;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.originalUsername = originalUsername;
    }

    /** Creates or refreshes the AI squads if that hasn't happened today. Call before listing squads. */
    public synchronized void ensureSquads() {
        LocalDate today = LocalDate.now();
        if (today.equals(builtOn)) {
            return;
        }
        Map<AiDifficulty, AiSquadBuilder.Selection> selections = AiSquadBuilder.buildAll(playerRepository.findAll());
        if (selections.isEmpty()) {
            log.warn("Not enough players to build the AI squads; run data-pipeline/ingest.py");
            return; // builtOn stays unset, so the next request tries again
        }
        transactionTemplate.executeWithoutResult(status -> {
            adoptOriginalAiManager();
            selections.forEach(this::saveSquad);
        });
        builtOn = today;
    }

    /**
     * There used to be a single AI manager, an ordinary account called ai_manager. It becomes the medium
     * one: its match history is kept, and it can't end up in the league as if it were a person.
     */
    private void adoptOriginalAiManager() {
        Optional<User> original = userRepository.findByUsername(originalUsername);
        if (original.isEmpty() || userRepository.findByUsername(AiDifficulty.MEDIUM.getUsername()).isPresent()) {
            return;
        }
        User user = original.get();
        user.setUsername(AiDifficulty.MEDIUM.getUsername());
        user.disableLogin();
        userRepository.saveAndFlush(user);
    }

    private void saveSquad(AiDifficulty level, AiSquadBuilder.Selection selection) {
        User user = userRepository.findByUsername(level.getUsername())
                .orElseGet(() -> userRepository.save(User.withoutLogin(level.getUsername())));
        if (user.canLogIn()) {
            // only possible if someone registered the name before "ai_" was reserved: leave their squad alone
            log.error("'{}' belongs to a person, so there is no {} AI manager", level.getUsername(), level);
            return;
        }
        Squad squad = squadRepository.findSquadByUserId(user.getId()).orElseGet(Squad::new);
        squad.setUser(user);
        squad.setAiDifficulty(level);
        save(squad, selection);
        log.info("{} AI squad: attack {}, defense {}, cost {}", level,
                String.format("%.1f", selection.attack()), String.format("%.1f", selection.defense()), selection.cost());
    }

    /** Gives an AI manager's squad exactly the selected players. Call inside a transaction. */
    void save(Squad squad, AiSquadBuilder.Selection selection) {
        squad.setBudgetRemaining(STARTING_BUDGET.subtract(selection.cost()));
        squadRepository.save(squad);

        Map<Integer, SquadPlayer> current = squadPlayerRepository.findBySquadId(squad.getId()).stream()
                .collect(Collectors.toMap(sp -> sp.getPlayer().getId(), Function.identity()));
        List<Player> wanted = Stream.concat(selection.starters().stream(), selection.bench().stream()).toList();
        // the same small boost users get from a captain
        Player captain = selection.starters().stream().filter(p -> p.getPositionId() >= LineupRules.MID)
                .max(Comparator.comparingDouble(AiSquadBuilder::score)).orElse(null);
        for (Player player : wanted) {
            SquadPlayer entry = Optional.ofNullable(current.remove(player.getId())).orElseGet(SquadPlayer::new);
            entry.setSquad(squad);
            entry.setPlayer(player);
            entry.setPurchasePrice(player.getNowCost());
            entry.setStarting(selection.starters().contains(player));
            entry.setCaptain(player == captain);
            squadPlayerRepository.save(entry);
        }
        squadPlayerRepository.deleteAll(current.values()); // whoever is left is no longer wanted
    }
}
