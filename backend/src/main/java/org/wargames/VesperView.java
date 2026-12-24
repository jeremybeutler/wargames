package org.wargames;

import static org.wargames.VesperRules.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.wargames.VesperState.Duel;
import org.wargames.VesperState.Fight;
import org.wargames.VesperState.Fleet;
import org.wargames.VesperState.Hint;
import org.wargames.VesperState.Order;
import org.wargames.VesperState.Pending;
import org.wargames.VesperState.Report;
import org.wargames.VesperState.Room;
import org.wargames.VesperState.War;

/** What one seat may see. Everything hidden is left out here, never merely hidden by the page. */
record VesperView(String code, String status, String seat, int side, boolean host, String hostName, int difficulty,
                  boolean solo, String chatMode, TurnClock.View clock, List<SeatView> seats, int round, int active,
                  boolean yours, int[] owner, List<FleetView> fleets, int supply, int income, int musterCost,
                  List<Integer> hand, List<Integer> doctrines, List<Integer> enemyDoctrines, List<Integer> choices,
                  VesperGame.Dilemma dilemma, int bounty, List<Integer> forts, List<Integer> supplied, int lamps, int hush,
                  int event, boolean commandUsed, boolean duel, int lanceDice, int flagDice, Duel duelResult, PendingView pending,
                  List<Order> plans, List<Hint> hints, int[] victories, int winner, String ending, List<Report> reports, List<String> events) {

    record SeatView(String id, String playerName, boolean ready, boolean covered) {}

    /** units is null when the fleet is out of sensor range; world is then where it was last seen. */
    record FleetView(int id, String key, int side, int world, Integer units, int max, boolean alive, boolean done,
                      boolean shaken, boolean seen, int seenRound, String stance, boolean mine, boolean unbroken, int muster,
                      List<TargetView> targets) {}

    /** cards: what each tactic in hand would change. */
    record TargetView(int world, boolean attack, int attackTotal, int defenceTotal, Map<String, Integer> attackParts,
                      Map<String, Integer> defenceParts, int guard, List<CardView> cards) {}
    record CardView(int card, int attack, int defence) {}
    record PendingView(int fleet, int world, int guard, int attack, int defence, int attackDie, int defenceDie, int steady,
                       int press, int pressBonus, boolean canWithdraw, boolean mine, Losses losses, String advice) {}
    record Losses(int steady, int press, int withdraw, int victory) {}

    static VesperView of(Room room, String seat, int side, boolean host) {
        boolean started = !"lobby".equals(room.status);
        List<SeatView> seats = room.seats.stream().map(s -> new SeatView(s.id, s.playerName, room.ready.contains(s.id),
            room.clock.covered.contains(s.id))).toList();
        boolean solo = "off".equals(room.chatMode) && room.seats.size() == 1 && !room.clock.joining;
        if (!started || side < 0) {
            return new VesperView(room.code, room.status, seat, side, host, room.hostName, room.difficulty, solo, room.chatMode,
                room.clock.view(seat), seats, 0, 0, false, null, null, 0, 0, 0, null, null, null, null, null, -1, null, null,
                LAMPS, 0, 0, false, false, 0, 0, null, null, null, null, null, -1, null, null, room.events);
        }
        War war = room.war;
        // Facing only the AI, everything is in sight: its orders are intercepted anyway.
        boolean over = war.winner >= 0, open = over || VesperGameController.players(room, 1 - side).isEmpty();
        boolean acting = !over && war.side == side && seat != null && !room.ready.contains(seat)
            && !room.clock.covered.contains(seat) && !room.clock.paused;
        List<String> active = VesperGameController.players(room, side);
        boolean[] linked = VesperGame.supplied(war, side);
        List<Integer> supplied = new ArrayList<>();
        for (int w = 0; w < linked.length; w++) if (linked[w]) supplied.add(w);
        List<FleetView> fleets = new ArrayList<>();
        for (Fleet l : war.fleets) {
            String key = FLEETS.get(l.id).id();
            boolean own = l.side == side, seen = open || VesperGame.seesFleet(war, side, l), alive = l.units > 0;
            boolean mine = own && (key.equals(seat) || !active.contains(key));
            boolean orders = alive && mine && acting && !l.done && war.pending == null
                && war.choices.get(side).isEmpty() && war.dilemma[side] == 0;
            fleets.add(new FleetView(l.id, key, l.side, seen || !alive ? l.world : l.seenWorld, seen || !alive ? (Integer) l.units : null,
                l.max, alive, own && l.done, seen && l.shaken, seen, l.seenRound, own ? l.stance : null, mine, alive,
                own && alive ? VesperGame.musterSize(war, l) : 0, orders ? targets(war, l) : List.of()));
        }
        Pending p = war.pending;
        PendingView pending = null;
        if (p != null && side == war.side) {
            int lead = p.attack + p.attackDie - p.defence - p.defenceDie, bonus = VesperGame.pressBonus(p.fleet);
            String key = FLEETS.get(p.fleet).id();
            Fleet attacker = war.fleets.get(p.fleet);
            Losses losses = new Losses(VesperGame.attackLoss(attacker, p, "steady", false),
                VesperGame.attackLoss(attacker, p, "press", false), VesperGame.attackLoss(attacker, p, "withdraw", false),
                VesperGame.attackLoss(attacker, p, "steady", true));
            pending = new PendingView(p.fleet, p.world, p.guard, p.attack, p.defence, p.attackDie, p.defenceDie,
                VesperGame.oddsAfterVolley(lead), VesperGame.oddsAfterVolley(lead + bonus), bonus, p.fleet != HARROW,
                acting && (key.equals(seat) || !active.contains(key)), losses, VesperAi.decision(war, p));
        }
        List<Report> reports = war.reports.stream().filter(r -> open || !r.hidden || r.side == side).toList();
        reports = reports.subList(Math.max(0, reports.size() - 60), reports.size());
        return new VesperView(room.code, room.status, seat, side, host, room.hostName, room.difficulty, solo, room.chatMode,
            room.clock.view(seat), seats, war.round, war.side, acting, war.owner, fleets, war.supply[side],
            VesperGame.income(war, side), VesperGame.musterCost(war), war.hand.get(side), war.doctrines.get(side),
            war.doctrines.get(1 - side), war.choices.get(side), acting ? VesperGame.dilemma(war, side) : null, war.bounty[side],
            war.forts.stream().filter(w -> open || VesperGame.sees(war, side, w)).toList(), supplied, war.lamps, war.hush, war.event,
            war.commandUsed, acting && side == VIGIL && VesperGame.canDuel(war), VesperGame.lanceDice(war), VesperGame.flagDice(war), war.duel, pending,
            open && side == war.side ? war.plans.stream().filter(o -> war.fleets.get(o.fleet).units > 0).toList() : List.of(),
            acting ? war.hints : List.of(),
            war.victories, war.winner, war.ending, reports, room.events);
    }

    private static List<TargetView> targets(War war, Fleet fleet) {
        List<TargetView> targets = new ArrayList<>();
        for (int world : VesperGame.reachable(war, fleet)) {
            if (war.owner[world] == fleet.side) {
                targets.add(new TargetView(world, false, 0, 0, null, null, -1, null));
                continue;
            }
            // Standing orders stay secret, so the forecast leaves them out.
            var m = VesperGame.matchup(war, fleet, world, -1, false, false);
            int secret = m.defenceParts().getOrDefault("Counter-fire", 0) + m.defenceParts().getOrDefault("Falling back", 0);
            m.defenceParts().remove("Counter-fire");
            m.defenceParts().remove("Falling back");
            List<CardView> cards = war.hand.get(fleet.side).stream().distinct().map(card -> {
                var with = VesperGame.matchup(war, fleet, world, card, false, false);
                return new CardView(card, with.attack() - m.attack(), with.defence() - m.defence());
            }).toList();
            targets.add(new TargetView(world, true, m.attack(), m.defence() - secret, m.attackParts(), m.defenceParts(),
                m.guard() == null ? -1 : m.guard().id, cards));
        }
        return targets;
    }
}
