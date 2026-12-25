package org.wargames;

/**
 * How armies and garrisons come back, in both campaigns. New games start with bigger armies, an army
 * that ends its turn at a friendly castle without attacking regroups, and whoever captures a castle may
 * leave units to hold it. Games from before this ({@code replenish} is false) keep their numbers.
 */
final class Reinforcements {
    private Reinforcements() {}

    /** Units an army wins back by regrouping, never above the number it started the game with. */
    static final int REGROUP = 2;
    /** War of the Ring garrisons win back a unit every this many rounds. (Iron Throne castles muster by turns held.) */
    static final int GARRISON_ROUNDS = 2;

    static int regroup(int units, int startingUnits) {
        return Math.max(0, Math.min(REGROUP, startingUnits - units));
    }

    /** What a bot leaves in a castle it has just taken: a third of its army, at most 2. */
    static int botLeaves(int units) {
        return Math.min(2, units / 3);
    }

    /** A castle just captured, where its captor may still leave units this turn. */
    public static class Hold {
        public String holderId;
        public String castleId;

        public Hold() {}

        Hold(String holderId, String castleId) {
            this.holderId = holderId;
            this.castleId = castleId;
        }
    }

    /** What the captor's screen needs: the castle, and how many units it could leave there. */
    record HoldView(String castleId, String castle, int units) {}
}
