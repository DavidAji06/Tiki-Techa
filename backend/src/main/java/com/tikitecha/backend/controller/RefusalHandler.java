package com.tikitecha.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.tikitecha.backend.service.Refusal;

/** Every controller: a Refusal becomes its status and message. */
@RestControllerAdvice
class RefusalHandler {

    @ExceptionHandler(Refusal.class)
    ResponseEntity<String> refused(Refusal refusal) {
        return ResponseEntity.status(refusal.getStatus()).body(refusal.getMessage());
    }
}
