package com.tikitecha.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

import com.tikitecha.backend.security.JwtService;

/**
 * Errors must keep their own status: the frontend logs the user out on a 401. Uses a real server,
 * because MockMvc doesn't forward errors to /error.
 */
@SpringBootTest(properties = "league.scheduler.enabled=false", webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ErrorStatusTest {

    @Value("${local.server.port}")
    private int port;

    @Autowired
    private JwtService jwtService;

    private int get(String path, boolean loggedIn) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (loggedIn) {
            // not a valid username, so it can never belong to a real account
            request.header("Authorization", "Bearer " + jwtService.generateToken("no such user"));
        }
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
        }
    }

    @Test
    void errorsKeepTheirStatus() throws Exception {
        assertEquals(400, get("/api/players?positionId=abc", false));
        assertEquals(404, get("/api/players/nope", false));
        assertEquals(400, get("/api/squads/abc", true));
        assertEquals(404, get("/api/nope", true));
    }

    @Test
    void protectedPathsStillNeedALogin() throws Exception {
        assertEquals(401, get("/api/squads/me", false));
        assertEquals(401, get("/api/account", false));
        assertEquals(401, get("/api/league", false));
        assertEquals(404, get("/api/league", true));
        assertEquals(401, get("/api/private-leagues", false));
        assertEquals(200, get("/api/private-leagues", true));
        assertEquals(401, get("/api/nope", false));
        assertEquals(401, get("/error", false));
    }

    @Test
    void tokenForADeletedAccountIsUnauthorized() throws Exception {
        assertEquals(401, get("/api/squads/me", true));
        assertEquals(401, get("/api/transfers", true));
        assertEquals(401, get("/api/account", true));
    }
}
