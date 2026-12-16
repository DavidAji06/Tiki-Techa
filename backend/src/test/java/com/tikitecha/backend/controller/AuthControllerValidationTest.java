package com.tikitecha.backend.controller;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class AuthControllerValidationTest {

    @Test
    void acceptsAValidRegistration() {
        assertNull(AuthController.validateRegistration("david_06", "correct-horse"));
    }

    @Test
    void rejectsMissingFields() {
        assertNotNull(AuthController.validateRegistration(null, "correct-horse"));
        assertNotNull(AuthController.validateRegistration("david", null));
    }

    @Test
    void rejectsBadUsernames() {
        assertNotNull(AuthController.validateRegistration("", "correct-horse"));
        assertNotNull(AuthController.validateRegistration("ab", "correct-horse"));
        assertNotNull(AuthController.validateRegistration("has space", "correct-horse"));
        assertNotNull(AuthController.validateRegistration("x".repeat(31), "correct-horse"));
    }

    @Test
    void rejectsShortAndOverlongPasswords() {
        assertNotNull(AuthController.validateRegistration("david", "short"));
        assertNull(AuthController.validateRegistration("david", "a".repeat(72)));
        assertNotNull(AuthController.validateRegistration("david", "a".repeat(73)));
        // only 40 characters, but 80 bytes once UTF-8 encoded
        assertNotNull(AuthController.validateRegistration("david", "é".repeat(40)));
    }

    @Test
    void keepsAiManagerNamesForTheGame() {
        assertNotNull(AuthController.validateRegistration("ai_invincibles", "correct-horse"));
        assertNotNull(AuthController.validateRegistration("AI_Dave", "correct-horse"));
        assertNull(AuthController.validateRegistration("aidan", "correct-horse"));
    }
}
