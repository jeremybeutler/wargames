package org.wargames;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.IntSupplier;

/**
 * Battle dice for both campaigns. New games fight Risk-style battles (see {@link #clash}): highest
 * die against highest, over as many clashes as the attacker presses for.
 *
 * <p>Games started before that keep the rule they began with. Each side, party or stronghold, rolls
 * one die per army unit (a leader or bare walls with no units left still roll one). The higher total
 * wins the battle, and ties go to the defender. The loser loses exactly one unit, or falls (a
 * stronghold is captured) once its units are gone. A party attacks at most once per turn.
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
        ASSAULT("Assault", "Straight at them.", "Straight at them."),
        CHARGE("Charge", "+1 on every die, but a failed charge costs 1 more unit (never your last). Armies only: walls break charges.",
            "+1 on the highest die, but a clash that goes against you costs 1 more unit"),
        FLANK("Flank", "An ally within reach strikes their side: the defender rolls one die fewer.",
            "an ally strikes their side: 1 extra die, keep the best three"),
        PROBE("Probe", "-1 on every die, but a failed probe costs nothing.",
            "one clash with one die, which costs nothing if it fails");

        final String label;
        final String text;
        /** The same tactic in a Risk-style battle, where it lasts the whole attack. */
        final String riskText;

        Tactic(String label, String text, String riskText) {
            this.label = label;
            this.text = text;
            this.riskText = riskText;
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

        /** Risk-style battles: on the highest die. */
        int riskBonus() {
            return this == CHARGE ? 1 : 0;
        }

        /** Risk-style battles: dice rolled on top. */
        int riskExtra() {
            return this == FLANK ? 1 : 0;
        }

        /** Risk-style battles: the most dice this tactic rolls, before extras. */
        int riskLimit() {
            return this == PROBE ? 1 : MAX_ATTACK;
        }

        /** Risk-style battles: whether the attack can go on after its first clash. */
        boolean pressable() {
            return this != PROBE;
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

    // ------------------------------------------------------------------ Risk-style battles

    static final int MAX_ATTACK = 3;
    static final int MAX_DEFENSE = 2;
    /** Bonuses go on the highest die and never add up to more than this, either way. */
    static final int MAX_BONUS = 2;

    /**
     * What one side brings to a clash, besides its units.
     *
     * @param bonus   added to the highest die, capped at {@link #MAX_BONUS} either way
     * @param extra   dice rolled on top of one per unit; only the best are kept
     * @param limit   the most dice one per unit can give (a probe rolls 1)
     * @param toll    units the <em>enemy</em> loses on top when a clash goes this side's way; never the last step
     * @param backing allies' units standing alongside: they add dice, but take no losses
     * @param safe    losses don't count (a probe)
     * @param ward    the first clash that goes against this side costs nothing
     * @param spared  the leader can't fall in a follow-up clash: the attack ends when their last unit is gone
     */
    record Side(int bonus, int extra, int limit, int toll, int backing, boolean safe, boolean ward, boolean spared) {
        static final Side PLAIN = new Side(0, 0, MAX_ATTACK, 0, 0, false, false, false);

        int cappedBonus() {
            return Math.max(-MAX_BONUS, Math.min(MAX_BONUS, bonus));
        }

        Side warded(boolean still) {
            return ward == still ? this : new Side(bonus, extra, limit, toll, backing, safe, still, spared);
        }
    }

    /** Dice rolled, and how many of the best are kept. */
    record Pool(int roll, int keep) {}

    static Pool attackPool(int units, Side side) {
        return pool(units, MAX_ATTACK, side);
    }

    static Pool defensePool(int units, Side side) {
        return pool(units, MAX_DEFENSE, side);
    }

    private static Pool pool(int units, int max, Side side) {
        int roll = Math.min(Math.min(max, side.limit()), Math.max(1, units + side.backing())) + side.extra();
        return new Pool(roll, Math.min(max, roll));
    }

    /**
     * One clash, as every screen shows it. Dice are highest first and as rolled; the first
     * {@code kept} of each side count, with the bonus on the first. Losses are in units.
     */
    public record Clash(List<Integer> attackerDice, List<Integer> defenderDice, int attackerKept, int defenderKept,
                        int attackerBonus, int defenderBonus, int attackerLosses, int defenderLosses,
                        int attackerUnits, int defenderUnits, boolean attackerFell, boolean defenderFell,
                        boolean broken, String warded) {
        /** The dice that counted, for the event log: "6(+1)-3 vs. 5-4". */
        String text() {
            return faces(attackerDice, attackerKept, attackerBonus) + " vs. " + faces(defenderDice, defenderKept, defenderBonus);
        }

        private static String faces(List<Integer> dice, int kept, int bonus) {
            StringBuilder text = new StringBuilder();
            for (int index = 0; index < kept; index++) {
                if (index > 0) text.append('-');
                text.append(dice.get(index));
                if (index == 0 && bonus != 0) text.append(bonus > 0 ? "(+" : "(−").append(Math.abs(bonus)).append(')');
            }
            return text.toString();
        }
    }

    static final String ATTACKER = "attacker";
    static final String DEFENDER = "defender";

    /**
     * Rolls one clash. The attacker rolls up to three dice and the defender up to two, one per unit
     * (none still rolls one). Highest meets highest, then second meets second. Ties go to the
     * defender, and each pair costs its loser one unit. A side falls (a stronghold is captured) only
     * by losing a pair in a clash it started with no units.
     */
    static Clash clash(int attackUnits, int defenseUnits, Side attack, Side defense, IntSupplier d6) {
        Pool a = attackPool(attackUnits, attack);
        Pool d = defensePool(defenseUnits, defense);
        List<Integer> attackDice = rollDice(a.roll(), 0, d6);
        List<Integer> defenseDice = rollDice(d.roll(), 0, d6);
        int pairs = Math.min(a.keep(), d.keep());
        int won = pairsWon(attackDice, defenseDice, pairs, attack.cappedBonus(), defense.cappedBonus());
        Outcome end = settle(attackUnits, defenseUnits, pairs - won, won, attack, defense);
        return new Clash(attackDice, defenseDice, a.keep(), d.keep(), attack.cappedBonus(), defense.cappedBonus(),
            attackUnits - end.attack(), defenseUnits - end.defense(), end.attack(), end.defense(),
            end.attackerFell(), end.defenderFell(), end.broken(), end.warded());
    }

    private static int pairsWon(List<Integer> attack, List<Integer> defense, int pairs, int attackBonus, int defenseBonus) {
        int won = 0;
        for (int index = 0; index < pairs; index++) {
            if (attack.get(index) + (index == 0 ? attackBonus : 0) > defense.get(index) + (index == 0 ? defenseBonus : 0)) won++;
        }
        return won;
    }

    private record Outcome(int attack, int defense, boolean attackerFell, boolean defenderFell, boolean broken, String warded) {}

    /** What a clash leaves behind, given how many pairs each side lost. */
    private static Outcome settle(int attack, int defense, int attackerPairs, int defenderPairs, Side attackSide, Side defenseSide) {
        boolean broken = attackerPairs > defenderPairs;
        boolean pushed = defenderPairs > attackerPairs;
        boolean attackerWard = broken && attackSide.ward() && !attackSide.safe();
        boolean defenderWard = pushed && defenseSide.ward();
        boolean attackerSafe = attackSide.safe() || attackerWard;
        boolean defenderSafe = defenseSide.safe() || defenderWard;
        boolean attackerFell = !attackerSafe && attack == 0 && attackerPairs > 0;
        // Ties go to the defender here too: two leaders standing alone never strike each other down.
        boolean defenderFell = !defenderSafe && defense == 0 && defenderPairs > 0 && !attackerFell;
        return new Outcome(
            attackerSafe ? attack : Math.max(0, attack - attackerPairs - (broken ? defenseSide.toll() : 0)),
            defenderSafe ? defense : Math.max(0, defense - defenderPairs - (pushed ? attackSide.toll() : 0)),
            attackerFell, defenderFell, broken, attackerWard ? ATTACKER : defenderWard ? DEFENDER : null);
    }

    /** Whether an attack is over after this clash: it was broken, someone fell, or a spared leader stands alone. */
    static boolean ends(Clash clash, Side attack, Side defense) {
        return ends(clash.attackerUnits(), clash.defenderUnits(), clash.broken() || clash.attackerFell() || clash.defenderFell(),
            attack, defense);
    }

    private static boolean ends(int attack, int defense, boolean decided, Side attackSide, Side defenseSide) {
        return decided || (attackSide.spared() && attack == 0) || (defenseSide.spared() && defense == 0);
    }

    /**
     * An attack still going on: after each clash the attacker may press it or stop. Saved with the
     * game, so it survives a reload. Bonuses and the tactic last until it ends.
     */
    public static class Attack {
        public String attackerId;
        public String targetId;
        public Tactic tactic = Tactic.ASSAULT;
        /** Steps lost so far; a fallen leader or a captured stronghold counts as one. */
        public int attackerLost;
        public int defenderLost;

        public Attack() {}

        Attack(String attackerId, String targetId, Tactic tactic) {
            this.attackerId = attackerId;
            this.targetId = targetId;
            this.tactic = tactic;
        }

        void count(Clash clash) {
            attackerLost += clash.attackerLosses() + (clash.attackerFell() ? 1 : 0);
            defenderLost += clash.defenderLosses() + (clash.defenderFell() ? 1 : 0);
        }
    }

    /**
     * The exact chances of an attack pressed as far as it will go.
     *
     * @param win  the target falls; or, if a follow-up clash can't fell it, is left without a unit
     * @param hold the next clash does not go against the attacker
     */
    record Odds(double win, double fall, double hold, double attackerLost, double defenderLost) {
        /** The defender's share of all expected losses: above a half, the attack costs them more. */
        double trade() {
            double all = attackerLost + defenderLost;
            return all == 0 ? 0 : defenderLost / all;
        }
    }

    /** An attack as a button shows it: dice as [rolled, kept] and chances in percent. */
    public record Forecast(int[] attackDice, int[] defenseDice, long win, long hold) {}

    static Forecast forecast(int attackUnits, int defenseUnits, Side attack, Side defense, Tactic tactic) {
        Pool a = attackPool(attackUnits, attack);
        Pool d = defensePool(defenseUnits, defense);
        Odds odds = odds(attackUnits, defenseUnits, attack, defense, tactic.pressable());
        return new Forecast(new int[] {a.roll(), a.keep()}, new int[] {d.roll(), d.keep()},
            Math.round(100 * odds.win()), Math.round(100 * odds.hold()));
    }

    static Odds odds(int attackUnits, int defenseUnits, Side attack, Side defense, boolean pressed) {
        Odds whole = walk(attackUnits, defenseUnits, attack, defense, pressed, new java.util.HashMap<>());
        double[] first = clashOdds(attackUnits, defenseUnits, attack, defense);
        double broken = 0;
        for (int won = 0; won < first.length; won++) if (first.length - 1 - won > won) broken += first[won];
        return new Odds(whole.win(), whole.fall(), 1 - broken, whole.attackerLost(), whole.defenderLost());
    }

    private record Standing(int attack, int defense, boolean attackWard, boolean defenseWard) {}

    private static Odds walk(int attack, int defense, Side attackSide, Side defenseSide, boolean pressed, Map<Standing, Odds> known) {
        Standing here = new Standing(attack, defense, attackSide.ward(), defenseSide.ward());
        Odds before = known.get(here);
        if (before != null) return before;
        double win = 0;
        double fall = 0;
        double attackerLost = 0;
        double defenderLost = 0;
        double[] chances = clashOdds(attack, defense, attackSide, defenseSide);
        int pairs = chances.length - 1;
        for (int won = 0; won <= pairs; won++) {
            double chance = chances[won];
            if (chance == 0) continue;
            Outcome end = settle(attack, defense, pairs - won, won, attackSide, defenseSide);
            attackerLost += chance * (attack - end.attack() + (end.attackerFell() ? 1 : 0));
            defenderLost += chance * (defense - end.defense() + (end.defenderFell() ? 1 : 0));
            if (end.defenderFell() || (defenseSide.spared() && defense > 0 && end.defense() == 0)) win += chance;
            if (end.attackerFell()) fall += chance;
            if (!pressed || ends(end.attack(), end.defense(), end.broken() || end.attackerFell() || end.defenderFell(),
                attackSide, defenseSide)) continue;
            // Every clash that isn't broken costs the defender a unit or its ward, so this comes to an end.
            Odds rest = walk(end.attack(), end.defense(), attackSide.warded(attackSide.ward() && !ATTACKER.equals(end.warded())),
                defenseSide.warded(defenseSide.ward() && !DEFENDER.equals(end.warded())), true, known);
            win += chance * rest.win();
            fall += chance * rest.fall();
            attackerLost += chance * rest.attackerLost();
            defenderLost += chance * rest.defenderLost();
        }
        Odds odds = new Odds(win, fall, 0, attackerLost, defenderLost);
        known.put(here, odds);
        return odds;
    }

    /** The chance that the defender has each number of units after one clash; what is missing from 1 is its fall. */
    static double[] defenderAfter(int attackUnits, int defenseUnits, Side attack, Side defense) {
        double[] left = new double[defenseUnits + 1];
        double[] chances = clashOdds(attackUnits, defenseUnits, attack, defense);
        for (int won = 0; won < chances.length; won++) {
            Outcome end = settle(attackUnits, defenseUnits, chances.length - 1 - won, won, attack, defense);
            if (!end.defenderFell()) left[end.defense()] += chances[won];
        }
        return left;
    }

    private record Meeting(Pool attack, int attackBonus, Pool defense, int defenseBonus) {}

    private static final Map<Meeting, double[]> MEETINGS = new ConcurrentHashMap<>();
    private static final Map<Pool, Map<List<Integer>, Double>> LINES = new ConcurrentHashMap<>();

    /** The chance that the attacker wins 0, 1 or 2 of the pairs in one clash. */
    static double[] clashOdds(int attackUnits, int defenseUnits, Side attack, Side defense) {
        Meeting meeting = new Meeting(attackPool(attackUnits, attack), attack.cappedBonus(),
            defensePool(defenseUnits, defense), defense.cappedBonus());
        return MEETINGS.computeIfAbsent(meeting, m -> {
            int pairs = Math.min(m.attack().keep(), m.defense().keep());
            double[] chances = new double[pairs + 1];
            lines(m.attack()).forEach((mine, p) -> lines(m.defense()).forEach((theirs, q) ->
                chances[pairsWon(mine, theirs, pairs, m.attackBonus(), m.defenseBonus())] += p * q));
            return chances;
        });
    }

    /** Every set of kept dice a pool can roll, highest first, with its chance. */
    private static Map<List<Integer>, Double> lines(Pool pool) {
        return LINES.computeIfAbsent(pool, p -> {
            Map<List<Integer>, Double> lines = Map.of(List.of(), 1.0);
            for (int die = 0; die < p.roll(); die++) {
                Map<List<Integer>, Double> next = new java.util.HashMap<>();
                lines.forEach((kept, chance) -> {
                    for (int face = 1; face <= 6; face++) {
                        List<Integer> more = new ArrayList<>(kept);
                        more.add(face);
                        more.sort(Comparator.reverseOrder());
                        next.merge(List.copyOf(more.subList(0, Math.min(p.keep(), more.size()))), chance / 6, Double::sum);
                    }
                });
                lines = next;
            }
            return lines;
        });
    }

    // ------------------------------------------------------------------ battles in older games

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
