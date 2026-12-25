package com.tikitecha.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * The squad, transfer and match services report a rule the request broke as an IllegalArgumentException or
 * IllegalStateException; their controllers send its message back as a 400. Limited to those controllers so a
 * bug elsewhere still shows up as a 500.
 */
@RestControllerAdvice(assignableTypes = {MatchController.class, SquadController.class, TransferController.class})
class BadRequestHandler {

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    ResponseEntity<String> badRequest(RuntimeException e) {
        return ResponseEntity.badRequest().body(e.getMessage());
    }
}
