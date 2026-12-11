package com.tikitecha.backend.client;

import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.tikitecha.backend.model.Player;

/**
 * HTTP client for the Python valuation service. Sends each player's season-to-date totals plus the
 * number of gameweeks played; the service turns those into per-gameweek features with the same
 * code it was trained with (data-pipeline/features.py).
 */
@Component
public class ValuationClient {

    private final RestClient restClient;

    // bounded timeouts: the request waits on this call (made before the match transaction opens), so a hung
    // service must fail fast
    // (as a RestClientException, which MatchService treats as "play without price changes")
    public ValuationClient(
            @Value("${valuation.service.url}") String baseUrl,
            @Value("${valuation.service.connect-timeout:2s}") Duration connectTimeout,
            @Value("${valuation.service.read-timeout:5s}") Duration readTimeout
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(connectTimeout);
        requestFactory.setReadTimeout(readTimeout);
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    /**
     * Predicts next-gameweek points for every given player in a single request.
     *
     * @return predicted points keyed by player id
     * @throws RestClientException if the service is unreachable or returns an error
     */
    public Map<Integer, Double> predictNextPoints(Collection<Player> players, long gameweeksPlayed) {
        List<PlayerSeasonStats> stats = players.stream()
                .map(p -> new PlayerSeasonStats(p.getId(), p.getMinutes(), p.getTotalPoints(),
                        p.getGoalsScored(), p.getAssists(), p.getCleanSheets()))
                .toList();

        PredictionResponse response = restClient.post()
                .uri("/predict")
                .body(new PredictionRequest(gameweeksPlayed, stats))
                .retrieve()
                .body(PredictionResponse.class);

        if (response == null || response.predictions() == null) {
            throw new RestClientException("Valuation service returned an empty response");
        }
        return response.predictions().stream()
                .collect(Collectors.toMap(Prediction::playerId, Prediction::predictedNextPoints));
    }

    private record PlayerSeasonStats(int player_id, int minutes, int total_points, int goals_scored, int assists, int clean_sheets) {}
    private record PredictionRequest(long gameweeks_played, List<PlayerSeasonStats> players) {}
    private record Prediction(int playerId, double predictedNextPoints) {}
    private record PredictionResponse(List<Prediction> predictions) {}
}
