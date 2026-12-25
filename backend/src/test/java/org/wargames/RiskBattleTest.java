package org.wargames;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Random;
import java.util.function.IntSupplier;
import org.junit.jupiter.api.Test;
import org.wargames.Battle.Clash;
import org.wargames.Battle.Side;

/** The Risk-style dice both campaigns share. */
class RiskBattleTest {
    private static final Side PLAIN = Side.PLAIN;

    /** Dice that fall as told, the attacker's first. */
    static IntSupplier dice(int... faces) {
        int[] next = {0};
        return () -> faces[next[0]++];
    }

    private static Side side(int bonus, int extra, int toll) {
        return new Side(bonus, extra, Battle.MAX_ATTACK, toll, 0, false, false, false);
    }

    private static Side warded() {
        return new Side(0, 0, Battle.MAX_ATTACK, 0, 0, false, true, false);
    }

    private static Side spared() {
        return new Side(0, 0, Battle.MAX_ATTACK, 0, 0, false, false, true);
    }

    @Test
    void highestMeetsHighestAndTiesGoToTheDefender() {
        Clash clash = Battle.clash(5, 4, PLAIN, PLAIN, dice(2, 6, 4, 4, 5));
        assertEquals(List.of(6, 4, 2), clash.attackerDice());
        assertEquals(List.of(5, 4), clash.defenderDice());
        assertEquals(4, clash.attackerUnits());
        assertEquals(3, clash.defenderUnits());
        assertFalse(clash.broken(), "an even split lets the attacker press on");
        assertEquals("6-4-2 vs. 5-4", clash.text());
    }

    @Test
    void onlyTheHighestDieGetsTheBonusAndItIsCapped() {
        Clash clash = Battle.clash(3, 2, side(5, 0, 0), side(-1, 0, 0), dice(4, 3, 3, 6, 3));
        assertEquals(2, clash.attackerBonus());
        assertEquals(1, clash.attackerLosses(), "3 against 3 is still a tie");
        assertEquals(1, clash.defenderLosses(), "4+2 beats 6-1");
        assertEquals("4(+2)-3-3 vs. 6(−1)-3", clash.text());
    }

    @Test
    void extraDiceAreRolledButOnlyTheBestAreKept() {
        Clash clash = Battle.clash(1, 1, side(0, 3, 0), side(0, 2, 0), dice(1, 2, 5, 3, 6, 4, 1));
        assertEquals(List.of(5, 3, 2, 1), clash.attackerDice());
        assertEquals(3, clash.attackerKept());
        assertEquals(List.of(6, 4, 1), clash.defenderDice());
        assertEquals(2, clash.defenderKept());
        assertTrue(clash.broken());
    }

    @Test
    void aSideFallsOnlyInAClashItStartedWithNoUnits() {
        Clash last = Battle.clash(3, 1, PLAIN, PLAIN, dice(6, 6, 6, 1));
        assertEquals(0, last.defenderUnits());
        assertFalse(last.defenderFell());
        assertTrue(Battle.clash(3, 0, PLAIN, PLAIN, dice(6, 6, 6, 1)).defenderFell());
        assertTrue(Battle.clash(0, 2, PLAIN, PLAIN, dice(1, 6, 6)).attackerFell());
    }

    @Test
    void theTollIsExtraButNeverTheLastStep() {
        assertEquals(1, Battle.clash(4, 2, PLAIN, side(0, 0, 1), dice(1, 1, 1, 6, 6)).attackerUnits());
        Clash spent = Battle.clash(1, 1, PLAIN, side(0, 0, 1), dice(1, 6));
        assertEquals(0, spent.attackerUnits());
        assertFalse(spent.attackerFell());
    }

    @Test
    void aWardMakesOneLostClashFreeAndAProbeCostsNothing() {
        Clash warded = Battle.clash(3, 2, PLAIN, warded(), dice(6, 6, 6, 1, 1));
        assertEquals(2, warded.defenderUnits());
        assertEquals(Battle.DEFENDER, warded.warded());
        assertNull(Battle.clash(3, 2, PLAIN, warded(), dice(6, 1, 1, 5, 5)).warded(), "an even split doesn't spend it");

        Side probe = new Side(0, 0, 1, 0, 0, true, false, false);
        Clash failed = Battle.clash(0, 2, probe, PLAIN, dice(1, 6, 6));
        assertFalse(failed.attackerFell());
        assertEquals(1, failed.attackerDice().size());
    }

    @Test
    void alliesStandingAlongsideAddDiceButTakeNoLosses() {
        Side backed = new Side(0, 1, Battle.MAX_ATTACK, 0, 4, false, false, false);
        Clash clash = Battle.clash(3, 0, PLAIN, backed, dice(6, 6, 6, 1, 1, 1));
        assertEquals(3, clash.defenderDice().size());
        assertTrue(clash.defenderFell());
    }

    @Test
    void anAttackEndsWhenItIsBrokenOrASparedLeaderStandsAlone() {
        assertTrue(Battle.ends(Battle.clash(3, 2, PLAIN, PLAIN, dice(1, 1, 1, 6, 6)), PLAIN, PLAIN));
        assertFalse(Battle.ends(Battle.clash(3, 2, PLAIN, PLAIN, dice(6, 6, 1, 1, 1)), PLAIN, PLAIN));
        assertTrue(Battle.ends(Battle.clash(3, 2, PLAIN, spared(), dice(6, 6, 1, 1, 1)), PLAIN, spared()));
        assertTrue(Battle.ends(Battle.clash(1, 1, spared(), PLAIN, dice(1, 6)), spared(), PLAIN));
    }

    @Test
    void oneClashMatchesThePublishedRiskOdds() {
        assertArrayEquals(new double[] {2275 / 7776.0, 2611 / 7776.0, 2890 / 7776.0},
            Battle.clashOdds(3, 2, PLAIN, PLAIN), 1e-12);
        assertArrayEquals(new double[] {21 / 36.0, 15 / 36.0}, Battle.clashOdds(1, 1, PLAIN, PLAIN), 1e-12);
        assertArrayEquals(new double[] {441 / 1296.0, 855 / 1296.0}, Battle.clashOdds(3, 1, PLAIN, PLAIN), 1e-12);
    }

    /** The same figures the approved preview shows (docs/previews/risk-rules.js). */
    @Test
    void aWholeAttackMatchesThePreview() {
        assertEquals(0.36, Battle.odds(3, 2, PLAIN, PLAIN, true).win(), 0.005);
        assertEquals(0, Battle.odds(3, 2, PLAIN, spared(), true).fall(), 1e-12);
    }

    @Test
    void theOddsAgreeWithRollingTheAttack() {
        Side[][] matches = {{PLAIN, PLAIN}, {side(1, 1, 1), side(-1, 0, 1)}, {side(2, 3, 0), warded()}, {spared(), PLAIN},
            {PLAIN, spared()}, {side(0, 3, 1), new Side(1, 1, 3, 0, 2, false, false, false)}};
        Random random = new Random(7);
        for (Side[] match : matches) {
            for (int[] units : new int[][] {{3, 2}, {5, 4}, {1, 1}, {0, 0}, {4, 0}}) {
                Battle.Odds odds = Battle.odds(units[0], units[1], match[0], match[1], true);
                int trials = 20000;
                double wins = 0;
                double falls = 0;
                double attackerLost = 0;
                double defenderLost = 0;
                for (int trial = 0; trial < trials; trial++) {
                    int a = units[0];
                    int d = units[1];
                    Side mine = match[0];
                    Side theirs = match[1];
                    while (true) {
                        Clash clash = Battle.clash(a, d, mine, theirs, () -> random.nextInt(6) + 1);
                        if (clash.defenderFell() || (theirs.spared() && d > 0 && clash.defenderUnits() == 0)) wins++;
                        if (clash.attackerFell()) falls++;
                        attackerLost += clash.attackerLosses() + (clash.attackerFell() ? 1 : 0);
                        defenderLost += clash.defenderLosses() + (clash.defenderFell() ? 1 : 0);
                        if (Battle.ends(clash, mine, theirs)) break;
                        if (Battle.DEFENDER.equals(clash.warded())) theirs = theirs.warded(false);
                        a = clash.attackerUnits();
                        d = clash.defenderUnits();
                    }
                }
                String name = units[0] + " against " + units[1];
                assertEquals(odds.win(), wins / trials, 0.015, name);
                assertEquals(odds.fall(), falls / trials, 0.015, name);
                assertEquals(odds.attackerLost(), attackerLost / trials, 0.04, name);
                assertEquals(odds.defenderLost(), defenderLost / trials, 0.05, name);
            }
        }
    }
}
