package org.wargames;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.List;

/** The saved state of a game of The Iron Throne, stored as JSON in game_sessions. */
final class ThronesState {
    record Truce(String from, String to, int through) {}

    private ThronesState() {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Room {
        public int rulesVersion;
        public TurnClock clock = new TurnClock();
        public GameAccess access = new GameAccess();
        public String code;
        /** lobby, campaign or over. */
        public String status = "lobby";
        public String hostTokenHash;
        public String hostName;
        public String createdAt;
        public double mapWidthMiles;
        /** Which Westeros map the positions are on; 0 is the first, 2:1 one. */
        public int mapVersion;
        public int roundLimit;
        /** When nobody claims the Dead, the server plays them. */
        public boolean computerDead;
        /** Table talk the host chose: off, text, voice or both (null on older saves: text). */
        public String chatMode;
        public int round;
        public int turnIndex;
        public List<String> turnOrderIds = new ArrayList<>();
        public List<House> houses = new ArrayList<>();
        public List<Castle> castles = new ArrayList<>();
        public List<Coalition> coalitions = new ArrayList<>();
        public List<Truce> truces = new ArrayList<>();
        public List<Invite> invites = new ArrayList<>();
        /** Set once Winter first falls, so everyone sees the Long Night begin. */
        public boolean longNight;
        public int coalitionCount;
        public List<String> events = new ArrayList<>();
        /** The round in which Winter begins; Fate can bring it sooner. */
        public int winterRound = ThronesRules.DEFAULT_WINTER_ROUND;
        /** Map y % above which the ground is snow. Starts at the Wall and creeps south. */
        public double snowLine = ThronesRules.SNOW_LINE_START;
        public List<String> fateDeck = new ArrayList<>();
        public String fate;
        public int fateRound;
        public boolean wallBreached;
        public boolean iceDragon;
        public boolean dragonsHatched;
        public List<String> winners = new ArrayList<>();
        public String winnerText;
        public BattleLog lastBattle;
        public int battleCount;
        /** Risk-style battles (see Battle.clash). Games from before them keep their old dice. */
        public boolean riskBattles;
        /** The attack its attacker may still press; null when there is none. */
        public Battle.Attack attack;
        /** Bigger armies and garrisons that win units back (see Reinforcements). Older games keep theirs. */
        public boolean replenish;
        /** A castle just captured, where the captor may still leave units; null when there is none. */
        public Reinforcements.Hold hold;
        /** Clashes rolled since this game was loaded, which no screen has shown yet. */
        transient int freshClashes;
        /** Bumped whenever a Fate card is drawn, so clients can show each new card once. */
        public int fateCount;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class House {
        public String id;
        public String name;
        public String seat;
        public List<String> heirs = new ArrayList<>();
        public int heirIndex;
        public String leader;
        public int units;
        public int initialUnits;
        public double x;
        public double y;
        public int gold;
        public String playerName;
        public String playerTokenHash;
        public boolean claimed;
        /** Played by the server (the Dead only). */
        public boolean ai;
        /** "easy" or "hard" when a bot plays this house; it competes like a player. */
        public String bot;
        public boolean alive;
        /** The leader fell this turn: the house's turn ends and the heir acts next round. */
        public boolean fell;
        public boolean hidden;
        public int visibleUntilRound = -1;
        public String terrain = "plains";
        public boolean moved;
        public boolean attacked;
        public String breach;
        public boolean pressed;
        public int attacksLeft = 1;
        public double movementMax = ThronesRules.MOVEMENT_POINTS;
        public double movementRemaining = ThronesRules.MOVEMENT_POINTS;
        public int recruitedThisTurn;
        public boolean powerUsed;
        public boolean screamers;
        /** Set when this house leaves a coalition: attacks on its former allies this turn get the Red Wedding bonus. */
        public List<String> redWeddingTargets = new ArrayList<>();
        /** After leaving a coalition, the house can't join or invite anyone until after this round. */
        public int oathbreakerUntil;
        /** A Royal Wedding binds the house to its coalition until after this round. */
        public int lockedUntil;
        /** Fought the Dead during the Long Night while in a coalition: a sworn bond (see ThronesGame.sworn). */
        public boolean forged;
        public List<String> dragons = new ArrayList<>();
        /** The side of the Wall the party came from when it stepped onto it: -1 north, 1 south. */
        public int wallFrom;
        /** The last road or river march, shown on the map. */
        public Travel.March march;
        /** On a road or river since its last turn: seen by everyone until its next turn. */
        public boolean onWay;
        /** Trouble on the road waiting for the player's answer. */
        public Travel.Trouble trouble;
        /** One fewer die in the next battle. */
        public boolean shaken;
        /** Movement points missing from the next turn. */
        public int weary;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Castle {
        public String id;
        public String name;
        public String kind;
        public String region;
        public double x;
        public double y;
        /** A house id, or "neutral". */
        public String owner;
        public int units;
        public int initialUnits;
        public boolean great;
        public boolean port;
        /** Who has held it, and for how many of their turns in a row: holdings grow the longer they're held. */
        public String heldBy;
        public int heldTurns;
    }

    /** Houses sworn together: they can't attack each other, see each other's armies and win together. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Coalition {
        public String id;
        public List<String> members = new ArrayList<>();
        public int sinceRound;

        public Coalition() {}

        Coalition(String id, int sinceRound) {
            this.id = id;
            this.sinceRound = sinceRound;
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Invite {
        public String from;
        public String to;
        public boolean royal;

        public Invite() {}

        Invite(String from, String to, boolean royal) {
            this.from = from;
            this.to = to;
            this.royal = royal;
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class BattleLog {
        public int id;
        public int round;
        public String attackerId;
        public String attacker;
        public int attackerUnits;
        public boolean attackerFell;
        public String defenderId;
        public String defender;
        public Integer defenderUnits;
        public boolean defenderFell;
        public List<Integer> attackerDice = new ArrayList<>();
        public List<Integer> defenderDice = new ArrayList<>();
        public int attackerTotal;
        public int defenderTotal;
        public int attackerModifier;
        public int defenderModifier;
        public boolean attackerWon;
        /** For sieges: whether the castle fell; null for battles between armies. */
        public Boolean captured;
        /** The attacker's tactic, when it wasn't a plain assault. */
        public String tactic;
        public String note;
        /** Every clash of a Risk-style attack, in order; empty in games from before them. */
        public List<Battle.Clash> clashes = new ArrayList<>();
        /** The attacker may still press this attack. */
        public boolean open;
        /** Units each side brought to a Risk-style attack, and lost in it so far. */
        public int attackerStart;
        public int defenderStart;
        public int attackerLosses;
        public int defenderLosses;
        /** What shaped a Risk-style attack: powers, allies, dragons and places. */
        public List<String> notes = new ArrayList<>();

        /** Adds a clash; the losses and survivors are those of the whole attack so far. */
        void add(Battle.Clash clash) {
            clashes.add(clash);
            attackerDice = clash.attackerDice();
            defenderDice = clash.defenderDice();
            attackerLosses += clash.attackerLosses();
            defenderLosses += clash.defenderLosses();
            attackerUnits = clash.attackerUnits();
            defenderUnits = clash.defenderUnits();
            attackerFell = clash.attackerFell();
            if (captured != null) captured = clash.defenderFell();
            else defenderFell = clash.defenderFell();
            attackerWon = clash.defenderFell() || defenderLosses > attackerLosses;
        }
    }
}
