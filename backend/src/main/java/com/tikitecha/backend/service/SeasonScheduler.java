package com.tikitecha.backend.service;

import java.time.OffsetDateTime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** The clock behind the leagues. Off in tests, which run against a real database. */
@Component
@EnableScheduling
@ConditionalOnProperty(name = "league.scheduler.enabled", havingValue = "true", matchIfMissing = true)
class SeasonScheduler {

    private static final Logger log = LoggerFactory.getLogger(SeasonScheduler.class);

    private final SeasonService seasonService;

    SeasonScheduler(SeasonService seasonService) {
        this.seasonService = seasonService;
    }

    @Scheduled(initialDelay = 5_000, fixedDelay = 30_000)
    void run() {
        try {
            seasonService.run(OffsetDateTime.now());
        } catch (RuntimeException e) {
            log.error("The leagues couldn't be brought up to date; trying again in half a minute", e);
        }
    }
}
