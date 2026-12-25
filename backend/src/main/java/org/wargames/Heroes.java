package org.wargames;

import java.util.LinkedHashMap;
import java.util.Map;
import org.wargames.GameSessionController.Party;

/**
 * Each leader's signature ability, chosen by the leader that represents a party. Passive
 * abilities always apply; active ones are used once per game, on the party's own turn.
 */
final class Heroes {
    private Heroes() {}

    /** {@code riskText} is the text in games with Risk-style battles, where bonuses go on the highest die. */
    record Ability(String key, String title, String text, String riskText, boolean active) {
        String text(boolean riskBattles) {
            return riskBattles ? riskText : text;
        }
    }

    static final String STING = "sting";
    static final String FAITHFUL = "faithful";
    static final String RALLY = "rally";
    static final String CITADEL = "citadel";
    static final String CHARGE = "charge";
    static final String NAZGUL_BANE = "nazgul-bane";
    static final String RIDERS = "riders";
    static final String DEAD = "dead";
    static final String PASS = "pass";
    static final String AXE = "axe";
    static final String MIRROR = "mirror";
    static final String BOW = "bow";
    static final String FORD = "ford";
    static final String HUNT = "hunt";
    static final String VOICE = "voice";
    static final String EYE = "eye";
    static final String TERROR = "terror";

    /** Leader name → ability, in roster order (the rules sheet lists them this way). */
    static final Map<String, Ability> BY_LEADER = new LinkedHashMap<>();

    static {
        add("Frodo", STING, "Sting", "At the start of his turn, hidden enemies within about 120 miles are revealed.", false);
        add("Sam", FAITHFUL, "Faithful", "Putting on the Ring adds 1 to the Ring's burden instead of 2.", false);
        add("Merry", RALLY, "Horn-call of Buckland", "Once per game: win back 1 lost unit.", true);
        add("Pippin", CITADEL, "Guard of the Citadel", "Defends at +2 on every die on a Free Peoples stronghold.", false);
        add("Théoden", CHARGE, "Forth Eorlingas!", "Once per game: your next attack this turn gets +2 on every die.",
            "Once per game: +2 on the highest die for your whole next attack this turn.", true);
        add("Éowyn", NAZGUL_BANE, "No living man", "Attacks the Nazgûl (Khamûl and the Witch-king) at +2 on every die.", false);
        add("Éomer", RIDERS, "Riders of the Mark", "Attacks at +1 on every die after moving that turn.", false);
        add("Aragorn", DEAD, "Army of the Dead", "Once per game: your next attack this turn rolls 3 extra dice.",
            "Once per game: 3 extra dice for your whole next attack this turn. Keep the best three.", true);
        add("Gandalf", PASS, "You shall not pass", "The first battle Gandalf loses costs him nothing.",
            "The first clash that goes against Gandalf costs him nothing.", false);
        add("Gimli", AXE, "Axe of Durin", "Attacks strongholds at +1 on every die.", false);
        add("Galadriel", MIRROR, "The Mirror", "Once per game: reveal every hidden enemy where it stands.", true);
        add("Legolas", BOW, "Elven bow", "Attacks at +1 on every die.", false);
        add("Arwen", FORD, "Flight to the Ford", "+4 movement points every round.", false);
        add("Khamûl", HUNT, "Hunter of the Ring", "Attacks the Ring-bearer at +2 on every die.", false);
        add("Saruman", VOICE, "The Voice of Saruman", "Once per game: in your next attack this turn, the defender rolls 2 fewer dice (never fewer than 1).",
            "Once per game: defenders get −2 on their highest die for your whole next attack this turn.", true);
        add("Sauron", EYE, "The Lidless Eye", "Once per game: reveal the Ring-bearer and add 1 to the Ring's burden.", true);
        add("Witch-king", TERROR, "Terror of the Nazgûl", "Parties that fight him roll at −1 on every die.",
            "Parties that fight him get −1 on their highest die.", false);
    }

    private static void add(String leader, String key, String title, String text, boolean active) {
        add(leader, key, title, text, text.replace("on every die", "on the highest die"), active);
    }

    private static void add(String leader, String key, String title, String text, String riskText, boolean active) {
        BY_LEADER.put(leader, new Ability(key, title, text, riskText, active));
    }

    static Ability of(Party party) {
        return party == null ? null : BY_LEADER.get(party.name);
    }

    static boolean has(Party party, String key) {
        Ability ability = of(party);
        return ability != null && ability.key().equals(key);
    }

    /** Extra movement a leader brings every round. */
    static int movementBonus(Party party) {
        return has(party, FORD) ? 4 : 0;
    }
}
