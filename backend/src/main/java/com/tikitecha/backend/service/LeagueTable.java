package com.tikitecha.backend.service;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.tikitecha.backend.model.Match;
import com.tikitecha.backend.model.Squad;

/** Works the standings out from the league matches, so there is no stored total that could drift. */
public final class LeagueTable {

    private static final int POINTS_FOR_WIN = 3;
    private static final int POINTS_FOR_DRAW = 1;
    private static final int FORM_LENGTH = 5;

    /** form is most recent last, e.g. "WWDL"; previousPosition is where the squad stood at the given time. */
    public record Row(Long squadId, String username, int played, int won, int drawn, int lost,
                      int goalsFor, int goalsAgainst, int points, String form, int previousPosition) {}

    private static final class Tally {
        private final Squad squad;
        private int won, drawn, lost, goalsFor, goalsAgainst;
        private final StringBuilder form = new StringBuilder();

        private Tally(Squad squad) { this.squad = squad; }

        private void add(int scored, int conceded) {
            goalsFor += scored;
            goalsAgainst += conceded;
            if (scored > conceded) { won++; form.append('W'); }
            else if (scored == conceded) { drawn++; form.append('D'); }
            else { lost++; form.append('L'); }
        }
        private int points() { return won * POINTS_FOR_WIN + drawn * POINTS_FOR_DRAW; }
        private int goalDifference() { return goalsFor - goalsAgainst; }
        private String username() { return squad.getUser().getUsername(); }
    }

    private LeagueTable() {}

    /**
     * @param matches league matches, oldest first
     * @param previous the time that previousPosition compares with, normally the start of today
     */
    public static List<Row> build(Collection<Squad> squads, List<Match> matches, LocalDateTime previous) {
        List<Tally> before = standings(squads, matches.stream().filter(m -> m.getPlayedAt().isBefore(previous)).toList());
        List<Long> order = before.stream().map(t -> t.squad.getId()).toList();
        return standings(squads, matches).stream()
                .map(t -> new Row(t.squad.getId(), t.username(), t.won + t.drawn + t.lost, t.won, t.drawn, t.lost,
                        t.goalsFor, t.goalsAgainst, t.points(),
                        t.form.substring(Math.max(0, t.form.length() - FORM_LENGTH)),
                        order.indexOf(t.squad.getId()) + 1))
                .toList();
    }

    private static List<Tally> standings(Collection<Squad> squads, List<Match> matches) {
        Map<Long, Tally> tallies = new LinkedHashMap<>();
        squads.forEach(s -> tallies.put(s.getId(), new Tally(s)));
        for (Match m : matches) {
            Tally home = tallies.get(m.getHomeSquad().getId());
            Tally away = tallies.get(m.getAwaySquad().getId());
            if (home != null) home.add(m.getHomeScore(), m.getAwayScore());
            if (away != null) away.add(m.getAwayScore(), m.getHomeScore());
        }
        return tallies.values().stream()
                .sorted(Comparator.comparingInt(Tally::points)
                        .thenComparingInt(Tally::goalDifference)
                        .thenComparingInt(t -> t.goalsFor).reversed()
                        .thenComparing(Tally::username))
                .toList();
    }
}
