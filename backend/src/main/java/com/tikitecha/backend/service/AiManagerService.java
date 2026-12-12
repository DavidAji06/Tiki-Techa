package com.tikitecha.backend.service;

import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;

/**
 * Finds the AI manager's squad through the user that owns it, rather than a fixed squad id,
 * so it works on any database regardless of the order squads were created in.
 */
@Service
public class AiManagerService {

    private final UserRepository userRepository;
    private final SquadRepository squadRepository;
    private final String aiManagerUsername;

    public AiManagerService(UserRepository userRepository, SquadRepository squadRepository,
                            @Value("${ai.manager.username}") String aiManagerUsername) {
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
        this.aiManagerUsername = aiManagerUsername;
    }

    /** The AI manager's squad id, or empty if that user or their squad hasn't been created yet. */
    public Optional<Long> findSquadId() {
        return userRepository.findByUsername(aiManagerUsername)
                .flatMap(user -> squadRepository.findSquadByUserId(user.getId()))
                .map(squad -> squad.getId());
    }

    /** The AI manager's squad id; throws IllegalStateException (a 400 in the controllers) if it isn't set up. */
    public Long requireSquadId() {
        return findSquadId().orElseThrow(() -> new IllegalStateException(
                "The AI manager's squad hasn't been set up (expected a squad owned by user '" + aiManagerUsername + "')"));
    }
}
