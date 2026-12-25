package org.wargames;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Consumer;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Plays bot turns in the background, one turn at a time with a pause between them, so the
 * people at the table can follow each move and battle as it happens (their screens poll every
 * two seconds). A game is scheduled whenever it is saved with a bot to act next.
 *
 * <p>Bot turns and the few actions players may take out of turn (Iron Throne pacts) run under
 * a per-game lock, so neither can overwrite the other's save.
 */
@Component
public class BotScheduler {
    /**
     * Pause before a bot acts: long enough for every screen (polling every two seconds) to pick up
     * the last turn and play its movement animation, plus a little "thinking" time.
     */
    static final long TURN_DELAY_MS = 3800;
    /** Up to this much extra, chosen at random, so bots don't move with a metronome's rhythm. */
    static final long TURN_JITTER_MS = 1600;
    private static final Logger LOG = LoggerFactory.getLogger(BotScheduler.class);
    private static final ReentrantLock[] LOCKS = java.util.stream.Stream.generate(ReentrantLock::new)
        .limit(512).toArray(ReentrantLock[]::new);

    static ReentrantLock lockFor(String code) {
        return LOCKS[Math.floorMod(code.toUpperCase(java.util.Locale.ROOT).hashCode(), LOCKS.length)];
    }

    /**
     * Extra pause after a battle: screens first finish the attacker's march, then play the battle
     * scene (about six seconds) and leave the verdict up for a few more.
     */
    static final long BATTLE_DELAY_MS = 7500;
    /** Extra pause for each further clash of a Risk-style attack that screens have yet to play. */
    static final long CLASH_DELAY_MS = 2600;

    private record Pending(long dueAt, Consumer<String> turn) {}

    private final Map<String, Pending> pending = new ConcurrentHashMap<>();
    /** The last battle each game was scheduled after, so only a new battle adds the extra pause. */
    private final Map<String, Integer> lastBattle = new ConcurrentHashMap<>();

    /**
     * Plays the next bot turn of {@code code} after the usual pause, unless one is already queued.
     * The pause is longer when {@code battleId} (the game's latest battle, or null) is a battle
     * this game had not been scheduled after before.
     *
     * @param unseen clashes no screen has shown yet; none when the attacker called off an attack everyone watched
     */
    void schedule(String code, Consumer<String> turn, Integer battleId, int unseen) {
        int battle = battleId == null ? -1 : battleId;
        Integer previous = lastBattle.put(code, battle);
        boolean newBattle = previous != null && previous != battle && battle != -1;
        long delay = TURN_DELAY_MS + java.util.concurrent.ThreadLocalRandom.current().nextLong(TURN_JITTER_MS + 1)
            + (newBattle && unseen > 0 ? BATTLE_DELAY_MS + (unseen - 1) * CLASH_DELAY_MS : 0);
        pending.putIfAbsent(code, new Pending(System.currentTimeMillis() + delay, turn));
    }

    private final Map<String, Pending> deadlines = new ConcurrentHashMap<>();

    void deadline(String code, long due, Consumer<String> task) {
        if (due == 0) deadlines.remove(code);
        else deadlines.put(code, new Pending(due, task));
    }

    boolean isScheduled(String code) {
        return pending.containsKey(code);
    }

    @Scheduled(fixedDelay = 400)
    void tick() {
        process(deadlines);
        process(pending);
    }

    private void process(Map<String, Pending> pending) {
        long now = System.currentTimeMillis();
        for (Map.Entry<String, Pending> entry : pending.entrySet()) {
            if (entry.getValue().dueAt() > now) continue;
            String code = entry.getKey();
            if (!pending.remove(code, entry.getValue())) continue;
            try {
                withLock(code, () -> {
                    entry.getValue().turn().accept(code);
                    return null;
                });
            } catch (RuntimeException failure) {
                LOG.warn("A bot turn in game {} failed", code, failure);
            }
        }
    }

    /** Runs {@code work} while holding this game's lock. The work must save before returning. */
    static <T> T withLock(String code, Supplier<T> work) {
        ReentrantLock lock = lockFor(code);
        lock.lock();
        try {
            return work.get();
        } finally {
            lock.unlock();
        }
    }
}
