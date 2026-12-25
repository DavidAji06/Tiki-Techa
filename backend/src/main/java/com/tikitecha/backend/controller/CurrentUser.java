package com.tikitecha.backend.controller;

import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.SquadRepository;
import com.tikitecha.backend.repository.UserRepository;
import com.tikitecha.backend.service.Refusal;

/** The logged-in user and their squad, for controllers. */
@Component
class CurrentUser {

    private final UserRepository userRepository;
    private final SquadRepository squadRepository;

    CurrentUser(UserRepository userRepository, SquadRepository squadRepository) {
        this.userRepository = userRepository;
        this.squadRepository = squadRepository;
    }

    User user(Authentication authentication) {
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));
    }

    Optional<Squad> squad(Authentication authentication) {
        return squadRepository.findByUserUsername(authentication.getName());
    }

    /** @throws Refusal with the given status and message if the user has no squad yet */
    Squad squad(Authentication authentication, int status, String noSquad) {
        return squad(authentication).orElseThrow(() -> new Refusal(status, noSquad));
    }
}
