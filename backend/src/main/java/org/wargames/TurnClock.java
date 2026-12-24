package org.wargames;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Stored with the game. All changes run inside the same lock as a move. */
public class TurnClock {
    static final int DEFAULT_MINUTES = 3, MISSES = 3;
    static final long SLEEP_GRACE = 30000;
    static final String HARD = "hard";
    static final String BOOT = UUID.randomUUID().toString();
    public int minutes;
    public boolean joining = true;
    public boolean paused;
    public String boot, active, finishing;
    public int round;
    public long deadline, remaining;
    public Set<String> left = new HashSet<>(), covered = new HashSet<>();
    public Map<String,Integer> misses = new HashMap<>();
    public boolean missed;
    /** Everyone acting now, where a whole side shares a turn. Worked out afresh, never saved. */
    transient Set<String> team = Set.of();

    boolean acts(String seat) { return seat.equals(active) || team.contains(seat); }

    record Settings(Integer minutes, Boolean joining, Boolean paused, String action) {}
    record View(int minutes, boolean joining, boolean paused, long seconds, boolean covered, boolean finishing) {}

    View view(String seat) {
        long ms = paused ? remaining : deadline - System.currentTimeMillis();
        return new View(minutes, joining, paused, Math.max(0, (ms + 999) / 1000),
            covered.contains(seat), seat != null && seat.equals(finishing));
    }

    String effectiveBot(String id, String bot) {
        return covered.contains(id) || id.equals(finishing) ? HARD : bot;
    }

    boolean sync(int currentRound, String id, long now) {
        boolean changed = currentRound != round || !id.equals(active);
        if (!changed && BOOT.equals(boot) && (deadline == 0 || now <= deadline + SLEEP_GRACE)) return false;
        if (changed) {
            if (!missed && active != null && !covered.contains(active)) misses.remove(active);
            active = id;
            round = currentRound;
            missed = false;
            finishing = null;
        }
        boot = BOOT;
        if (!paused) deadline = minutes == 0 ? 0 : now + minutes * 60000L;
        return true;
    }

    boolean expired(int expectedRound, String seat, long due, long now) {
        return !paused && round == expectedRound && seat.equals(active) && deadline == due && due > 0
            && now >= due && now <= due + SLEEP_GRACE && BOOT.equals(boot);
    }

    void miss(List<String> events) {
        missed = true;
        events.add(active + " ran out of time.");
        if (misses.merge(active,1,Integer::sum) >= MISSES) {
            covered.add(active);
            events.add("A stand-in took over for " + active + ".");
        }
    }

    void requireControl(String seat) {
        if (paused || covered.contains(seat) || seat.equals(finishing)
            || (deadline > 0 && System.currentTimeMillis() >= deadline))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Paused, timed out or under bot control.");
    }

    void claim(String seat) {
        if (seat.equals(active)) finishing = seat;
        left.remove(seat);
        covered.remove(seat);
        misses.remove(seat);
    }

    void configure(String status, String seat, Settings settings, List<String> events) {
        boolean playing = "campaign".equals(status);
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if ("host".equals(seat)) {
            if (settings.minutes != null) {
                if (!"lobby".equals(status) || !List.of(0,1,3,5,10).contains(settings.minutes))
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
                minutes = settings.minutes;
            }
            if (settings.joining != null) joining = settings.joining;
            if (playing && settings.paused != null && settings.paused != paused) {
                long now = System.currentTimeMillis();
                paused = settings.paused;
                if (paused) {
                    remaining = Math.max(0, deadline - now);
                    deadline = 0;
                } else deadline = minutes == 0 ? 0 : now + remaining;
                events.add(paused ? "Game paused." : "Game resumed.");
            }
        } else if (playing && "leave".equals(settings.action)) {
            left.add(seat);
            covered.add(seat);
            events.add(seat + " left. A bot will play.");
        } else if (playing && "return".equals(settings.action) && covered.remove(seat)) {
            left.remove(seat);
            misses.remove(seat);
            events.add(seat + " returned.");
        } else throw new ResponseStatusException(HttpStatus.CONFLICT);
    }
}
