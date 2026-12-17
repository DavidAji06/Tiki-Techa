package com.tikitecha.backend.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.tikitecha.backend.model.Colours;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.UserRepository;

/** The logged-in user's own account. Unlike /api/squads/me it exists before they have a squad. */
@RestController
@RequestMapping("/api/account")
public class AccountController {

    private final UserRepository userRepository;

    /** colours is null until the user has picked some. */
    public record Account(String username, Colours colours) {}
    public record ChooseColoursRequest(Colours colours) {}

    public AccountController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping
    public Account getAccount(Authentication authentication) {
        User user = currentUser(authentication);
        return new Account(user.getUsername(), user.getColours());
    }

    @PutMapping("/colours")
    public ResponseEntity<?> chooseColours(@RequestBody ChooseColoursRequest request, Authentication authentication) {
        if (request.colours() == null) {
            return ResponseEntity.status(400).body("Pick your colours: Tempo, Riot or Bastion");
        }
        User user = currentUser(authentication);
        user.setColours(request.colours());
        userRepository.save(user);
        return ResponseEntity.ok(new Account(user.getUsername(), user.getColours()));
    }

    private User currentUser(Authentication authentication) {
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));
    }
}
