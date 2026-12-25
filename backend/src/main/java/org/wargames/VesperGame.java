package org.wargames;

import static org.wargames.VesperRules.*;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.IntStream;
import org.wargames.VesperState.Duel;
import org.wargames.VesperState.Fight;
import org.wargames.VesperState.Fleet;
import org.wargames.VesperState.Pending;
import org.wargames.VesperState.Report;
import org.wargames.VesperState.War;

/** The rules of The Vesper War. Works on a War alone, so the AI can run the same rules on a copy. */
final class VesperGame {
    static final class RuleException extends RuntimeException {
        RuleException(String message) { super(message); }
    }

    private final Random random;

    VesperGame(Random random) { this.random = random; }

    // ------------------------------------------------------------------ setting up

    War start() {
        War war = VesperState.newWar();
        for (int i = 0; i < FLEETS.size(); i++) {
            FleetDef def = FLEETS.get(i);
            Fleet fleet = new Fleet();
            fleet.id = i;
            fleet.side = def.side();
            fleet.world = fleet.seenWorld = def.home();
            fleet.units = fleet.seenUnits = def.units();
            fleet.max = def.units() + 2;
            war.fleets.add(fleet);
            war.owner[def.home()] = def.side();
        }
        war.owner[VESPER] = VIGIL;
        report(war, "chapter", -1, -1, -1, "The Unanswered Letter. Four fleets have sworn to put out the lamps of Vesper.");
        beginRound(war);
        beginPhase(war, UNLIT);
        return war;
    }

    // ------------------------------------------------------------------ reading the war

    static List<Fleet> alive(War war, int side) {
        return war.fleets.stream().filter(l -> l.units > 0 && l.side == side).toList();
    }

    static List<Fleet> at(War war, int world, int side) {
        List<Fleet> found = new ArrayList<>(2);
        for (Fleet l : war.fleets) if (l.units > 0 && l.side == side && l.world == world) found.add(l);
        return found;
    }

    static int gates(War war) {
        int held = 0;
        for (int gate : GATES) if (war.owner[gate] == UNLIT) held++;
        return held;
    }

    /** The Unlit can attack Vesper once the Veil is down, while they hold two gates. */
    static boolean siegeOpen(War war) { return war.round > VEIL_ROUND && gates(war) >= GATES_NEEDED; }

    static boolean has(War war, int side, int doctrine) { return war.doctrines.get(side).contains(doctrine); }

    /** Worlds linked by friendly lanes to a fleet homeworld this side still holds (or Vesper, for the Vigil). */
    static boolean[] supplied(War war, int side) {
        boolean[] linked = new boolean[WORLDS.size()];
        List<Integer> queue = new ArrayList<>();
        for (FleetDef def : FLEETS) if (war.owner[def.home()] == side && !linked[def.home()]) {
            linked[def.home()] = true;
            queue.add(def.home());
        }
        if (side == VIGIL) {
            linked[VESPER] = true;
            queue.add(VESPER);
        }
        for (int i = 0; i < queue.size(); i++) for (int next : NEAR.get(queue.get(i))) {
            if (war.owner[next] == side && !linked[next]) {
                linked[next] = true;
                queue.add(next);
            }
        }
        return linked;
    }

    private static final int[][] DISTANCE = new int[24][24];
    static {
        for (int a = 0; a < 24; a++) {
            java.util.Arrays.fill(DISTANCE[a], 99);
            DISTANCE[a][a] = 0;
            List<Integer> queue = new ArrayList<>(List.of(a));
            for (int i = 0; i < queue.size(); i++) for (int next : NEAR.get(queue.get(i))) if (DISTANCE[a][next] == 99) {
                DISTANCE[a][next] = DISTANCE[a][queue.get(i)] + 1;
                queue.add(next);
            }
        }
    }

    static int distance(int a, int b) { return DISTANCE[a][b]; }

    static List<Integer> reachable(War war, Fleet fleet) {
        List<Integer> worlds = new ArrayList<>();
        boolean open = war.event == SURGE || fleet.id == SWALLOWS;
        for (int near : NEAR.get(fleet.world)) {
            add(war, fleet, worlds, near);
            if (open || war.owner[near] == fleet.side) for (int far : NEAR.get(near)) add(war, fleet, worlds, far);
        }
        return worlds;
    }

    private static void add(War war, Fleet fleet, List<Integer> worlds, int w) {
        if (w == fleet.world || worlds.contains(w)) return;
        if (w == VESPER && fleet.side == UNLIT && !siegeOpen(war)) return;
        // A routed fleet can fall back or regroup, but not attack.
        if (fleet.shaken && war.owner[w] != fleet.side) return;
        worlds.add(w);
    }

    static int musterCost(War war) { return war.event == FOUNDRIES ? 0 : 1; }

    static int musterSize(War war, Fleet fleet) {
        int size = (supplied(war, fleet.side)[fleet.world] ? 2 : 1) + (has(war, fleet.side, HOSPITALS) ? 1 : 0)
            + (fleet.id == PLOUGHS ? 1 : 0);
        return Math.min(size, fleet.max - fleet.units);
    }

    static int income(War war, int side) {
        boolean[] linked = supplied(war, side);
        int income = 1 + (has(war, side, LOGISTICS) ? 1 : 0);
        for (int depot : DEPOTS) if (linked[depot]) income++;
        return income;
    }

    /** Sensors reach one lane from a side's worlds and fleets, or as far as a fleet could strike. */
    static boolean sees(War war, int side, int world) {
        if (war.owner[world] == side) return true;
        for (int near : NEAR.get(world)) if (war.owner[near] == side) return true;
        for (Fleet l : war.fleets) if (l.units > 0 && l.side == side
            && distance(l.world, world) <= (l.id == SWALLOWS || war.event == SURGE ? 2 : 1)) return true;
        return false;
    }

    static boolean seesFleet(War war, int side, Fleet fleet) {
        return fleet.side == side || fleet.id == HARROW || sees(war, side, fleet.world);
    }

    private static int nearby(War war, int side, int world, int except) {
        int count = 0;
        for (Fleet l : war.fleets) {
            if (l.units > 0 && l.side == side && l.id != except && distance(l.world, world) <= 1) count++;
        }
        return Math.min(2, count) * (has(war, side, COORDINATED) ? 2 : 1);
    }

    record Matchup(Fleet guard, Map<String, Integer> attackParts, Map<String, Integer> defenceParts, int attack,
                   int defence) {
        int odds() { return VesperGame.odds(attack - defence); }
    }

    /** Both sides' strength before the dice, with every reason named. */
    static Matchup matchup(War war, Fleet fleet, int world, int card, boolean gift, boolean command) {
        int side = fleet.side, holder = war.owner[world];
        Fleet guard = null;
        for (Fleet l : at(war, world, 1 - side)) if (guard == null || l.units > guard.units) guard = l;
        int price = gift && (war.hush + 2 == 6 || war.hush + 2 == HUSH_MAX) ? 1 : 0;
        Map<String, Integer> a = new LinkedHashMap<>(), d = new LinkedHashMap<>();
        a.put("Ships", Math.max(1, Math.min(fleet.max, fleet.units + (card == TENDERS ? 2 : 0)) - price));
        if (guard != null) d.put(FLEETS.get(guard.id).name(), guard.units);
        else d.put("Garrison", holder == NEUTRAL ? (DEPOTS.contains(world) ? 4 : 2) : GARRISON);
        if (world == VESPER) d.put("The Lamp Keep", KEEP);
        if (guard != null && guard.id == WRIGHTS) d.put("Wallkeepers", 2);
        if (holder != NEUTRAL) {
            put(d, "Nearby fleets", nearby(war, holder, world, guard == null ? -1 : guard.id));
            if (war.forts.contains(world) && card != SABOTAGE) d.put("Fortified", 3);
            if (has(war, holder, SHIELDS)) d.put("Layered shields", 1);
            if (war.event == LINES) d.put("Entrenched lines", 1);
        }
        if (guard != null && "counter".equals(guard.stance)) d.put("Counter-fire", 2);
        if (guard != null && "elastic".equals(guard.stance)) d.put("Falling back", -2);
        if (war.event == LONG_NIGHT) d.put("Long night", -2);
        put(a, "Nearby fleets", nearby(war, side, world, fleet.id));
        if (!supplied(war, side)[fleet.world]) a.put("Cut off", -2);
        boolean siege = guard == null || world == VESPER;
        if (siege && fleet.id == QUARRY) a.put("Breaching charges", 2);
        if (siege && has(war, side, SIEGE)) a.put("Siege trains", 2);
        if (has(war, side, VETERANS)) a.put("Veterans", 1);
        if (guard != null && fleet.id == HARROW) a.put("No way back", 2);
        if (guard != null && fleet.id == KESTRELS) a.put("Stooping strike", 2);
        if (command) a.put("The Long Plan", 4);
        if (gift) a.put("The Hush", 4);
        if (card == BROADSIDE) a.put("Broadside", 3);
        if (card == BOARDING) a.put("Boarding action", 5);
        if (card == FLANK) put(a, "Flanking run",
            Math.min(6, 2 * (int) NEAR.get(world).stream().filter(w -> war.owner[w] == side).count()));
        if (card == SABOTAGE) d.put("Sabotage", -3);
        return new Matchup(guard, a, d, sum(a), sum(d));
    }

    private static void put(Map<String, Integer> parts, String name, int value) { if (value != 0) parts.put(name, value); }

    private static int sum(Map<String, Integer> parts) {
        int total = 0;
        for (int value : parts.values()) total += value;
        return total;
    }

    /** Chance (%) that 2d6 + difference beats 2d6. Ties defend. */
    static int odds(int difference) {
        int wins = 0;
        for (int i = 2; i <= 12; i++) for (int j = 2; j <= 12; j++) {
            if (i + difference > j) wins += (6 - Math.abs(7 - i)) * (6 - Math.abs(7 - j));
        }
        return Math.round(wins * 100f / 1296);
    }

    /** Chance (%) to win once each side has one die left to roll. */
    static int oddsAfterVolley(int difference) {
        int wins = 0;
        for (int i = 1; i <= 6; i++) for (int j = 1; j <= 6; j++) if (i + difference > j) wins++;
        return Math.round(wins * 100f / 36);
    }

    static int pressBonus(int fleet) { return fleet == HARROW ? 3 : 2; }

    // ------------------------------------------------------------------ orders

    private void ready(War war, Fleet fleet) {
        if (war.winner >= 0) throw new RuleException("The war is over.");
        if (fleet.side != war.side) throw new RuleException("It is not this side's turn.");
        if (war.pending != null) throw new RuleException("Finish the battle in progress first.");
        if (!war.choices.get(war.side).isEmpty()) throw new RuleException("Choose a doctrine first.");
        if (war.dilemma[war.side] != 0) throw new RuleException("Settle the command decision first.");
        if (fleet.units <= 0) throw new RuleException("This fleet is broken.");
        if (fleet.done) throw new RuleException("This fleet already has its order.");
    }

    void muster(War war, Fleet fleet) {
        ready(war, fleet);
        int size = musterSize(war, fleet);
        if (size <= 0) throw new RuleException("This fleet is at full strength.");
        if (war.supply[fleet.side] < musterCost(war)) throw new RuleException("Not enough supply.");
        war.supply[fleet.side] -= musterCost(war);
        fleet.units += size;
        fleet.done = true;
        order(war, "muster", fleet, fleet.world, war.quiet ? null
            : name(fleet) + " added " + size + (size == 1 ? " ship at " : " ships at ") + world(fleet.world) + ".");
    }

    void dig(War war, Fleet fleet) {
        ready(war, fleet);
        war.forts.add(fleet.world);
        fleet.done = true;
        order(war, "dig", fleet, fleet.world,
            war.quiet ? null : name(fleet) + " fortified " + world(fleet.world) + ".");
    }

    void stance(War war, Fleet fleet, String stance) {
        if (!List.of("hold", "counter", "elastic").contains(stance)) throw new RuleException("Unknown standing order.");
        if (fleet.units <= 0 || war.winner >= 0) throw new RuleException("This fleet cannot take orders.");
        if (war.side != fleet.side) throw new RuleException("Change this on your own turn.");
        fleet.stance = stance;
    }

    void move(War war, Fleet fleet, int world) {
        ready(war, fleet);
        if (!reachable(war, fleet).contains(world)) throw new RuleException("That world is out of reach.");
        if (war.owner[world] != fleet.side) throw new RuleException("That world must be taken by force.");
        int from = fleet.world;
        fleet.world = world;
        fleet.done = true;
        order(war, "move", fleet, from,
            war.quiet ? null : name(fleet) + " moved to " + world(world) + ".");
    }

    /** Opens a battle: pays for it, rolls one die each, then waits for the attacker's decision. */
    void attack(War war, Fleet fleet, int world, int card, boolean gift, boolean command) {
        ready(war, fleet);
        int side = fleet.side;
        if (!reachable(war, fleet).contains(world)) {
            throw new RuleException(fleet.shaken ? "This fleet was routed and cannot attack this round."
                : world == VESPER && side == UNLIT && war.round <= VEIL_ROUND ? "The Veil shields Vesper until round " + (VEIL_ROUND + 1) + "."
                : world == VESPER && side == UNLIT && gates(war) < GATES_NEEDED ? "Hold two gates to open the way to Vesper."
                : "That world is out of reach.");
        }
        if (war.owner[world] == side) throw new RuleException("That world is already yours.");
        if (card >= 0) {
            if (!war.hand.get(side).contains(card)) throw new RuleException("That tactic is not in your hand.");
            if (war.supply[side] < TACTICS.get(card).cost()) throw new RuleException("Not enough supply for that tactic.");
        }
        if (gift && (side != UNLIT || war.hush >= HUSH_MAX)) throw new RuleException("The Hush has nothing more to give.");
        if (command && (fleet.id != MORROW || war.commandUsed)) throw new RuleException("The Long Plan is spent.");

        Matchup m = matchup(war, fleet, world, card, gift, command);
        Pending p = new Pending();
        p.fleet = fleet.id;
        p.world = world;
        p.guard = m.guard() == null ? -1 : m.guard().id;
        p.card = card;
        p.gift = gift;
        p.command = command;
        p.attack = m.attack();
        p.defence = m.defence();
        p.attackParts = m.attackParts();
        p.defenceParts = m.defenceParts();
        if (card >= 0) {
            war.supply[side] -= TACTICS.get(card).cost();
            war.hand.get(side).remove((Integer) card);
            if (card == TENDERS) fleet.units = Math.min(fleet.max, fleet.units + 2);
            if (card == SABOTAGE) war.forts.remove(world);
        }
        if (command) war.commandUsed = true;
        if (gift) {
            war.hush += 2;
            if (war.hush == 6 || war.hush == HUSH_MAX) {
                for (Fleet l : alive(war, UNLIT)) l.units = Math.max(1, l.units - 1);
                news(war, "The Hush takes its price: every Unlit fleet above one ship loses one.");
            }
        }
        p.before = fleet.units;
        p.attackDie = die();
        p.defenceDie = die();
        war.pending = p;
    }

    /** The attacker's decision after the opening volley: steady, press or withdraw. */
    // Preview and resolution share the same sequence of hits, including the Choir's first save.
    private static void attackDamage(Fleet fleet, Pending p, String choice, boolean won) {
        if (!won && !"withdraw".equals(choice) && p.card != SCREEN) hurt(fleet, "press".equals(choice) ? 2 : 1);
        if (p.card == BOARDING && fleet.units > 0) hurt(fleet, 1);
    }

    static int attackLoss(Fleet fleet, Pending p, String choice, boolean won) {
        Fleet preview = fleet.copy();
        attackDamage(preview, p, choice, won);
        return fleet.units - preview.units;
    }

    void resolve(War war, String decision) {
        Pending p = war.pending;
        if (p == null) throw new RuleException("There is no battle to decide.");
        if (!List.of("steady", "press", "withdraw").contains(decision)) throw new RuleException("Unknown order.");
        if ("withdraw".equals(decision) && p.fleet == HARROW) throw new RuleException("The Harrow never withdraw.");
        Fleet fleet = war.fleets.get(p.fleet), guard = p.guard < 0 ? null : war.fleets.get(p.guard);
        int side = fleet.side, world = p.world, from = fleet.world;
        war.pending = null;
        fleet.done = true;
        Fight f = new Fight();
        f.guard = p.guard;
        f.attack = p.attack;
        f.defence = p.defence;
        f.attackDie = p.attackDie;
        f.defenceDie = p.defenceDie;
        f.attackParts = p.attackParts;
        f.defenceParts = p.defenceParts;
        f.order = decision;
        f.stance = guard == null ? null : guard.stance;
        f.vesper = world == VESPER;
        List<String> facts = new ArrayList<>();
        if ("withdraw".equals(decision)) {
            f.withdrew = true;
            f.attackTotal = p.attack + p.attackDie;
            f.defenceTotal = p.defence + p.defenceDie;
            facts.add(name(fleet) + " broke off the attack on " + world(world) + ".");

        } else {
            boolean press = "press".equals(decision);
            if (press) f.attackParts.put("Pressed", pressBonus(fleet.id));
            f.attackDie2 = die();
            f.defenceDie2 = die();
            f.attackTotal = p.attack + p.attackDie + f.attackDie2 + (press ? pressBonus(fleet.id) : 0);
            f.defenceTotal = p.defence + p.defenceDie + f.defenceDie2;
            int margin = f.attackTotal - f.defenceTotal;
            f.won = margin > 0;
            if (f.won) win(war, fleet, guard, world, margin, f, facts);
            else {
                facts.add(name(fleet) + " were repelled at " + world(world) + ".");
            }
        }
        attackDamage(fleet, p, decision, f.won);
        f.attackLoss = p.before - fleet.units;
        f.attackLeft = fleet.units;
        f.attackBroke = fleet.units == 0;
        if (guard != null) f.defenceLeft = guard.units;
        f.lamps = war.lamps;
        if (f.attackLoss > 0) facts.add(f.attackBroke ? name(fleet) + " are broken."
            : name(fleet) + " lost " + f.attackLoss + ".");
        Report report = order(war, "battle", fleet, from, war.quiet ? null : String.join(" ", facts));
        if (report != null) {
            report.to = world;
            report.hidden = false;
            report.fight = f;
            // A battle gives both fleets away.
            seen(war, fleet);
            if (guard != null) seen(war, guard);
        }
        check(war);
    }

    private void win(War war, Fleet fleet, Fleet guard, int world, int margin, Fight f, List<String> facts) {
        int side = fleet.side;
        war.victories[side]++;
        facts.add(name(fleet) + " won at " + world(world) + ".");
        if (guard != null) {
            int before = guard.units;
            int losses = "elastic".equals(guard.stance) ? 0 : "counter".equals(guard.stance) ? 2 : 1;
            if (losses > 0 && war.event == NO_QUARTER && margin >= 4) losses++;
            if (losses > 0) hurt(guard, losses);
            f.defenceLoss = before - guard.units;
            if (guard.units > 0) rout(war, guard, world);
            f.defenceBroke = guard.units == 0;
            facts.add(f.defenceBroke ? name(guard) + " are broken."
                : name(guard) + (f.defenceLoss == 0 ? " fell back" : " lost " + f.defenceLoss + " and fell back")
                    + " to " + world(guard.world) + ".");
        }
        war.forts.remove(world);
        if (world == VESPER) {
            war.lamps--;
            facts.add(war.lamps == 0 ? "The last lamp is out."
                : war.lamps + (war.lamps == 1 ? " lamp still burns." : " lamps still burn."));
        } else if (at(war, world, 1 - side).isEmpty()) {
            fleet.world = world;
            war.owner[world] = side;
            f.captured = true;
            if (DEPOTS.contains(world)) {
                war.supply[side] = Math.min(SUPPLY_MAX, war.supply[side] + 2);
                facts.add("Seized 2 supply.");
            }
        } else facts.add("Another fleet still holds the world.");
    }

    private static void hurt(Fleet fleet, int amount) {
        if (fleet.id == CHOIR && !fleet.saved) {
            fleet.saved = true;
            return;
        }
        fleet.units = Math.max(0, fleet.units - amount);
    }

    private void rout(War war, Fleet fleet, int from) {
        int best = -1, score = 999;
        for (int w = 0; w < WORLDS.size(); w++) {
            if (w == from || war.owner[w] != fleet.side) continue;
            int value = distance(from, w) * 4 + at(war, w, fleet.side).size();
            if (value < score) {
                score = value;
                best = w;
            }
        }
        if (best < 0) {
            fleet.units = 0;
            return;
        }
        fleet.world = best;
        fleet.shaken = true;
    }

    private void check(War war) {
        if (war.winner >= 0) return;
        if (war.fleets.get(MORROW).units == 0) finish(war, VIGIL, "House Morrow is broken. The other captains turn their ships for home.");
        else if (alive(war, VIGIL).isEmpty()) finish(war, UNLIT, "The last fleet of the Vigil has fallen. Nobody is left to tend the lamps.");
        else if (war.lamps <= 0) finish(war, UNLIT, "The last lamp is out. Vesper goes dark, and every lane with it.");
    }

    private void finish(War war, int side, String why) {
        war.winner = side;
        war.ending = why;
        war.plans.clear();
        news(war, why);
    }

    static boolean canDuel(War war) {
        if (war.winner >= 0 || war.side != VIGIL || war.pending != null || war.round <= VEIL_ROUND) return false;
        Fleet flag = war.fleets.get(MORROW);
        return flag.units > 0 && GATES.contains(flag.world)
            && at(war, VESPER, VIGIL).stream().anyMatch(l -> !l.done && !l.shaken);
    }

    /** The beam is only as strong as the lamps still burning. */
    static int lanceDice(War war) { return 1 + (war.lamps + 1) / 2; }
    static int flagDice(War war) { return 3 + war.hush / 3; }

    /** The lamps turn on House Morrow. The winner takes the war. */
    void duel(War war) {
        if (!canDuel(war)) throw new RuleException("Turning the lamps needs the Veil down, a ready fleet at Vesper and House Morrow at a gate.");
        war.duel = new Duel();
        for (int i = 0; i < lanceDice(war); i++) war.duel.lance.add(die());
        for (int i = 0; i < flagDice(war); i++) war.duel.flag.add(die());
        int lance = war.duel.lance.stream().mapToInt(i -> i).sum(), flag = war.duel.flag.stream().mapToInt(i -> i).sum();
        report(war, "duel", -1, -1, VESPER, "The lamps turn on House Morrow. " + lance + " against " + flag + ".");
        if (lance > flag) finish(war, VIGIL, "The light finds the Unanswered Letter, and the war ends in a single second.");
        else finish(war, UNLIT, "The beam goes wide. The lamps burn out one by one, and Vesper is dark.");
    }

    // ------------------------------------------------------------------ command decisions

    void adopt(War war, int side, int doctrine) {
        if (!war.choices.get(side).contains(doctrine)) throw new RuleException("That doctrine is not on offer.");
        war.choices.get(side).clear();
        war.doctrines.get(side).add(doctrine);
        secret(war, side, SIDES.get(side) + " adopted a doctrine: " + DOCTRINES.get(doctrine).name() + ".");
    }

    record Choice(String title, String text, boolean allowed) {}
    record Dilemma(String title, String text, List<Choice> options) {}

    static Dilemma dilemma(War war, int side) {
        Fleet weak = alive(war, side).stream().filter(l -> l.units < l.max).min(Comparator.comparingInt(l -> l.units)).orElse(null);
        return switch (war.dilemma[side]) {
            case 4 -> new Dilemma("The lost convoy", "A convoy drops out of its lane under fire. Your escorts have time for one rescue.", List.of(
                weak == null ? new Choice("Recover the codes", "Draw two tactics.", true)
                    : new Choice("Rescue the survivors", "Up to 3 ships join " + name(weak) + " at " + world(weak.world) + ".", true),
                new Choice("Salvage the wrecks", "Gain 3 supply.", true)));
            case 8 -> new Dilemma("The silent fleet", "Your scouts have found the enemy command frequency. It will work once.", List.of(
                new Choice("Forge a retreat order", "The weakest enemy fleet cannot attack on its next turn.", true),
                new Choice("Steal their battle plans", "Draw two tactics and gain 1 supply.", true)));
            case 12 -> new Dilemma("The last reserve", "Your commanders wait for word on the last uncommitted squadrons.", List.of(
                side == VIGIL ? new Choice("Relight a lamp", "Restore one lamp and fortify Vesper.", true)
                    : new Choice("Send them to Vesper", "Put out one lamp, if you hold two gates. The last lamp still needs an assault.",
                        gates(war) >= GATES_NEEDED && war.lamps > 1),
                new Choice("Reinforce the front", "Every surviving fleet regains 1 ship.", true)));
            default -> null;
        };
    }

    void decide(War war, int side, int option) {
        Dilemma d = dilemma(war, side);
        if (d == null || option < 0 || option > 1) throw new RuleException("There is no decision to make.");
        if (!d.options().get(option).allowed()) throw new RuleException("That option is not open to you.");
        int which = war.dilemma[side];
        war.dilemma[side] = 0;
        if (which == 4 && option == 0) {
            Fleet weak = alive(war, side).stream().filter(l -> l.units < l.max).min(Comparator.comparingInt(l -> l.units)).orElse(null);
            if (weak == null) { draw(war, side); draw(war, side); } else weak.units = Math.min(weak.max, weak.units + 3);
        } else if (which == 4) supply(war, side, 3);
        else if (which == 8 && option == 0) alive(war, 1 - side).stream().min(Comparator.comparingInt(l -> l.units)).ifPresent(l -> l.shaken = true);
        else if (which == 8) { draw(war, side); draw(war, side); supply(war, side, 1); }
        else if (option == 0 && side == VIGIL) { war.lamps = Math.min(LAMPS, war.lamps + 1); war.forts.add(VESPER); }
        else if (option == 0) war.lamps--;
        else alive(war, side).forEach(l -> l.units = Math.min(l.max, l.units + 1));
        secret(war, side, d.options().get(option).title() + ". " + d.options().get(option).text());
    }

    private static void supply(War war, int side, int amount) {
        war.supply[side] = Math.min(SUPPLY_MAX, war.supply[side] + amount);
    }

    private void draw(War war, int side) {
        List<Integer> deck = war.deck.get(side);
        if (deck.isEmpty()) {
            IntStream.range(0, TACTICS.size()).forEach(deck::add);
            Collections.shuffle(deck, random);
        }
        war.hand.get(side).add(deck.remove(deck.size() - 1));
    }

    // ------------------------------------------------------------------ rounds and phases

    private void beginRound(War war) {
        for (Fleet l : war.fleets) l.saved = false;
        int previous = war.event;
        war.event = war.round < EVENTS_ROUND ? CLEAR : random.nextInt(EVENTS.size());
        if (war.round >= EVENTS_ROUND && war.event == previous) war.event = (war.event + 1) % EVENTS.size();
        for (int side = 0; side < 2; side++) {
            if (war.round > 1) supply(war, side, income(war, side) + (war.event == CONVOY ? 2 : 0));
            if (war.round >= TACTICS_ROUND) while (war.hand.get(side).size() < HAND) draw(war, side);
            if (war.round == 3 || war.round == 7 || war.round == 11) {
                List<Integer> open = new ArrayList<>(IntStream.range(0, DOCTRINES.size()).boxed().toList());
                open.removeAll(war.doctrines.get(side));
                Collections.shuffle(open, random);
                war.choices.set(side, new ArrayList<>(open.subList(0, Math.min(3, open.size()))));
            }
            if (war.round == 4 || war.round == 8 || war.round == 12) war.dilemma[side] = war.round;
            if (war.round % 3 == BOUNTY_ROUND % 3) {
                int s = side;
                List<Integer> targets = IntStream.range(1, WORLDS.size()).filter(w -> war.owner[w] != s
                    && alive(war, s).stream().anyMatch(l -> distance(l.world, w) <= 2)).boxed().toList();
                war.bounty[side] = targets.isEmpty() ? -1 : targets.get(random.nextInt(targets.size()));
            }
        }
        if (war.round == VEIL_ROUND + 1) report(war, "chapter", -1, -1, -1, "The Veil Falls. The shield over Vesper has burned out. Two gates now open the way to its lamps.");
        if (war.round == 10) report(war, "chapter", -1, -1, -1, "The Last Watch. New lamp oil is on its way. If one lamp still burns after round 14, the beacon is saved.");
        if (war.round >= EVENTS_ROUND) news(war, EVENTS.get(war.event).name() + ". " + EVENTS.get(war.event).text());
    }

    private void beginPhase(War war, int side) {
        war.side = side;
        war.plans.clear();
        for (Fleet l : war.fleets) if (l.side == side) l.done = false;
        war.forts.removeIf(w -> war.owner[w] == side);
        look(war);
    }

    /** Ends the acting side's phase, and the round after both have acted. */
    void endPhase(War war) {
        if (war.winner >= 0) return;
        if (war.pending != null) throw new RuleException("Finish the battle in progress first.");
        int side = war.side, other = 1 - side;
        // An undecided side loses the offer rather than holding up the war.
        war.choices.get(side).clear();
        war.dilemma[side] = 0;
        for (Fleet l : war.fleets) if (l.side == side) {
            l.shaken = false;
            l.done = true;
        }
        int bounty = war.bounty[other];
        if (bounty >= 0 && war.owner[bounty] == other) {
            supply(war, other, 3);
            draw(war, other);
            war.bounty[other] = -1;
            secret(war, other, world(bounty) + " secured. Gained 3 supply and a tactic.");
        }
        if (side == VIGIL) {
            if (war.round == ROUNDS) {
                finish(war, VIGIL, "The oil ships have reached Vesper. The beacon burns on.");
                return;
            }
            war.round++;
            beginRound(war);
        }
        beginPhase(war, other);
    }

    // ------------------------------------------------------------------ history

    private int die() { return 1 + random.nextInt(6); }

    static String name(Fleet fleet) {
        String name = FLEETS.get(fleet.id).name();
        return name.startsWith("The ") || name.startsWith("House ") ? name : "The " + name;
    }

    private static void seen(War war, Fleet fleet) {
        fleet.seenWorld = fleet.world;
        fleet.seenUnits = fleet.units;
        fleet.seenRound = war.round;
    }

    private static void look(War war) {
        if (war.quiet) return;
        for (Fleet l : war.fleets) if (seesFleet(war, 1 - l.side, l)) seen(war, l);
    }

    private Report order(War war, String kind, Fleet fleet, int from, String text) {
        if (war.quiet) return null;
        boolean watched = seesFleet(war, 1 - fleet.side, fleet) || sees(war, 1 - fleet.side, from);
        look(war);
        Report r = report(war, kind, fleet.id, from, fleet.world, text);
        r.hidden = !watched;
        return r;
    }

    private void news(War war, String text) { report(war, "news", -1, -1, -1, text); }

    private void secret(War war, int side, String text) {
        Report r = report(war, "news", -1, -1, -1, text);
        if (r != null) {
            r.side = side;
            r.hidden = true;
        }
    }

    private Report report(War war, String kind, int fleet, int from, int to, String text) {
        if (war.quiet) return null;
        Report r = new Report();
        r.id = ++war.reportCount;
        r.round = war.round;
        r.side = war.side;
        r.kind = kind;
        r.fleet = fleet;
        r.from = from;
        r.to = to;
        r.text = text;
        war.reports.add(r);
        if (war.reports.size() > 160) war.reports.remove(0);
        return r;
    }
}
