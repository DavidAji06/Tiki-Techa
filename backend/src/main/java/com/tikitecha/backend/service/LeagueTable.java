package com.tikitecha.backend.service;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Works standings out from results, so there is no stored total that could drift. */
public final class LeagueTable {

    private static final int POINTS_FOR_WIN = 3;
    private static final int POINTS_FOR_DRAW = 1;
    private static final int FORM_LENGTH = 5;

    /** Someone in the table. Results refer to them by key: the league place, which can change hands. */
    public record Entry(Long key, Long squadId, String username, boolean ai) {}

    public record Result(Long homeKey, Long awayKey, int homeScore, int awayScore, LocalDateTime playedAt) {}

    /** form is most recent last, e.g. "WWDL"; previousPosition is where the squad stood at the given time. */
    public record Row(Long squadId, String username, boolean ai, int played, int won, int drawn, int lost,
                      int goalsFor, int goalsAgainst, int points, String form, int previousPosition) {}

    private static final class Tally {
        private final Entry entry;
        private int won, drawn, lost, goalsFor, goalsAgainst;
        private final StringBuilder form = new StringBuilder();

        private Tally(Entry entry) { this.entry = entry; }

        private void add(int scored, int conceded) {
            goalsFor += scored;
            goalsAgainst += conceded;
            if (scored > conceded) { won++; form.append('W'); }
            else if (scored == conceded) { drawn++; form.append('D'); }
            else { lost++; form.append('L'); }
        }
        private int points() { return won * POINTS_FOR_WIN + drawn * POINTS_FOR_DRAW; }
        private int goalDifference() { return goalsFor - goalsAgainst; }
        private String username() { return entry.username(); }
    }

    private LeagueTable() {}

    /**
     * @param results oldest first
     * @param previous the time that previousPosition compares with, normally the start of today
     */
    public static List<Row> build(Collection<Entry> entries, List<Result> results, LocalDateTime previous) {
        return build(entries, results, previous, false);
    }

    /** @param seeded whoever is level on everything stays in the order of entries, rather than by name: a play-off is seeded */
    public static List<Row> build(Collection<Entry> entries, List<Result> results, LocalDateTime previous, boolean seeded) {
        List<Tally> before = standings(entries, results.stream().filter(r -> r.playedAt().isBefore(previous)).toList(), seeded);
        List<Long> order = before.stream().map(t -> t.entry.key()).toList();
        return standings(entries, results, seeded).stream()
                .map(t -> new Row(t.entry.squadId(), t.username(), t.entry.ai(), t.won + t.drawn + t.lost, t.won, t.drawn, t.lost,
                        t.goalsFor, t.goalsAgainst, t.points(),
                        t.form.substring(Math.max(0, t.form.length() - FORM_LENGTH)),
                        order.indexOf(t.entry.key()) + 1))
                .toList();
    }

    private static List<Tally> standings(Collection<Entry> entries, List<Result> results, boolean seeded) {
        List<Long> seeds = entries.stream().map(Entry::key).toList();
        Comparator<Tally> last = seeded ? Comparator.comparingInt(t -> seeds.indexOf(t.entry.key())) : Comparator.comparing(Tally::username);
        Map<Long, Tally> tallies = new LinkedHashMap<>();
        entries.forEach(e -> tallies.put(e.key(), new Tally(e)));
        for (Result r : results) {
            Tally home = tallies.get(r.homeKey());
            Tally away = tallies.get(r.awayKey());
            if (home != null) home.add(r.homeScore(), r.awayScore());
            if (away != null) away.add(r.awayScore(), r.homeScore());
        }
        return tallies.values().stream()
                .sorted(Comparator.comparingInt(Tally::points)
                        .thenComparingInt(Tally::goalDifference)
                        .thenComparingInt(t -> t.goalsFor).reversed()
                        .thenComparing(last))
                .toList();
    }
}
