package com.tikitecha.backend.controller;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.tikitecha.backend.dto.BuyPlayerRequest;
import com.tikitecha.backend.model.Transaction;
import com.tikitecha.backend.model.TransactionType;
import com.tikitecha.backend.repository.TransactionRepository;
import com.tikitecha.backend.service.TransferService;

@RestController
@RequestMapping("/api/transfers")
public class TransferController {

    private final TransactionRepository transactionRepository;
    private final TransferService transferService;
    private final CurrentUser currentUser;

    public TransferController(TransactionRepository transactionRepository, TransferService transferService, CurrentUser currentUser) {
        this.transactionRepository = transactionRepository;
        this.transferService = transferService;
        this.currentUser = currentUser;
    }

    /** The authenticated user's own transfer history; other users' transfers are never visible. */
    @GetMapping
    public List<Transaction> getTransfers(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount,
            Authentication authentication
    ) {
        Long userId = currentUser.user(authentication).getId();

        ArrayList<Specification<Transaction>> filters = new ArrayList<>();
        filters.add((root, query, criteriaBuilder) -> criteriaBuilder.equal(root.get("user").get("id"), userId));

        if (type != null) {
            filters.add((root, query, criteriaBuilder) -> criteriaBuilder.equal(root.get("type"), type));
        }
        if (minAmount != null) {
            filters.add((root, query, criteriaBuilder) -> criteriaBuilder.greaterThanOrEqualTo(root.get("price"), minAmount));
        }
        if (maxAmount != null) {
            filters.add((root, query, criteriaBuilder) -> criteriaBuilder.lessThanOrEqualTo(root.get("price"), maxAmount));
        }

        Specification<Transaction> spec = filters.get(0);
        for (int i = 1; i < filters.size(); i++) {
            spec = spec.and(filters.get(i));
        }
        return transactionRepository.findAll(spec);
    }

    @PostMapping("/buy")
    public ResponseEntity<?> buyPlayer(@RequestBody BuyPlayerRequest request, Authentication authentication) {
        transferService.buyPlayer(currentUser.user(authentication).getId(), request.getPlayerId());
        return ResponseEntity.ok("Player purchased successfully");
    }

    @PostMapping("/sell")
    public ResponseEntity<?> sellPlayer(@RequestBody BuyPlayerRequest request, Authentication authentication) {
        transferService.sellPlayer(currentUser.user(authentication).getId(), request.getPlayerId());
        return ResponseEntity.ok("Player sold successfully");
    }
}