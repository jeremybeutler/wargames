package org.wargames;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.wargames.GameSessionController.Objective;
import org.wargames.GameSessionController.Party;
import org.wargames.GameSessionController.Room;

/**
 * Plays one War of the Ring turn for a bot party. Bots only know what a player on their team
 * would: enemy parties hidden in the mountains are invisible to them.
 *
 * <ul>
 *   <li><b>Ring-bearer:</b> heads for Mount Doom and destroys the Ring there (a hard bot waits a
 *       turn if the interceptors on the mountain would likely kill it).</li>
 *   <li><b>Free Peoples:</b> clear enemies near Mount Doom and the Ring-bearer, and escort it.</li>
 *   <li><b>Sauron's Forces:</b> a hard team keeps one party on Mount Doom; the rest hunt the
 *       Ring-bearer when it shows itself and take the weakest strongholds.</li>
 * </ul>
 *
 * Easy bots pick the nearest target, wander part of the way and take bad fights. Hard bots
 * weigh each fight by simulating the dice and only take good odds. AI bots let a language
 * model choose among their legal options ({@link WarAi}), and play as hard bots without it.
 */
final class WarBot {
    private static final Logger LOG = LoggerFactory.getLogger(WarBot.class);
    /** What a bot can do; the controller supplies the real rules. */
    interface Actions {
        /** Movement points to reach (x, y), or infinity if the move is not allowed. */
        double cost(Room room, Party party, double x, double y);

        /** The ground at (x, y), or null if it isn't known. */
        default String terrain(Room room, double x, double y) {
            return null;
        }

        void move(Room room, Party party, double x, double y);
        void attack(Room room, Party party, String targetId);
        void destroyRing(Room room, Party ringBearer);
        void endTurn(Room room);

        default void useAbility(Room room, Party party) {
            GameSessionController.applyAbility(room, party);
        }

        default void wearRing(Room room, Party ringBearer) {
            GameSessionController.applyWearRing(room, ringBearer);
        }

        /** Another clash of a Risk-style attack. */
        default void press(Room room, Party party) {
            GameSessionController.applyPress(room, party, GameSessionController::rollDie);
        }

        default void stop(Room room, Party party) {
            GameSessionController.applyStop(room, party);
        }

        /** Leaves units in a stronghold just captured. */
        default void hold(Room room, Party party, int units) {
            GameSessionController.applyHold(room, party, units);
        }

        default void rest(Room room, Party ringBearer) {
            GameSessionController.applyRest(room, ringBearer);
        }
    }

    static final String EASY = "easy";
    static final String HARD = "hard";
    static final String AI = "ai";
    private static final String FREE = "Free Peoples";

    private final Room room;
    private final Party bot;
    private final Actions actions;
    private final Random random;
    private final boolean hard;
    private Map<String, String> intents = Map.of();
    private List<String> journey = List.of();

    private WarBot(Room room, Party bot, Actions actions, Random random) {
        this.room = room;
        this.bot = bot;
        this.actions = actions;
        this.random = random;
        this.hard = !EASY.equals(bot.bot);
    }

    static void playTurn(Room room, Party bot, Actions actions, Random random) {
        new WarBot(room, bot, actions, random).play();
    }

    private void play() {
        try {
            leaveGarrison();
            if (!stillMyTurn()) return;
            if (destroyRingIfReady() || lightBeacon()) return;
            useStandingAbility();
            if (restIfWeary()) return;
            wearRingIfThreatened();
            if (attackHereIfWorthIt()) {
                finish();
                return;
            }
            if (hard && isRingBearer()) {
                sneakTowardMountDoom();
            } else {
                double[] goal = goal();
                if (goal != null && stillMyTurn() && !bot.moved) moveToward(goal[0], goal[1]);
            }
            if (!stillMyTurn()) return;
            if (destroyRingIfReady() || lightBeacon()) return;
            if (stillMyTurn() && !bot.attacked) attackHereIfWorthIt();
        } catch (RuntimeException refused) {
            // A move or attack the rules refuse just ends the bot's turn; the game must never stall.
            LOG.info("Bot {} stopped its turn early: {}", bot.name, refused.getMessage());
        }
        finish();
    }

    // ------------------------------------------------------------------ AI bots

    /** One thing an AI bot may do this turn: rest, or go to (x, y), which may be where it stands. */
    record Option(boolean rest, double x, double y, String text) {}

    /** What the AI is asked: the situation as the bot's team sees it, and its numbered options. */
    record Brief(List<Option> options, String prompt, String place) {}

    /** What a leader remembers: each AI ally's last words, by party id, and where its own last turns began. */
    record Memory(Map<String, String> intents, List<String> journey) {
        static final Memory NONE = new Memory(Map.of(), List.of());
    }

    /** The AI's answer. On Mount Doom, "attack" makes the Ring-bearer destroy the Ring. */
    record Choice(Option option, boolean attack, boolean ability, boolean wearRing, String intent) {}

    static Brief brief(Room room, Party bot, Actions actions, Memory memory) {
        WarBot mind = new WarBot(room, bot, actions, new Random());
        mind.intents = memory.intents();
        mind.journey = memory.journey();
        return mind.brief();
    }

    /** Plays the turn the AI chose. Anything it picked that the rules don't allow is skipped. */
    static void playChoice(Room room, Party bot, Actions actions, Random random, Choice choice) {
        new WarBot(room, bot, actions, random).play(choice);
    }

    private void play(Choice choice) {
        try {
            Option option = choice.option();
            if (option.rest()) {
                actions.rest(room, bot);
                return;
            }
            if (choice.ability() && abilityReady(Heroes.MIRROR, Heroes.EYE)
                || choice.ability() && abilityReady(Heroes.RALLY) && bot.units < bot.initialUnits) {
                actions.useAbility(room, bot);
            }
            if (choice.wearRing() && canWearRing()) actions.wearRing(room, bot);
            if (mapDistance(bot.x, bot.y, option.x(), option.y()) >= 0.3) actions.move(room, bot, option.x(), option.y());
            if (lightBeacon()) return;
            if (choice.attack() && stillMyTurn()) {
                if (isRingBearer() && GameSessionController.atMountDoom(room, bot)) {
                    actions.destroyRing(room, bot);
                    return;
                }
                String target = targetHere();
                if (target != null) {
                    if (choice.ability() && abilityReady(Heroes.CHARGE, Heroes.DEAD, Heroes.VOICE)) actions.useAbility(room, bot);
                    actions.attack(room, bot, target);
                    pressOn();
                }
            }
        } catch (RuntimeException refused) {
            LOG.info("AI bot {} stopped its turn early: {}", bot.name, refused.getMessage());
        }
        finish();
    }

    private boolean canWearRing() {
        return isRingBearer() && !bot.ringWorn && !bot.attacked && room.corruption < GameSessionController.BURDEN_MAX;
    }

    /** The enemy party or stronghold the bot stands on, or null. */
    private String targetHere() {
        return visibleEnemies().stream().filter(party -> GameSessionController.sameLocation(bot.x, bot.y, party.x, party.y))
            .map(party -> party.id).findFirst()
            .orElseGet(() -> room.objectives.stream().filter(city -> !city.owner.equals(bot.team)
                && GameSessionController.sameLocation(bot.x, bot.y, city.x, city.y)).map(city -> city.id).findFirst().orElse(null));
    }

    private Brief brief() {
        List<Option> options = new ArrayList<>();
        options.add(new Option(false, bot.x, bot.y, "Stay here." + regroupAt(bot.x, bot.y) + fightAt(bot.x, bot.y, false)));
        boolean safe = room.objectives.stream().anyMatch(city -> city.owner.equals(bot.team)
            && GameSessionController.sameLocation(bot.x, bot.y, city.x, city.y));
        if (isRingBearer() && safe && room.corruption > 0) {
            options.add(new Option(true, bot.x, bot.y, "Rest here this whole turn: the Ring's burden drops from "
                + room.corruption + " to " + Math.max(0, room.corruption - 2) + "."));
        }
        for (var site : GameSessionController.beacons(room)) {
            if (site.owner() == null && !isRingBearer()) addMarch(options, "the beacon at " + site.name(),site.x(),site.y());
        }
        addMarch(options, "Mount Doom", room.mountDoomX, room.mountDoomY);
        for (Party party : room.parties) {
            if (party == bot || !party.alive) continue;
            boolean friend = party.team.equals(bot.team);
            if (!friend && party.hidden) continue;
            addMarch(options, (friend ? "your ally " : "the enemy ") + party.name, party.x, party.y);
        }
        for (Objective city : room.objectives) {
            addMarch(options, (city.owner.equals(bot.team) ? "your side's stronghold " : "the enemy stronghold ") + city.name, city.x, city.y);
        }
        // Anywhere else: a full march in any direction, for hiding, flanking or keeping away.
        for (int index = 0; index < COMPASS.length; index++) {
            double angle = index * Math.PI / 4;
            double far = bot.movementRemaining * 15 / room.mapWidthMiles * 100;
            addMarch(options, null, Math.max(1, Math.min(99, bot.x + far * Math.cos(angle))),
                Math.max(1, Math.min(99, bot.y + far * Math.sin(angle) * 2)));
        }
        return new Brief(options, prompt(options), GameSessionController.placeName(room, bot.x, bot.y));
    }

    /** Adds a march to a place (or, without a name, in a direction), or as far toward it as this turn's movement allows. */
    private void addMarch(List<Option> options, String name, double x, double y) {
        if (bot.moved || mapDistance(bot.x, bot.y, x, y) < 0.3) return;
        double cost = actions.cost(room, bot, x, y);
        boolean arrives = cost <= bot.movementRemaining + 0.0001;
        double reach = 1;
        if (!arrives) {
            double low = 0;
            double high = 1;
            for (int step = 0; step < 12; step++) {
                double t = (low + high) / 2;
                if (actions.cost(room, bot, lerp(bot.x, x, t), lerp(bot.y, y, t)) <= bot.movementRemaining + 0.0001) low = t;
                else high = t;
            }
            reach = low;
        }
        double toX = lerp(bot.x, x, reach);
        double toY = lerp(bot.y, y, reach);
        if (mapDistance(bot.x, bot.y, toX, toY) < 0.3) return;
        String ground = actions.terrain(room, toX, toY);
        String ends = ground == null || arrives && name != null ? "" : " You end " + GameSessionController.placeName(room, toX, toY)
            + " on " + ground.replace('-', ' ') + " ground.";
        if (name == null) {
            options.add(new Option(false, toX, toY, "March " + compass(x - bot.x, (y - bot.y) * 0.5) + "." + ends + dangerAt(toX, toY)));
            return;
        }
        options.add(new Option(false, toX, toY, "March to " + name + (arrives ? ": you arrive this turn." + regroupAt(x, y) + fightAt(x, y, true)
            : String.format(java.util.Locale.ROOT, ": about %d turns away, you get %.0f%% of the way.",
                (int) Math.ceil(cost / bot.movementMax), reach * 100)) + ends + dangerAt(toX, toY)));
    }

    /** What ending the turn at this spot wins back, for an army that has lost units. */
    private String regroupAt(double x, double y) {
        double fromX = bot.x;
        double fromY = bot.y;
        try {
            bot.x = x;
            bot.y = y;
            int back = GameSessionController.regrouping(room, bot);
            return back == 0 ? "" : " Ending your turn here without attacking wins back " + back + (back == 1 ? " unit." : " units.");
        } finally {
            bot.x = fromX;
            bot.y = fromY;
        }
    }

    /** What an attack at this spot would be, with the odds. Enemies the bot's team can't see are not mentioned. */
    private String fightAt(double x, double y, boolean moving) {
        if (isRingBearer() && mapDistance(x, y, room.mountDoomX, room.mountDoomY) <= GameSessionController.MOUNT_DOOM_REACH) {
            List<Party> guards = visibleEnemies().stream().filter(enemy -> GameSessionController.atMountDoom(room, enemy)).toList();
            return " Attack = destroy the Ring and win the war" + (guards.isEmpty() ? " (no enemy is seen there)."
                : String.format(java.util.Locale.ROOT, ", if you survive one fight each with %s: about %.0f%%.",
                    String.join(", ", guards.stream().map(guard -> guard.name).toList()), 100 * survival(guards)));
        }
        Party defender = visibleEnemies().stream()
            .filter(enemy -> GameSessionController.sameLocation(x, y, enemy.x, enemy.y)).findFirst().orElse(null);
        Objective city = defender != null ? null : room.objectives.stream().filter(place -> !place.owner.equals(bot.team)
            && GameSessionController.sameLocation(x, y, place.x, place.y)).findFirst().orElse(null);
        if (defender == null && city == null) return "";
        // In a Risk-style battle a follow-up clash can't fell the Ring-bearer; it can only break the army.
        boolean scatter = room.riskBattles && GameSessionController.isRingBearer(room, defender) && defender.units > 0;
        String text = String.format(java.util.Locale.ROOT, " Attack = fight %s, %.0f%% to %s",
            defender != null ? defender.name : city.name, 100 * odds(defender, city, moving, null),
            !room.riskBattles ? "win" : (city != null ? "capture it" : scatter ? "destroy the whole army around the bearer" : "defeat it")
                + " this turn, pressing the attack");
        if (abilityReady(Heroes.CHARGE, Heroes.DEAD, Heroes.VOICE)) {
            text += String.format(java.util.Locale.ROOT, " (%.0f%% with your ability)",
                100 * odds(defender, city, moving, Heroes.of(bot).key()));
        }
        int left = defender != null ? defender.units : city.units;
        if (room.riskBattles) return text + "; it has " + left + (left == 1 ? " unit left." : " units left.");
        return text + (left > 0 ? "; a win removes 1 of its " + left + " units."
            : defender != null ? "; a win defeats it." : "; a win captures it.");
    }

    /** The Ring-bearer's chance to outlive one fight with each guard on Mount Doom, where it defends at -1. */
    private double survival(List<Party> guards) {
        String terrain = bot.terrain;
        int units = bot.units;
        try {
            bot.terrain = "mount-doom";
            // chances[n]: alive with n units left
            double[] chances = new double[units + 1];
            chances[units] = 1;
            for (Party guard : guards) {
                double[] next = new double[units + 1];
                for (int left = 0; left <= units; left++) {
                    if (chances[left] == 0) continue;
                    bot.units = left;
                    if (room.riskBattles) {
                        GameSessionController.Sides sides = GameSessionController.sides(room, guard, bot, null, Battle.Tactic.ASSAULT);
                        double[] after = Battle.defenderAfter(guard.units, left, sides.attack(), sides.defense());
                        for (int n = 0; n <= left; n++) next[n] += chances[left] * after[n];
                        continue;
                    }
                    GameSessionController.Matchup m = GameSessionController.matchup(room, guard, bot, null);
                    double lose = winOdds(m.attackDice(), m.attackModifier(), m.defenseDice(), m.defenseModifier());
                    next[left] += chances[left] * (1 - lose);
                    if (left > 0) next[left - 1] += chances[left] * lose;
                }
                chances = next;
            }
            return java.util.Arrays.stream(chances).sum();
        } finally {
            bot.terrain = terrain;
            bot.units = units;
        }
    }

    /** The true odds of an attack, leaders' abilities included. */
    private double odds(Party defender, Objective city, boolean moving, String charge) {
        boolean moved = bot.moved;
        String readied = bot.charge;
        try {
            bot.moved = moved || moving;
            bot.charge = charge;
            if (room.riskBattles) return riskOdds(defender, city, Battle.Tactic.ASSAULT).win();
            GameSessionController.Matchup m = GameSessionController.matchup(room, bot, defender, city);
            return winOdds(m.attackDice(), m.attackModifier(), m.defenseDice(), m.defenseModifier());
        } finally {
            bot.moved = moved;
            bot.charge = readied;
        }
    }

    private String dangerAt(double x, double y) {
        if (!isRingBearer()) return "";
        long near = visibleEnemies().stream().filter(enemy -> mapDistance(x, y, enemy.x, enemy.y) < ENEMY_REACH * 1000 / room.mapWidthMiles).count();
        return near == 0 ? " No seen enemy could reach you there next turn." : " " + near + " seen enemy part" + (near == 1 ? "y" : "ies") + " could reach you there.";
    }

    /**
     * The situation in the character's own eyes: who they are, what is at stake, how the world
     * works, what they know, and what they can do. It explains; it does not tell them what to do.
     */
    private String prompt(List<Option> options) {
        boolean free = FREE.equals(bot.team);
        Party bearer = GameSessionController.ringBearer(room);
        String bearerName = bearer == null ? "the Ring-bearer" : bearer.name;
        StringBuilder text = new StringBuilder("You are ").append(bot.name).append(", ").append(Characters.nature(bot.name))
            .append(" This is the War of the Ring, played out on a map of Middle-earth. Think and act as ").append(bot.name)
            .append(" would, wholeheartedly trying to win.\n\nWHAT IS AT STAKE\n");
        if (isRingBearer()) text.append("You carry the One Ring. If you bring it to Mount Doom and destroy it there, the Free Peoples win the war. If you fall, Sauron takes the Ring and everything is lost. ");
        else if (free) text.append("You fight for the Free Peoples. ").append(bearerName).append(" carries the One Ring. If ").append(bearerName)
            .append(" brings it to Mount Doom and destroys it there, you all win, even if you yourself have fallen. If ").append(bearerName).append(" falls, everything is lost. ");
        else text.append("You fight for Sauron's Forces. ").append(bearerName).append(" carries the One Ring toward Mount Doom. If it is destroyed there, your side loses for ever. If ")
            .append(bearerName).append(" falls, the Ring is Sauron's and you all win, even if you yourself have fallen. ");
        text.append("Sauron's Forces also win if they hold every stronghold. Your side wins or loses together.\n\nHOW THE WORLD WORKS\n")
            .append("- Each round every party takes one turn: one march, then one attack on a party or stronghold it has reached. On open plains a full march is about ")
            .append(Math.round(bot.movementMax * 15.0)).append(" miles for you; forest, mountains and ash are slower, and rivers cost extra.\n")
            .append(room.riskBattles
                ? "- Battles are fought in clashes. In each the attacker rolls up to 3 dice and the defender up to 2, one per unit, or one if there are none. The highest dice meet, then the second highest; each lower die loses its side a unit and ties go to the defender. After a clash the attacker may press on, until one goes against them. A side that loses a die with no units left falls, or is captured if it is a stronghold. The Ring-bearer can only fall in the first clash of an attack.\n"
                : "- In a battle each side rolls one die per unit, or one if it has none. The higher total wins and ties go to the defender. The loser loses a unit, or falls if it had none left. A stronghold is captured the same way.\n")
            .append(!room.replenish ? "" : "- An army that ends its turn on a stronghold its side holds, without attacking and with no enemy in sight there, "
                + "wins back up to " + Reinforcements.REGROUP + " units up to its current capacity. Garrisons win back 1 every second round. Whoever captures a stronghold may leave units to hold it.\n")
            .append("- Ending a march in mountains or on volcanic ash hides you from the enemy; forest and Mount Doom may. Enemies hide the same way. Meeting or fighting reveals both sides.\n")
            .append("- When the bearer moves to destroy the Ring, every enemy party on Mount Doom, seen or hidden, first fights the bearer once.\n")
            .append("- The Ring is a burden, now ").append(room.corruption).append(" of 12. It grows by 1 each round. At 6 the Eye reveals the bearer once. From 9 the land no longer hides the bearer. At 12 nothing hides the bearer, who also fights worse. ")
            .append("Wearing the Ring hides the bearer until the round ends but adds ").append(bearer != null && Heroes.has(bearer, Heroes.FAITHFUL) ? 1 : 2)
            .append(". A bearer who starts a turn on a friendly stronghold may rest there instead of marching or fighting, which takes away 2; only marching to one does not.\n");
        Heroes.Ability ability = Heroes.of(bot);
        if (ability != null) text.append("- Your gift, ").append(ability.title()).append(": ").append(ability.text(room.riskBattles))
            .append(!ability.active() ? " It always works." : bot.abilityUsed ? " You have already used it." : " You have not used it yet.").append("\n");

        text.append("\nWHAT YOU KNOW (round ").append(room.round).append(")\n");
        for (Party party : room.parties) {
            boolean friend = party.team.equals(bot.team);
            text.append("- ").append(party.name).append(party == bot ? " (you)" : friend ? " (ally)" : " (enemy)");
            if (!party.alive) {
                text.append(" has fallen.\n");
                continue;
            }
            if (party == bearer) text.append(", the Ring-bearer");
            if (!friend && party.hidden) text.append(": hidden, whereabouts unknown.\n");
            else {
                text.append(": ").append(party.units).append(room.replenish ? " of " + GameSessionController.capacity(room, party) + " units, " : party.units == 1 ? " unit, " : " units, ").append(where(party.x, party.y));
                if (friend) text.append(party.hidden ? ", hidden from the enemy" : ", in the enemy's sight");
                text.append(".\n");
            }
            String intent = friend && party != bot ? intents.get(party.id) : null;
            if (intent != null) text.append("  ").append(party.name).append(" last told you: \"").append(intent).append("\"\n");
        }
        for (Objective city : room.objectives) {
            text.append("- ").append(city.name).append(", a stronghold of ").append(city.owner).append(": garrison ").append(city.units)
                .append(", ").append(where(city.x, city.y)).append(".\n");
        }
        if (!journey.isEmpty()) text.append("Where your last turns began: ").append(String.join("; ", journey)).append(". Now you are ")
            .append(GameSessionController.placeName(room, bot.x, bot.y)).append(".\n");
        if (intents.get(bot.id) != null) text.append("On your last turn you said: \"").append(intents.get(bot.id)).append("\"\n");
        List<String> order = GameSessionController.turnOrder(room).stream().skip(room.turnIndex + 1L).map(party -> party.name).toList();
        text.append(order.isEmpty() ? "You act last this round.\n" : "Still to act this round after you: " + String.join(", ", order) + ".\n");
        List<String> news = news();
        if (!news.isEmpty()) text.append("\nWHAT HAS HAPPENED LATELY\n- ").append(String.join("\n- ", news)).append("\n");

        text.append("\nWHAT YOU CAN DO NOW\n");
        for (int index = 0; index < options.size(); index++) text.append(index + 1).append(". ").append(options.get(index).text()).append("\n");
        return text.append("\nConsider what matters most to your side, what the enemy is likely to do, and what your allies intend. Then answer with:\n")
            .append("intent: one short sentence in your own voice, telling your allies what you mean to do and why (only they hear it)\n")
            .append("option: the number of your choice\nattack: whether to make the attack or destroy the Ring, where that choice offers it\n")
            .append("ability: whether to use your gift now, if it is one you use once\nwearRing: whether to put on the Ring before you move, if you carry it").toString();
    }

    /** "near Edoras, 90 miles from you, 310 miles from Mount Doom" */
    private String where(double x, double y) {
        double miles = room.mapWidthMiles / 100;
        double fromYou = mapDistance(bot.x, bot.y, x, y);
        return GameSessionController.placeName(room, x, y)
            + (fromYou < 0.3 ? "" : ", " + Math.round(fromYou * miles) + " miles " + compass(x - bot.x, (y - bot.y) * 0.5) + " of you")
            + ", " + Math.round(mapDistance(x, y, room.mountDoomX, room.mountDoomY) * miles) + " miles from Mount Doom";
    }

    private static final String[] COMPASS = {"east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"};

    /** Map directions: x grows eastward and y southward. */
    private static String compass(double dx, double dy) {
        return COMPASS[Math.floorMod((int) Math.round(Math.atan2(dy, dx) / (Math.PI / 4)), 8)];
    }

    /** The latest events everyone at the table saw, from the campaign only (the lobby's name players). */
    private List<String> news() {
        int start = 0;
        for (int index = 0; index < room.events.size(); index++) {
            if (room.events.get(index).startsWith("Campaign begins")) start = index + 1;
        }
        if (start == 0) return List.of();
        return room.events.subList(Math.max(start, room.events.size() - 14), room.events.size());
    }

    private boolean lightBeacon() {
        if (!stillMyTurn() || isRingBearer()) return false;
        var site = GameSessionController.available(room,bot);
        if (site == null) return false;
        boolean burden = FREE.equals(bot.team) ? room.corruption >= 4 : room.corruption >= 3 && room.corruption < 12;
        if (!burden && room.armyGrowth && bot.units >= GameSessionController.capacity(room, bot)) return false;
        GameSessionController.signal(room,bot,site.name(),burden ? "burden" : "rally");
        finish();
        return true;
    }

    private void finish() {
        if (stillMyTurn()) actions.endTurn(room);
    }

    private boolean stillMyTurn() {
        if (room.winner != null || !bot.alive) return false;
        List<Party> order = GameSessionController.turnOrder(room);
        return room.turnIndex < order.size() && order.get(room.turnIndex) == bot;
    }

    // ------------------------------------------------------------------ the Ring

    private boolean isRingBearer() {
        return "frodo".equals(bot.id) && "frodo".equals(room.ringHolder);
    }

    private boolean destroyRingIfReady() {
        if (!isRingBearer() || !GameSessionController.atMountDoom(room, bot) || !stillMyTurn()) return false;
        if (hard && room.round < 30 && room.riskBattles) {
            if (survival(visibleEnemies().stream().filter(enemy -> GameSessionController.atMountDoom(room, enemy)).toList()) < 0.5) return false;
        } else if (hard && room.round < 30) {
            // Each interceptor on the mountain fights the Ring-bearer once; wait if that looks fatal.
            double survive = 1;
            int units = bot.units;
            for (Party enemy : visibleEnemies()) {
                if (!GameSessionController.atMountDoom(room, enemy)) continue;
                // The interceptor attacks; the Ring-bearer defends at -1 on the mountain.
                double lose = winOdds(Battle.dice(enemy), enemy.attackBoost, Math.max(1, units), -1);
                survive *= units > 0 ? 1 : 1 - lose;
                if (lose > 0.5) units -= 1;
            }
            if (survive < 0.5) return false;
        }
        actions.destroyRing(room, bot);
        return true;
    }

    // ------------------------------------------------------------------ abilities and the burden

    private boolean abilityReady(String... keys) {
        Heroes.Ability ability = Heroes.of(bot);
        if (ability == null || !ability.active() || bot.abilityUsed) return false;
        for (String key : keys) if (key.equals(ability.key())) return true;
        return false;
    }

    /** Abilities that don't wait for a fight. */
    private void useStandingAbility() {
        boolean use = false;
        if (abilityReady(Heroes.RALLY)) use = bot.units < bot.initialUnits;
        else if (abilityReady(Heroes.MIRROR)) use = room.round >= 2 && enemies().stream().anyMatch(party -> party.hidden);
        else if (abilityReady(Heroes.EYE)) {
            Party bearer = GameSessionController.ringBearer(room);
            use = bearer != null && bearer.hidden && room.round >= 3;
        }
        if (use && stillMyTurn()) actions.useAbility(room, bot);
    }

    /** Readies a charge-type ability just before an attack. */
    private void readyChargeForAttack() {
        if (abilityReady(Heroes.CHARGE, Heroes.DEAD, Heroes.VOICE) && (hard || random.nextBoolean())) {
            actions.useAbility(room, bot);
        }
    }

    /** A weary Ring-bearer on a friendly stronghold rests to ease the burden. */
    private boolean restIfWeary() {
        if (!isRingBearer() || bot.moved || bot.attacked || !stillMyTurn()) return false;
        if (room.corruption < (hard ? 8 : 10)) return false;
        boolean safe = room.objectives.stream().anyMatch(city -> city.owner.equals(bot.team)
            && GameSessionController.sameLocation(bot.x, bot.y, city.x, city.y));
        if (!safe) return false;
        actions.rest(room, bot);
        return true;
    }

    /** The Ring-bearer slips on the Ring when enemies it can see are within a march. */
    private void wearRingIfThreatened() {
        if (!isRingBearer() || bot.ringWorn || bot.attacked || !stillMyTurn()) return;
        if (room.corruption >= (hard ? 8 : 10)) return;
        boolean threatened = visibleEnemies().stream()
            .anyMatch(enemy -> mapDistance(bot.x, bot.y, enemy.x, enemy.y) < ENEMY_REACH);
        if (threatened && (hard || random.nextDouble() < 0.6)) actions.wearRing(room, bot);
    }

    // ------------------------------------------------------------------ fighting

    private List<Party> enemies() {
        return room.parties.stream().filter(party -> party.alive && !party.team.equals(bot.team)).toList();
    }

    /** Enemy parties this bot's team can see. */
    private List<Party> visibleEnemies() {
        return enemies().stream().filter(party -> !party.hidden).toList();
    }

    private boolean attackHereIfWorthIt() {
        if (bot.attacked || bot.forced || !stillMyTurn()) return false;
        Party defender = visibleEnemies().stream()
            .filter(party -> GameSessionController.sameLocation(bot.x, bot.y, party.x, party.y))
            .findFirst().orElse(null);
        if (defender != null) {
            if (worth(defender, null) < threshold(defender)) return false;
            readyChargeForAttack();
            actions.attack(room, bot, defender.id);
            pressOn();
            return true;
        }
        Objective stronghold = room.objectives.stream()
            .filter(city -> !city.owner.equals(bot.team) && GameSessionController.sameLocation(bot.x, bot.y, city.x, city.y))
            .findFirst().orElse(null);
        if (stronghold == null) return false;
        double odds = worth(null, stronghold);
        if (odds < threshold(null) && !(stronghold.units == 0 && odds > 0.3)) return false;
        readyChargeForAttack();
        actions.attack(room, bot, stronghold.id);
        pressOn();
        return true;
    }

    /**
     * How good a fight looks, from 0 to 1. In a Risk-style battle a whole attack trades several units,
     * so it is the enemy's share of the losses to expect, or the chance to win outright if that is better.
     */
    private double worth(Party defender, Objective city) {
        if (room.riskBattles) {
            Battle.Odds odds = riskOdds(defender, city, Battle.Tactic.ASSAULT);
            return Math.max(odds.trade(), odds.win());
        }
        return winOdds(Battle.dice(bot), bot.attackBoost, defender != null ? Battle.dice(defender) : Battle.dice(city),
            defender != null ? defenseModifier(defender) : 0);
    }

    private Battle.Odds riskOdds(Party defender, Objective city, Battle.Tactic tactic) {
        GameSessionController.Sides sides = GameSessionController.sides(room, bot, defender, city, tactic);
        return Battle.odds(bot.units, defender != null ? defender.units : city.units, sides.attack(), sides.defense(), true);
    }

    /** Presses a Risk-style attack while it still looks good, but never with only the leader left standing. */
    private void pressOn() {
        while (room.attack != null && room.attack.attackerId.equals(bot.id)) {
            String target = room.attack.targetId;
            Party defender = room.parties.stream().filter(party -> party.id.equals(target)).findFirst().orElse(null);
            Objective city = defender != null ? null
                : room.objectives.stream().filter(item -> item.id.equals(target)).findFirst().orElseThrow();
            double odds = worth(defender, city);
            // With nobody left defending, one good clash finishes it, and only a unit is at stake.
            boolean lastBlow = !isRingBearer() && (defender != null ? defender.units : city.units) == 0 && odds > 0.3;
            if (bot.units == 0 || !lastBlow && odds < (isRingBearer() ? 1.1 : hard ? 0.45 : threshold(defender))) {
                actions.stop(room, bot);
                return;
            }
            actions.press(room, bot);
        }
        leaveGarrison();
    }

    /** Leaves part of the army to hold a stronghold it has just taken. */
    private void leaveGarrison() {
        if (room.hold != null && room.hold.holderId.equals(bot.id)) actions.hold(room, bot, Reinforcements.botLeaves(bot.units));
    }

    /** How good the odds must be. The Ring-bearer never picks fights; Sauron risks more for the Ring. */
    private double threshold(Party target) {
        if (isRingBearer()) return 1.1;
        if (!hard) return 0.2 + random.nextDouble() * 0.25;
        if (target != null && "frodo".equals(target.id) && "frodo".equals(room.ringHolder)) return 0.35;
        return room.riskBattles ? 0.49 : 0.55;
    }

    private static int defenseModifier(Party defender) {
        return "volcanic".equals(defender.terrain) || "mount-doom".equals(defender.terrain) ? -1 : 0;
    }

    private double winOdds(int attackDice, int attackModifier, int defenseDice, int defenseModifier) {
        return Battle.winChance(attackDice, attackModifier, defenseDice, defenseModifier, random);
    }

    // ------------------------------------------------------------------ where to go

    private record Goal(double x, double y, double score) {}

    private double[] goal() {
        double doomX = room.mountDoomX;
        double doomY = room.mountDoomY;
        if (isRingBearer()) return new double[] {doomX, doomY};
        Party ringBearer = room.parties.stream()
            .filter(party -> "frodo".equals(party.id) && party.alive).findFirst().orElse(null);

        if (hard && !FREE.equals(bot.team) && this.bot == doomGuard()) {
            return new double[] {doomX, doomY};
        }
        double[] refuge = refuge();
        // Only a fair chance at the Ring itself is worth more than a rest.
        boolean ringInReach = !FREE.equals(bot.team) && "frodo".equals(room.ringHolder) && ringBearer != null
            && !ringBearer.hidden && worth(ringBearer, null) >= 0.35;
        if (refuge != null && !ringInReach) return refuge;

        List<Goal> goals = new ArrayList<>();
        for (var site : GameSessionController.beacons(room)) {
            if (site.owner() == null && !isRingBearer()) goals.add(new Goal(site.x(),site.y(),1.2));
        }
        for (Party enemy : visibleEnemies()) {
            double odds = worth(enemy, null);
            double value = 1;
            boolean isBearer = "frodo".equals(enemy.id) && "frodo".equals(room.ringHolder);
            if (isBearer) value = 6;
            if (FREE.equals(bot.team) && mapDistance(enemy.x, enemy.y, doomX, doomY) < 12) value = 3;
            if (FREE.equals(bot.team) && ringBearer != null && mapDistance(enemy.x, enemy.y, ringBearer.x, ringBearer.y) < 10) {
                value = Math.max(value, 2.5);
            }
            if (hard && odds < (isBearer ? 0.35 : room.riskBattles ? 0.49 : 0.5)) continue;
            goals.add(new Goal(enemy.x, enemy.y, value * odds));
        }
        for (Objective city : room.objectives) {
            if (city.owner.equals(bot.team)) continue;
            double odds = worth(null, city);
            // Sauron wins by holding every stronghold; the Free Peoples take them back only when handy.
            double value = FREE.equals(bot.team) ? 0.6 : 1.6;
            if (city.units == 0) value *= 1.5;
            if (hard && odds < (room.riskBattles ? 0.49 : 0.5) && city.units > 0) continue;
            goals.add(new Goal(city.x, city.y, value * Math.max(odds, 0.15)));
        }

        Goal best;
        if (hard) {
            best = goals.stream()
                .max(Comparator.comparingDouble(goal -> goal.score() / (1 + mapDistance(bot.x, bot.y, goal.x(), goal.y()) / 12)))
                .orElse(null);
        } else {
            // Easy bots go for whatever is closest, with a little randomness.
            best = goals.stream()
                .min(Comparator.comparingDouble(goal -> mapDistance(bot.x, bot.y, goal.x(), goal.y()) * (0.7 + random.nextDouble() * 0.6)))
                .orElse(null);
        }
        if (best != null) return new double[] {best.x(), best.y()};
        // Nothing worth chasing: the Free Peoples escort the Ring-bearer, Sauron's Forces close on Mount Doom.
        if (FREE.equals(bot.team) && ringBearer != null && ringBearer != bot) return new double[] {ringBearer.x, ringBearer.y};
        return new double[] {doomX, doomY};
    }

    /**
     * Where a worn-down army goes to regroup, or null while it can fight on. A hard bot falls back at half
     * strength, an easy one with no units left. Once there, either stays until it is whole.
     */
    private double[] refuge() {
        if (!room.replenish || bot.units >= GameSessionController.capacity(room, bot)) return null;
        if (GameSessionController.regrouping(room, bot) > 0) return new double[] {bot.x, bot.y};
        if (bot.units > (hard ? bot.initialUnits / 2 : 0)) return null;
        return room.objectives.stream().filter(city -> city.owner.equals(bot.team) && visibleEnemies().stream()
                .noneMatch(enemy -> GameSessionController.sameLocation(city.x, city.y, enemy.x, enemy.y)))
            .min(Comparator.comparingDouble(city -> mapDistance(bot.x, bot.y, city.x, city.y)))
            .map(city -> new double[] {city.x, city.y}).orElse(null);
    }

    /** A hard Sauron team keeps the living party nearest Mount Doom (not Sauron himself) on guard there. */
    private Party doomGuard() {
        if (!"frodo".equals(room.ringHolder)) return null;
        return room.parties.stream()
            .filter(party -> party.alive && party.team.equals(bot.team) && !"sauron".equals(party.id))
            .min(Comparator.comparingDouble(party -> mapDistance(party.x, party.y, room.mountDoomX, room.mountDoomY)))
            .orElse(null);
    }

    /** About how far (in % of map width) an enemy can march in one turn. */
    private static final double ENEMY_REACH = 20;

    /**
     * A hard Ring-bearer weighs a few headings toward Mount Doom and stops where it gains the
     * most ground while staying out of reach of the enemies it can see (staying put counts too).
     */
    private void sneakTowardMountDoom() {
        if (bot.moved || !stillMyTurn()) return;
        double doomX = room.mountDoomX;
        double doomY = room.mountDoomY;
        double here = mapDistance(bot.x, bot.y, doomX, doomY);
        double[] best = null;
        double bestScore = -danger(bot.x, bot.y);
        if (actions.cost(room, bot, doomX, doomY) <= bot.movementRemaining + 0.0001) {
            best = new double[] {doomX, doomY};
            bestScore = here - danger(doomX, doomY) + 1000; // Reaching the mountain wins outright.
        }
        for (int degrees : new int[] {0, -25, 25, -50, 50}) {
            double angle = Math.toRadians(degrees);
            // Rotate in true map proportions (y is half-scale), then back to map %.
            double dx = doomX - bot.x;
            double dy = (doomY - bot.y) * 0.5;
            double rx = dx * Math.cos(angle) - dy * Math.sin(angle);
            double ry = dx * Math.sin(angle) + dy * Math.cos(angle);
            double toX = Math.max(0, Math.min(100, bot.x + rx));
            double toY = Math.max(0, Math.min(100, bot.y + ry * 2));
            double low = 0;
            double high = 1;
            for (int step = 0; step < 10; step++) {
                double t = (low + high) / 2;
                if (actions.cost(room, bot, lerp(bot.x, toX, t), lerp(bot.y, toY, t)) <= bot.movementRemaining + 0.0001) low = t;
                else high = t;
            }
            double x = lerp(bot.x, toX, low);
            double y = lerp(bot.y, toY, low);
            double score = here - mapDistance(x, y, doomX, doomY) - danger(x, y);
            if (score > bestScore) {
                bestScore = score;
                best = new double[] {x, y};
            }
        }
        if (best != null && mapDistance(bot.x, bot.y, best[0], best[1]) >= 0.3) actions.move(room, bot, best[0], best[1]);
    }

    /** How exposed a stop is: closer and stronger visible enemies count for more. */
    private double danger(double x, double y) {
        double danger = 0;
        for (Party enemy : visibleEnemies()) {
            double distance = mapDistance(x, y, enemy.x, enemy.y);
            if (distance < ENEMY_REACH) danger += (ENEMY_REACH - distance) * 0.6 * Battle.dice(enemy);
        }
        return danger;
    }

    /** Moves to the goal if affordable, otherwise as far along the straight line as movement allows. */
    private void moveToward(double x, double y) {
        if (mapDistance(bot.x, bot.y, x, y) < 0.3) return;
        double reach = 1;
        double cost = actions.cost(room,bot,x,y);
        // A forced march can't attack, so it is only worth it to win the race to a beacon.
        boolean beacon = GameSessionController.beacons(room).stream()
            .anyMatch(site -> site.owner() == null && mapDistance(site.x(), site.y(), x, y) < 0.3);
        if (beacon && !isRingBearer() && !bot.forced && !bot.hidden
                && cost > bot.movementRemaining && cost <= bot.movementRemaining + 5) {
            GameSessionController.forceMarch(room,bot);
        }
        if (cost > bot.movementRemaining + 0.0001) {
            double low = 0;
            double high = 1;
            for (int step = 0; step < 16; step++) {
                double t = (low + high) / 2;
                if (actions.cost(room, bot, lerp(bot.x, x, t), lerp(bot.y, y, t)) <= bot.movementRemaining + 0.0001) low = t;
                else high = t;
            }
            reach = low;
        }
        if (!hard) reach *= 0.6 + random.nextDouble() * 0.4;
        double toX = lerp(bot.x, x, reach);
        double toY = lerp(bot.y, y, reach);
        if (mapDistance(bot.x, bot.y, toX, toY) < 0.3) return;
        actions.move(room, bot, toX, toY);
    }

    private static double lerp(double from, double to, double t) {
        return from + (to - from) * t;
    }

    /** Distance in % of map width (the map is half as tall as wide). */
    static double mapDistance(double x1, double y1, double x2, double y2) {
        return Math.hypot(x1 - x2, (y1 - y2) * 0.5);
    }
}
