package org.wargames;

import static org.wargames.VesperRules.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.wargames.VesperGame.RuleException;
import org.wargames.VesperState.Fleet;
import org.wargames.VesperState.Hint;
import org.wargames.VesperState.Order;
import org.wargames.VesperState.Pending;
import org.wargames.VesperState.War;

/**
 * Plays a side. It drafts several plans by rule of thumb, then plays each one forward on copies of the war
 * and keeps the plan that turns out best. Harder levels draft more plans and look further; none get bonuses.
 * The easiest level acts on its first draft and plays no tactics, so a new player has room to learn.
 */
final class VesperAi {
    private static final int[] DRAFTS = {1, 6, 14}, TRIALS = {0, 6, 12}, HORIZON = {0, 2, 3};
    private static final double[] NOISE = {16, 6, 6};
    private static final long BUDGET_NANOS = 900_000_000L, ADVICE_NANOS = 200_000_000L;

    private final VesperGame game;
    private final Random random;

    VesperAi(VesperGame game, Random random) {
        this.game = game;
        this.random = random;
    }

    List<Order> plan(War war, int side, int level) { return plan(war, side, level, BUDGET_NANOS); }

    /**
     * One good order for each fleet a side has yet to use. It is worked out from what that side can see:
     * hidden fleets stand where they were last seen, and secret orders, cards and supply are left out.
     */
    List<Hint> advise(War war, int side, boolean open) {
        List<Hint> hints = new ArrayList<>();
        if (war.winner >= 0 || war.side != side || war.pending != null || !war.choices.get(side).isEmpty() || war.dilemma[side] != 0
            || VesperGame.alive(war, side).stream().allMatch(l -> l.done)) return hints;
        War known = war.imagine();
        known.deck.forEach(List::clear);
        known.hand.get(1 - side).clear();
        if (!open) known.supply[1 - side] = 3;
        for (Fleet enemy : known.fleets) if (enemy.side != side && enemy.units > 0) {
            Fleet real = war.fleets.get(enemy.id);
            enemy.stance = "hold";
            if (open || VesperGame.seesFleet(war, side, real)) continue;
            enemy.world = real.seenWorld;
            enemy.units = Math.max(1, real.seenUnits);
        }
        for (Order order : plan(known, side, 1, ADVICE_NANOS)) {
            Fleet fleet = known.fleets.get(order.fleet);
            Hint hint = new Hint();
            hint.fleet = order.fleet;
            hint.world = order.world;
            hint.kind = "move".equals(order.kind) && known.owner[order.world] != side ? "attack" : order.kind;
            if ("attack".equals(hint.kind)) hint.card = card(known, fleet, order.world);
            // Two fleets on one world need only one of them to fortify it.
            if ("dig".equals(hint.kind) && known.forts.contains(fleet.world)) {
                if (VesperGame.musterSize(known, fleet) <= 0 || known.supply[side] < VesperGame.musterCost(known)) continue;
                hint.kind = "muster";
            }
            hints.add(hint);
        }
        return hints;
    }

    private List<Order> plan(War war, int side, int level, long budget) {
        // In some openings secure a depot and stage the flagship rather than always
        // exposing Morrow at Hollowmere. Keep that intent across all candidate plans.
        boolean stageFlagship = war.round == 1 && side == UNLIT && random.nextInt(3) == 0;
        if (level == 0) return draft(war, side, NOISE[0], stageFlagship);
        VesperGame imagined = new VesperGame(random);
        List<Order> best = null;
        double bestScore = -1e9;
        long deadline = System.nanoTime() + budget;
        for (int i = 0; i < DRAFTS[level] && (best == null || System.nanoTime() < deadline); i++) {
            List<Order> plan = draft(war, side, i == 0 ? 0 : NOISE[level] * (1 + i % 3), stageFlagship);
            double score = 0;
            int trials = 0;
            for (; trials < TRIALS[level] && (trials == 0 || System.nanoTime() < deadline); trials++) {
                War future = war.imagine();
                // The plan may be for this side's next phase; the other side acts first then.
                if (future.side != side) {
                    phase(imagined, future, future.side, null);
                }
                phase(imagined, future, side, plan);
                for (int turn = 0; turn < HORIZON[level] * 2 - 1 && future.winner < 0; turn++) phase(imagined, future, future.side, null);
                score += value(future, side);
            }
            score /= trials;
            if (score > bestScore) {
                bestScore = score;
                best = plan;
            }
        }
        return best;
    }

    /** Plays one whole phase in an imagined war. */
    private void phase(VesperGame rules, War war, int side, List<Order> plan) {
        if (war.winner >= 0) return;
        choose(rules, war, side);
        for (Order order : plan == null ? draft(war, side, 5, false) : plan) {
            if (war.winner >= 0) return;
            carryOut(rules, war, order, true);
        }
        standingOrders(war, side);
        if (war.winner < 0) rules.endPhase(war);
    }

    /** Plays the side's real phase, following plans already shown to the other side. */
    void play(War war, int side, List<Order> plan, int level) {
        choose(game, war, side);
        for (Order order : plan) {
            if (war.winner >= 0) return;
            carryOut(game, war, order, level > 0);
        }
        // A fleet whose order came to nothing still gets one.
        for (Fleet l : VesperGame.alive(war, side)) if (war.winner < 0 && !l.done) carryOut(game, war, new Order(l.id, "dig", l.world, l.world), false);
        standingOrders(war, side);
    }

    private void choose(VesperGame rules, War war, int side) {
        List<Integer> doctrines = war.choices.get(side);
        if (!doctrines.isEmpty()) {
            int[] taste = side == UNLIT ? new int[] {SIEGE, VETERANS, COORDINATED, HOSPITALS, SHIELDS, LOGISTICS}
                : new int[] {SHIELDS, HOSPITALS, COORDINATED, VETERANS, LOGISTICS, SIEGE};
            for (int want : taste) if (doctrines.contains(want)) {
                rules.adopt(war, side, want);
                break;
            }
        }
        if (war.dilemma[side] != 0) {
            boolean first = VesperGame.dilemma(war, side).options().get(0).allowed();
            boolean spare = side == VIGIL && war.dilemma[side] == 12 && war.lamps == LAMPS;
            rules.decide(war, side, first && !spare ? 0 : 1);
        }
    }

    private void carryOut(VesperGame rules, War war, Order order, boolean clever) {
        Fleet fleet = war.fleets.get(order.fleet);
        if (fleet.units <= 0 || fleet.done || fleet.side != war.side || war.winner >= 0) return;
        try {
            boolean here = order.world == fleet.world;
            if ("muster".equals(order.kind) && VesperGame.musterSize(war, fleet) > 0 && war.supply[fleet.side] >= VesperGame.musterCost(war)) {
                rules.muster(war, fleet);
            } else if ("move".equals(order.kind) && !here && VesperGame.reachable(war, fleet).contains(order.world)) {
                if (war.owner[order.world] == fleet.side) rules.move(war, fleet, order.world);
                else {
                    fight(rules, war, fleet, order.world, clever);
                }
            } else if (VesperGame.musterSize(war, fleet) >= 2 && war.supply[fleet.side] >= VesperGame.musterCost(war)) rules.muster(war, fleet);
            else rules.dig(war, fleet);
        } catch (RuleException stale) {
            if (!fleet.done && war.pending == null && war.winner < 0) rules.dig(war, fleet);
        }
    }

    private void fight(VesperGame rules, War war, Fleet fleet, int world, boolean clever) {
        int side = fleet.side, card = clever ? card(war, fleet, world) : -1, best = withCard(war, fleet, world, card);
        boolean vital = vital(war, side, world);
        boolean command = fleet.id == MORROW && !war.commandUsed && best < 75 && (world == VESPER || GATES.contains(world) && best < 50);
        boolean painless = war.hush + 2 != 6 && war.hush + 2 != HUSH_MAX;
        boolean gift = side == UNLIT && war.hush < HUSH_MAX && !command
            && (world == VESPER && best < 80 || vital && best < 60 && (painless || war.round > 9));
        rules.attack(war, fleet, world, card, gift, command);
        rules.resolve(war, clever ? decision(war, war.pending) : "steady");
    }

    private static boolean vital(War war, int side, int world) {
        return world == VESPER || GATES.contains(world) || !VesperGame.at(war, world, 1 - side).isEmpty();
    }

    private static int withCard(War war, Fleet fleet, int world, int card) {
        int odds = VesperGame.matchup(war, fleet, world, card, false, false).odds();
        // A screen does not change the odds. It is worth playing only when they are poor.
        return card == SCREEN && odds < 45 ? odds + 6 : odds;
    }

    /** The tactic worth playing in this attack, or -1. */
    private static int card(War war, Fleet fleet, int world) {
        int side = fleet.side, card = -1, best = withCard(war, fleet, world, -1);
        if (best < (vital(war, side, world) ? 86 : 72)) for (int option : war.hand.get(side)) {
            if (TACTICS.get(option).cost() > war.supply[side]) continue;
            if (option == BOARDING && fleet.units <= 2) continue;
            int odds = withCard(war, fleet, world, option);
            if (odds > best + 4) {
                best = odds;
                card = option;
            }
        }
        return card;
    }

    /** What the AI does after the opening volley. */
    static String decision(War war, Pending p) {
        Fleet fleet = war.fleets.get(p.fleet);
        int lead = p.attack + p.attackDie - p.defence - p.defenceDie;
        int steady = VesperGame.oddsAfterVolley(lead), press = VesperGame.oddsAfterVolley(lead + VesperGame.pressBonus(p.fleet));
        boolean last = p.world == VESPER && war.round >= ROUNDS - 1;
        double loss = fleet.units <= 2 || fleet.id == MORROW && fleet.units <= 3 ? 60 : 13;
        double prize = p.world == VESPER ? 70 : GATES.contains(p.world) ? 50 : 34;
        double hold = steady / 100.0 * prize - (100 - steady) / 100.0 * loss;
        double push = press / 100.0 * prize - (100 - press) / 100.0 * loss * (p.card == SCREEN ? 1 : 2.2);
        if (!last && p.fleet != HARROW && p.card != SCREEN && Math.max(hold, push) < 0) return "withdraw";
        return push > hold ? "press" : "steady";
    }

    private static void standingOrders(War war, int side) {
        for (Fleet l : VesperGame.alive(war, side)) {
            int worst = 0;
            l.stance = "hold";
            for (Fleet enemy : VesperGame.alive(war, 1 - side)) {
                if (VesperGame.distance(enemy.world, l.world) > 2) continue;
                worst = Math.max(worst, VesperGame.matchup(war, enemy, l.world, -1, false, false).odds());
            }
            boolean mustHold = l.world == VESPER || GATES.contains(l.world);
            if (l.units <= 2 && worst > 45 && l.world != VESPER) l.stance = "elastic";
            else if (worst > 30 && worst < 85 && l.units >= (mustHold ? 3 : 4)) l.stance = "counter";
        }
    }

    private List<Order> draft(War war, int side, double noise, boolean stageFlagship) {
        List<Order> orders = new ArrayList<>();
        List<Integer> taken = new ArrayList<>();
        Fleet flag = war.fleets.get(MORROW);
        int gates = VesperGame.gates(war), supply = war.supply[side];
        boolean near = war.round >= VEIL_ROUND;
        for (Fleet l : VesperGame.alive(war, side)) {
            if (l.done && war.side == side) {
                taken.add(l.world);
                continue;
            }
            Order best = new Order(l.id, "dig", l.world, l.world);
            double score = (l.world == VESPER ? 16 : GATES.contains(l.world) ? 9 : 1) + random.nextDouble() * noise;
            int size = VesperGame.musterSize(war, l);
            if (size > 0 && supply >= VesperGame.musterCost(war)) {
                double muster = size * (l.units <= 2 ? 22 : l.units <= 3 ? 13 : 5) + random.nextDouble() * noise;
                if (muster > score) {
                    score = muster;
                    best = new Order(l.id, "muster", l.world, l.world);
                }
            }
            for (int w : VesperGame.reachable(war, l)) {
                double v = random.nextDouble() * noise;
                boolean gate = GATES.contains(w);
                int friends = VesperGame.at(war, w, side).size();
                if (war.owner[w] == side) {
                    int goal = side == UNLIT ? VESPER : flag.world;
                    v += 6 * (VesperGame.distance(l.world, goal) - VesperGame.distance(w, goal)) - 5 * friends;
                    if (side == VIGIL && w == VESPER && near && gates >= 1 && friends == 0) v += 24;
                    if (side == VIGIL && gate && friends == 0 && !GATES.contains(l.world) && l.world != VESPER) v += 12;
                    if (side == UNLIT && gate && gates >= GATES_NEEDED && friends == 0) v += 10;
                } else {
                    int odds = VesperGame.matchup(war, l, w, -1, false, false).odds();
                    Fleet guard = VesperGame.at(war, w, 1 - side).stream().findFirst().orElse(null);
                    v += 6 + odds * 0.3;
                    if (DEPOTS.contains(w)) v += 7;
                    if (stageFlagship && l.id == MORROW && !gate) v += 27;
                    if (stageFlagship && DEPOTS.contains(w) && !gate) v += 10;
                    if (war.bounty[side] == w) v += 8;
                    if (gate) v += side == UNLIT ? 20 : 16;
                    if (guard != null) v += guard.units <= 2 ? 14 : 5;
                    if (side == UNLIT) v += 7 * (VesperGame.distance(l.world, VESPER) - VesperGame.distance(w, VESPER));
                    if (w == VESPER) v += 55;
                    if (guard == flag) v += 14 + (flag.units <= 3 ? 16 : 0);
                    if (odds < 25) v -= 22;
                    if (l.units <= 2 && odds < 70) v -= 18;
                }
                // Leaving a gate or Vesper open is how wars are lost.
                if (l.world == VESPER && side == VIGIL && near && gates >= 1 && VesperGame.at(war, VESPER, side).size() == 1) v -= 26;
                else if (GATES.contains(l.world) && w != VESPER && VesperGame.at(war, l.world, side).size() == 1) v -= 9;
                if (w != VESPER && taken.contains(w)) v -= 20;
                if (v > score) {
                    score = v;
                    best = new Order(l.id, "move", w, l.world);
                }
            }
            if ("muster".equals(best.kind)) supply -= VesperGame.musterCost(war);
            taken.add(best.world);
            orders.add(best);
        }
        return orders;
    }

    /** How a war looks to a side: positive is good. */
    static double value(War war, int side) {
        if (war.winner >= 0) return war.winner == side ? 1000 : -1000;
        int gates = VesperGame.gates(war);
        double unlit = (LAMPS - war.lamps) * (26 + 2 * war.round) + Math.min(2, gates) * 24 + Math.max(0, gates - 2) * 7
            - war.round * 6 + (war.fleets.get(MORROW).units - 4) * 5 - war.hush;
        for (Fleet l : war.fleets) if (l.units > 0) unlit += (l.side == UNLIT ? 1 : -1) * (6 + l.units * 4.5);
        for (int w = 0; w < war.owner.length; w++) if (war.owner[w] >= 0) {
            unlit += (war.owner[w] == UNLIT ? 1 : -1) * (DEPOTS.contains(w) ? 6 : 2);
        }
        unlit += (war.supply[0] - war.supply[1]) * 1.2;
        return side == UNLIT ? unlit : -unlit;
    }
}
