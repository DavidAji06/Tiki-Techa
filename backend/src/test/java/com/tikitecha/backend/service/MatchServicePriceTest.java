package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

class MatchServicePriceTest {

    private static BigDecimal bd(String s) { return new BigDecimal(s); }

    private static void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, bd(expected).compareTo(actual), () -> "expected " + expected + " but was " + actual);
    }

    @Test
    void highPredictionRises() {
        assertMoney("0.1", MatchService.desiredPriceChange(4.2, false));
    }

    @Test
    void lowPredictionFalls() {
        assertMoney("-0.1", MatchService.desiredPriceChange(2.1, false));
    }

    @Test
    void middlingPredictionHolds() {
        assertMoney("0", MatchService.desiredPriceChange(3.4, false));
    }

    @Test
    void goalAddsBonus() {
        assertMoney("0.2", MatchService.desiredPriceChange(4.2, true));
        assertMoney("0", MatchService.desiredPriceChange(2.1, true));
    }

    @Test
    void changeWithinCapIsUnchanged() {
        assertMoney("0.2", MatchService.capPriceChange(bd("0.2"), bd("0.0"), bd("7.0")));
    }

    @Test
    void riseIsClampedToRemainingDailyAllowance() {
        assertMoney("0.1", MatchService.capPriceChange(bd("0.2"), bd("0.2"), bd("7.0")));
    }

    @Test
    void noFurtherRiseOnceCapReached() {
        assertMoney("0", MatchService.capPriceChange(bd("0.2"), bd("0.3"), bd("7.0")));
    }

    @Test
    void fallIsClampedToRemainingDailyAllowance() {
        assertMoney("-0.1", MatchService.capPriceChange(bd("-0.2"), bd("-0.2"), bd("7.0")));
        assertMoney("0", MatchService.capPriceChange(bd("-0.1"), bd("-0.3"), bd("7.0")));
    }

    @Test
    void playerCanFallBackAfterRisingToday() {
        assertMoney("-0.1", MatchService.capPriceChange(bd("-0.1"), bd("0.3"), bd("7.0")));
    }

    @Test
    void priceNeverDropsBelowFloor() {
        assertMoney("0", MatchService.capPriceChange(bd("-0.1"), bd("0.0"), bd("3.5")));
        assertMoney("-0.1", MatchService.capPriceChange(bd("-0.1"), bd("0.0"), bd("3.6")));
    }

    @Test
    void priceBelowFloorCanStillRise() {
        assertMoney("0.1", MatchService.capPriceChange(bd("0.1"), bd("0.0"), bd("3.0")));
        assertMoney("0", MatchService.capPriceChange(bd("-0.1"), bd("0.0"), bd("3.0")));
    }
}
