package com.tikitecha.backend.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import com.tikitecha.backend.client.ValuationClient;
import com.tikitecha.backend.model.DataRefresh;
import com.tikitecha.backend.model.Player;
import com.tikitecha.backend.model.Squad;
import com.tikitecha.backend.model.SquadPlayer;
import com.tikitecha.backend.repository.DataRefreshRepository;
import com.tikitecha.backend.repository.MatchEventRepository;
import com.tikitecha.backend.repository.MatchPerformanceRepository;
import com.tikitecha.backend.repository.MatchRepository;
import com.tikitecha.backend.repository.PlayerRepository;
import com.tikitecha.backend.repository.PriceChangeRepository;
import com.tikitecha.backend.repository.SquadPlayerRepository;
import com.tikitecha.backend.repository.SquadRepository;

/** Predictions must use the gameweek count saved with the player stats, however old those are. */
class MatchServicePredictionTest {

    private final SquadPlayerRepository squadPlayers = mock();
    private final SquadRepository squads = mock();
    private final ValuationClient valuationClient = mock();
    private final DataRefreshRepository dataRefreshes = mock();
    private final MatchService service = new MatchService(squadPlayers, mock(MatchRepository.class),
            mock(MatchEventRepository.class), squads, mock(PlayerRepository.class), valuationClient,
            dataRefreshes, mock(PriceChangeRepository.class),
            mock(MatchPerformanceRepository.class), mock(PlatformTransactionManager.class));

    @BeforeEach
    void twoReadySquads() {
        for (long id = 1; id <= 2; id++) {
            Squad squad = new Squad();
            squad.setId(id);
            when(squads.findById(id)).thenReturn(Optional.of(squad));
            when(squads.findByIdForUpdate(id)).thenReturn(Optional.of(squad));
            List<SquadPlayer> starters = startingXI((int) id * 100);
            when(squadPlayers.findBySquadId(id)).thenReturn(starters);
        }
    }

    @Test
    void usesTheGameweeksTheStatsCover() {
        when(dataRefreshes.findById(DataRefresh.ID))
                .thenReturn(Optional.of(new DataRefresh(OffsetDateTime.now().minusWeeks(4), 7)));
        when(valuationClient.predictNextPoints(any(), anyLong())).thenReturn(Map.of());

        assertNotNull(service.fetchPredictions(startingXI(100), startingXI(200)));
        verify(valuationClient).predictNextPoints(any(), eq(7L));
    }

    @Test
    void leavesPricesAloneBeforeTheFirstRefresh() {
        when(dataRefreshes.findById(DataRefresh.ID)).thenReturn(Optional.empty());

        assertNull(service.fetchPredictions(startingXI(100), startingXI(200)));
        verify(valuationClient, never()).predictNextPoints(any(), anyLong());
    }

    @Test
    void friendliesNeverMovePrices() {
        when(dataRefreshes.findById(DataRefresh.ID))
                .thenReturn(Optional.of(new DataRefresh(OffsetDateTime.now(), 7)));

        assertFalse(service.simulateMatch(1L, 2L, true).isPricesUpdated());
        verify(valuationClient, never()).predictNextPoints(any(), anyLong());
    }

    private static List<SquadPlayer> startingXI(int firstId) {
        List<SquadPlayer> starters = new ArrayList<>();
        for (int positionId : new int[] {1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4}) {
            Player player = new Player();
            player.setId(firstId + starters.size());
            player.setPositionId(positionId);
            player.setGoalsScored(1);
            player.setAssists(1);
            player.setCleanSheets(1);
            player.setGoalsConceded(1);
            SquadPlayer entry = new SquadPlayer();
            entry.setPlayer(player);
            entry.setStarting(true);
            starters.add(entry);
        }
        return starters;
    }
}
