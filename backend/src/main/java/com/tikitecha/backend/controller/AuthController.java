package com.tikitecha.backend.controller;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.RegisterRequest;
import com.tikitecha.backend.model.User;
import com.tikitecha.backend.repository.UserRepository;
import com.tikitecha.backend.dto.LoginRequest;
import com.tikitecha.backend.dto.AuthResponse;
import com.tikitecha.backend.security.JwtService;



@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    private static final Pattern USERNAME_PATTERN = Pattern.compile("[A-Za-z0-9_.-]{3,30}");
    private static final String RESERVED_PREFIX = "ai_";
    private static final int MIN_PASSWORD_LENGTH = 8;
    // BCrypt only uses the first 72 bytes of a password, and Spring's encoder rejects anything longer
    private static final int MAX_PASSWORD_BYTES = 72;

    // constructor injection — Spring automatically supplies these beans
    public AuthController(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }


    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        String invalid = validateRegistration(request.getUsername(), request.getPassword());
        if (invalid != null) {
            return ResponseEntity.status(400).body(invalid);
        }

        if (request.getColours() == null) {
            return ResponseEntity.status(400).body("Pick your colours: Tempo, Riot or Bastion");
        }

        if (userRepository.findByUsername(request.getUsername()).isPresent()) {
            return ResponseEntity.status(409).body("Username already taken");
        }

        String hash = passwordEncoder.encode(request.getPassword());
        User user = new User(request.getUsername(), hash);
        user.setColours(request.getColours());
        try {
            userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            // someone registered the same username between the check above and the insert
            return ResponseEntity.status(409).body("Username already taken");
        }

        return ResponseEntity.status(201).body("User registered successfully");
    }
    
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
    // no account can have a password BCrypt would reject, so these can't match anyway
    if (request.getUsername() == null || request.getPassword() == null
            || request.getPassword().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
        return ResponseEntity.status(401).body("Invalid username or password");
    }
    return userRepository.findByUsername(request.getUsername())
            .filter(user -> passwordEncoder.matches(request.getPassword(), user.getPasswordHash()))
            .<ResponseEntity<?>>map(user -> ResponseEntity.ok(new AuthResponse(jwtService.generateToken(user.getUsername()))))
            .orElse(ResponseEntity.status(401).body("Invalid username or password"));
    }

    /** @return why the registration is invalid, or null if it is valid */
    static String validateRegistration(String username, String password) {
        if (username == null || !USERNAME_PATTERN.matcher(username).matches()) {
            return "Username must be 3-30 characters: letters, digits, '_', '.' or '-'";
        }
        if (username.toLowerCase(Locale.ROOT).startsWith(RESERVED_PREFIX)) {
            return "Usernames starting with '" + RESERVED_PREFIX + "' are kept for the AI managers";
        }
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            return "Password must be at least " + MIN_PASSWORD_LENGTH + " characters";
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            return "Password is too long (max " + MAX_PASSWORD_BYTES + " bytes)";
        }
        return null;
    }
}
