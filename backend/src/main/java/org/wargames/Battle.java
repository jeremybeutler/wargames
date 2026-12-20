package org.wargames;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.IntSupplier;

/**
 * Battle dice. Each side, party or stronghold, rolls one die per army unit (a leader or bare
 * walls with no units left still roll one). The higher total wins the battle, and ties go to
 * the defender. The loser loses exactly one unit, or falls (a stronghold is captured) once its
 * units are gone. A party attacks at most once per turn.
 */
final class Battle {
    private Battle() {}

    /** How far (in % of map width) an ally can stand from a battle and still fall on the enemy's flank. */
    static final double FLANK_REACH = 3.0;

    /**
     * How the attacker fights, chosen for each attack. Every tactic changes one thing:
     * a charge hits harder but costs more if it fails; a flank needs an ally close by and takes a die
     * from the defender; a probe is cautious and costs nothing if it fails.
     */
    enum Tactic {
        ASSAULT("Assault", "Straight at them."),
        CHARGE("Charge", "+1 on every die, but a failed charge costs 1 more unit (never your last). Armies only: walls break charges."),
        FLANK("Flank", "An ally within reach strikes their side: the defender rolls one die fewer."),
        PROBE("Probe", "-1 on every die, but a failed probe costs nothing.");

        final String label;
        final String text;

        Tactic(String label, String text) {
            this.label = label;
            this.text = text;
        }

        String key() {
            return name().toLowerCase(java.util.Locale.ROOT);
        }

        /** The tactic named by {@code key}; an assault when none is named. */
        static Tactic of(String key) {
            if (key == null || key.isBlank()) return ASSAULT;
            for (Tactic tactic : values()) if (tactic.key().equalsIgnoreCase(key.trim())) return tactic;
            throw new IllegalArgumentException("No such tactic: " + key);
        }

        /** Added to every attacking die. */
        int attackBonus() {
            return this == CHARGE ? 1 : this == PROBE ? -1 : 0;
        }

        /** The defender's dice once the tactic has done its work: a flank takes one, never the last. */
        int defenseDice(int dice) {
            return this == FLANK ? Math.max(1, dice - 1) : dice;
        }

        /** A failed probe costs the attacker nothing. */
        boolean safeOnFail() {
            return this == PROBE;
        }

        /** Units a failed attack costs on top of the usual loss: a charge loses one more, if it can spare it. */
        int extraLossOnFail() {
            return this == CHARGE ? 1 : 0;
        }

        /** Why this tactic can't be used here, or null if it can. */
        String refusal(boolean againstWalls, boolean allyNear) {
            if (this == CHARGE && againstWalls) return "Walls break a charge: charge armies, not castles.";
            if (this == FLANK && !allyNear) return "A flank needs an ally's army within reach of the battle.";
            return null;
        }
    }

    record Result(List<Integer> attackerDice, List<Integer> defenderDice,
                  int attackerTotal, int defenderTotal) {
        boolean attackerWon() { return attackerTotal > defenderTotal; }
        int attackerLosses() { return attackerWon() ? 0 : 1; }
        int defenderLosses() { return attackerWon() ? 1 : 0; }
    }

    /** One die per unit; a leader standing alone still rolls one. */
    static int dice(GameSessionController.Party party) {
        return party.alive ? Math.max(1, party.units) : 0;
    }

    /** One die per garrison unit; empty walls still roll one. */
    static int dice(GameSessionController.Objective stronghold) {
        return Math.max(1, stronghold.units);
    }

    /**
     * Rolls a battle. Modifiers are added to every die of that side (e.g. an attack bonus,
     * or -1 for defending on volcanic ground). {@code d6} returns a die face from 1 to 6.
     */
    static Result roll(int attackDice, int attackModifier, int defenseDice, int defenseModifier,
                       IntSupplier d6) {
        List<Integer> attacker = rollDice(attackDice, attackModifier, d6);
        List<Integer> defender = rollDice(defenseDice, defenseModifier, d6);
        return new Result(attacker, defender, total(attacker), total(defender));
    }

    /**
     * The chance the attacker's total beats the defender's (ties go to the defender), estimated
     * by rolling the battle many times. Bots use it to judge their odds.
     */
    static double winChance(int attackDice, int attackModifier, int defenseDice, int defenseModifier,
                            java.util.Random random) {
        if (attackDice <= 0) return 0;
        if (defenseDice <= 0) return 1;
        int wins = 0;
        int trials = 600;
        for (int trial = 0; trial < trials; trial++) {
            int attack = 0;
            for (int die = 0; die < attackDice; die++) attack += random.nextInt(6) + 1 + attackModifier;
            int defense = 0;
            for (int die = 0; die < defenseDice; die++) defense += random.nextInt(6) + 1 + defenseModifier;
            if (attack > defense) wins++;
        }
        return wins / (double) trials;
    }

    private static int total(List<Integer> dice) {
        return dice.stream().mapToInt(Integer::intValue).sum();
    }

    private static List<Integer> rollDice(int count, int modifier, IntSupplier d6) {
        List<Integer> dice = new ArrayList<>();
        for (int index = 0; index < count; index++) dice.add(d6.getAsInt() + modifier);
        dice.sort(Comparator.reverseOrder());
        return dice;
    }
}
