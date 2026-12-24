package org.wargames;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** The saved state of a game of The Vesper War, stored as JSON in game_sessions. */
final class VesperState {
    private VesperState() {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Room {
        public String code;
        /** lobby, campaign or over. */
        public String status = "lobby";
        public String hostTokenHash, hostName, createdAt, chatMode;
        /** 0 recruit, 1 veteran, 2 brutal: how far ahead the AI thinks. */
        public int difficulty = 1;
        public TurnClock clock = new TurnClock();
        public GameAccess access = new GameAccess();
        /** Player events in plain words, as the clock and seats report them. */
        public List<String> events = new ArrayList<>();
        public List<Seat> seats = new ArrayList<>();
        /** fleets whose player has finished this phase. */
        public TreeSet<String> ready = new TreeSet<>();
        public War war = new War();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Seat {
        public String id, playerName, playerTokenHash;
    }

    /** Everything the rules need. Kept apart from the room so the AI can copy it and think ahead. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class War {
        public int round = 1;
        /** Whose phase it is. The Unlit act first each round. */
        public int side;
        public int[] owner = new int[24];
        public List<Fleet> fleets = new ArrayList<>();
        public int[] supply = {4, 4};
        public List<List<Integer>> doctrines = pair(), hand = pair(), deck = pair(), choices = pair();
        /** Command decision waiting for each side: 4, 8 or 12, or 0. */
        public int[] dilemma = {0, 0};
        public int[] bounty = {-1, -1};
        public TreeSet<Integer> forts = new TreeSet<>();
        public int lamps = VesperRules.LAMPS, hush, event;
        public boolean commandUsed;
        public Pending pending;
        /** What the AI side will do next, shown to the people facing it, then carried out. */
        public List<Order> plans = new ArrayList<>(), forecast = new ArrayList<>();
        /** A good order for each fleet still waiting, for the people now commanding. */
        public List<Hint> hints = new ArrayList<>();
        public int[] victories = {0, 0};
        public int winner = -1;
        public String ending;
        public Duel duel;
        public List<Report> reports = new ArrayList<>();
        public int reportCount;
        /** False while the AI imagines a future, to skip writing history. */
        transient boolean quiet;

        private static List<List<Integer>> pair() {
            return new ArrayList<>(List.of(new ArrayList<>(), new ArrayList<>()));
        }

        private static List<List<Integer>> copy(List<List<Integer>> from) {
            return new ArrayList<>(List.of(new ArrayList<>(from.get(0)), new ArrayList<>(from.get(1))));
        }

        War imagine() {
            War w = new War();
            w.round = round; w.side = side; w.owner = owner.clone();
            for (Fleet l : fleets) w.fleets.add(l.copy());
            w.supply = supply.clone();
            w.doctrines = copy(doctrines); w.hand = copy(hand); w.deck = copy(deck); w.choices = copy(choices);
            w.dilemma = dilemma.clone(); w.bounty = bounty.clone(); w.forts = new TreeSet<>(forts);
            w.lamps = lamps; w.hush = hush; w.event = event; w.commandUsed = commandUsed; w.pending = pending;
            w.victories = victories.clone(); w.winner = winner; w.quiet = true;
            return w;
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Fleet {
        public int id, side, world, units, max;
        public boolean done, shaken, saved;
        /** Standing orders when attacked: hold, counter or elastic. */
        public String stance = "hold";
        /** Where the other side last saw this Fleet, and its strength then. */
        public int seenWorld, seenUnits, seenRound;

        Fleet copy() {
            Fleet l = new Fleet();
            l.id = id; l.side = side; l.world = world; l.units = units; l.max = max;
            l.done = done; l.shaken = shaken; l.saved = saved; l.stance = stance;
            return l;
        }
    }

    /** One intended order, for the AI and its intercepted plans. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Order {
        public int fleet, world, from;
        public String kind;

        public Order() {}

        Order(int fleet, String kind, int world, int from) {
            this.fleet = fleet; this.kind = kind; this.world = world; this.from = from;
        }
    }

    /** An order suggested to a player. card is a tactic worth playing with it, or -1. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Hint {
        public int fleet, world, card = -1;
        /** attack, move, muster or dig. */
        public String kind;
    }

    /** A battle after its opening volley, waiting for the attacker's decision. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Pending {
        public int fleet, world, guard = -1, card = -1, attack, defence, attackDie, defenceDie, before;
        public boolean gift, command;
        public Map<String, Integer> attackParts = new LinkedHashMap<>(), defenceParts = new LinkedHashMap<>();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Report {
        public int id, round, side, fleet = -1, from = -1, to = -1;
        /** The other side could not see this when it happened. */
        public boolean hidden;
        /** move, battle, muster, dig, news, chapter or duel. */
        public String kind, text;
        public Fight fight;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Fight {
        public int guard = -1, attack, defence, attackDie, defenceDie, attackDie2, defenceDie2, attackTotal,
            defenceTotal, attackLoss, defenceLoss, attackLeft, defenceLeft, lamps;
        public String order, stance;
        public boolean won, withdrew, captured, vesper, attackBroke, defenceBroke;
        public Map<String, Integer> attackParts = new HashMap<>(), defenceParts = new HashMap<>();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Duel {
        public List<Integer> lance = new ArrayList<>(), flag = new ArrayList<>();
    }

    static War newWar() {
        War war = new War();
        Arrays.fill(war.owner, VesperRules.NEUTRAL);
        return war;
    }
}
