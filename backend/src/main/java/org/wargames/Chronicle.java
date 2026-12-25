package org.wargames;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.wargames.GameSessionController.Room;

/**
 * The war retold as a story, one short entry per finished round. Entries are written from
 * public facts only (battles, the Ring's burden, heroes' deeds), never from hidden movement.
 * Each entry starts as a template draft; ChronicleAi may later rewrite it in a richer voice.
 */
final class Chronicle {
    private Chronicle() {}

    /** Something that happened in public, recorded as it happens. */
    public static class Fact {
        public int round;
        public String kind;
        public String a;
        public String b;
        public String place;
        public String detail;

        public Fact() {}

        Fact(int round, String kind, String a, String b, String place, String detail) {
            this.round = round;
            this.kind = kind;
            this.a = a;
            this.b = b;
            this.place = place;
            this.detail = detail;
        }
    }

    public static class Entry {
        public int round;
        public String text;
        /** "draft" (template) or "ai" (rewritten). */
        public String source;
        /** The facts the entry tells, kept so the AI writer can retell them. */
        public List<String> facts = new ArrayList<>();
        public boolean last;

        public Entry() {}
    }

    static void record(Room room, String kind, String a, String b, String place, String detail) {
        if (!"campaign".equals(room.status)) return;
        room.roundFacts.add(new Fact(room.round, kind, a, b, place, detail));
    }

    /**
     * Writes entries for every round that has finished (and the last one once the war is won).
     * Older saves start their chronicle from the current round.
     */
    static void update(Room room) {
        if (!"campaign".equals(room.status) || room.round < 1) return;
        if (room.chronicledThrough == null) room.chronicledThrough = Math.max(0, room.round - 1);
        int through = room.winner != null ? room.round : room.round - 1;
        for (int round = room.chronicledThrough + 1; round <= through; round++) {
            int r = round;
            List<Fact> facts = room.roundFacts.stream().filter(fact -> fact.round == r).toList();
            Entry entry = new Entry();
            entry.round = round;
            entry.last = room.winner != null && round == through;
            entry.text = tell(round, facts, entry.last ? room.winner : null);
            entry.source = "draft";
            entry.facts = facts.stream().map(Chronicle::plain).toList();
            if (entry.last) entry.facts = append(entry.facts, "The war ended: " + room.winner + " won.");
            room.chronicle.add(entry);
            room.roundFacts.removeIf(fact -> fact.round == r);
        }
        room.chronicledThrough = Math.max(room.chronicledThrough, through);
    }

    private static List<String> append(List<String> list, String item) {
        List<String> copy = new ArrayList<>(list);
        copy.add(item);
        return copy;
    }

    // ------------------------------------------------------------------ the template writer

    private static final String[] ORDINALS = {"first", "second", "third", "fourth", "fifth", "sixth",
        "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth",
        "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"};

    static String ordinal(int n) {
        return n >= 1 && n <= ORDINALS.length ? ORDINALS[n - 1] : n + "th";
    }

    static String tell(int round, List<Fact> facts, String winner) {
        Random random = new Random(round * 7919L + facts.size());
        StringBuilder story = new StringBuilder(opener(round, random));
        if (facts.isEmpty() && winner == null) {
            story.append(' ').append(pick(random,
                "The armies moved in secret, and no swords were drawn.",
                "A wary quiet lay over the land; scouts watched, and no one struck.",
                "The hosts marched under cloud and shadow, and the war held its breath."));
            return story.toString();
        }
        int told = 0;
        for (Fact fact : facts) {
            String line = line(fact, random);
            if (line == null) continue;
            story.append(' ').append(line);
            told++;
        }
        if (told == 0 && winner == null) story.append(" The war went on in the shadows.");
        if (winner != null) story.append(' ').append(ending(facts, winner));
        return story.toString();
    }

    private static String opener(int round, Random random) {
        if (round == 1) return "So the war began.";
        return pick(random,
            "The " + ordinal(round) + " day of the war dawned.",
            "Dawn broke on the " + ordinal(round) + " day of the war.",
            "The war entered its " + ordinal(round) + " round.");
    }

    private static String where(Fact fact) {
        return fact.place == null || fact.place.isBlank() ? "in the wilds" : fact.place;
    }

    private static String line(Fact fact, Random random) {
        String place = where(fact);
        switch (fact.kind) {
            case "battle-won":
                return pick(random,
                    fact.a + " fell upon " + fact.b + " " + place + " and drove them back.",
                    fact.a + " struck at " + fact.b + " " + place + ", and " + fact.b + "'s line gave way.",
                    "Steel rang " + place + " as " + fact.a + " overcame " + fact.b + ".");
            case "battle-slew":
                return pick(random,
                    fact.a + " met " + fact.b + " " + place + ", and there " + fact.b + " fell.",
                    fact.b + " made a last stand " + place + ", and fell before " + fact.a + ".");
            case "battle-repelled":
                return pick(random,
                    fact.a + " attacked " + fact.b + " " + place + " but was thrown back.",
                    fact.b + " held firm " + place + ", and " + fact.a + "'s assault broke against them.");
            case "battle-even":
                return pick(random,
                    fact.a + " and " + fact.b + " fought " + place + ", and neither gave way.",
                    "Blood was spilled on both sides " + place + " as " + fact.a + " and " + fact.b + " met.");
            case "battle-perished":
                return fact.a + " hurled the last of their strength at " + fact.b + " " + place + ", and perished.";
            case "siege-held":
                return pick(random,
                    fact.a + " assailed the walls of " + fact.b + ", but " + fact.b + " held.",
                    "The gates of " + fact.b + " stood fast against " + fact.a + ".");
            case "siege-damaged":
                return pick(random,
                    fact.a + " battered " + fact.b + ", and its garrison dwindled.",
                    "Fire and stone fell on " + fact.b + " as " + fact.a + " pressed the siege.");
            case "siege-captured":
                return pick(random,
                    fact.b + " fell to " + fact.a + ", and a new banner flew over its walls.",
                    fact.a + " broke the last defenders of " + fact.b + " and took the stronghold.");
            case "ring-worn":
                return pick(random,
                    fact.a + " slipped on the Ring and vanished from sight.",
                    "The Ring's whisper grew; " + fact.a + " put it on and was gone.");
            case "ring-rest":
                return fact.a + " rested among friends, and the weight of the Ring eased a little.";
            case "eye":
                return switch (fact.detail == null ? "" : fact.detail) {
                    case "6" -> "Far in the east, the Eye glanced westward, and for a moment " + fact.a + " was seen.";
                    case "9" -> "The Eye stirred in Barad-dûr, and no mountain or forest could hide " + fact.a + " any longer.";
                    case "12" -> "Then the Eye found the Ring-bearer, and " + fact.a + " stood naked to its gaze.";
                    default -> null;
                };
            case "ability":
                return abilityLine(fact);
            case "ward":
                return fact.a + " stood firm, and " + fact.b + " could not pass.";
            case "trouble":
                return pick(random,
                    "On the " + fact.detail + " trouble found " + fact.a + ": " + lowerFirst(fact.b) + ".",
                    fact.a + " had a hard day on the " + fact.detail + ", and those who were there still speak of it as \"" + fact.b + "\".");
            case "fell":
                return null; // told by the battle that caused it
            default:
                return null;
        }
    }

    /** "A false scent" reads as "a false scent" mid-sentence; names keep their capital. */
    private static String lowerFirst(String title) {
        for (String word : new String[] {"A ", "An ", "The "}) {
            if (title.startsWith(word)) return Character.toLowerCase(title.charAt(0)) + title.substring(1);
        }
        return title;
    }

    private static String abilityLine(Fact fact) {
        String key = fact.detail == null ? "" : fact.detail;
        return switch (key) {
            case Heroes.CHARGE -> fact.a + " cried \"Forth Eorlingas!\" and the Rohirrim charged.";
            case Heroes.DEAD -> fact.a + " summoned the Dead of Dunharrow to war.";
            case Heroes.VOICE -> "The Voice of " + fact.a + " crept into the hearts of his foes.";
            case Heroes.RALLY -> "The horn-call of Buckland rang out, and " + fact.a + "'s company grew.";
            case Heroes.MIRROR -> fact.a + " looked into the Mirror, and hidden things were laid bare.";
            case Heroes.EYE -> "The Lidless Eye turned its full gaze upon the land.";
            case Heroes.STING -> "Sting glowed blue in " + fact.a + "'s hand, and hidden enemies were found.";
            default -> fact.a + " called upon " + (fact.b == null ? "their strength" : fact.b) + ".";
        };
    }

    private static String ending(List<Fact> facts, String winner) {
        boolean destroyed = facts.stream().anyMatch(fact -> "ring-destroyed".equals(fact.kind));
        boolean seized = facts.stream().anyMatch(fact -> "ring-seized".equals(fact.kind));
        if (destroyed) return "And in the fires of Mount Doom the Ring was unmade; the Shadow passed, and the Free Peoples were saved.";
        if (seized) return "So the Ring passed into the hands of the Enemy, and darkness fell over Middle-earth.";
        if ("Sauron's Forces".equals(winner)) return "So every stronghold of the West fell under the Shadow, and the war was lost.";
        return "And so the war ended in victory for the " + winner + ".";
    }

    /** One fact in plain words, for the AI writer. */
    static String plain(Fact fact) {
        String place = where(fact);
        return switch (fact.kind) {
            case "battle-won" -> fact.a + " attacked " + fact.b + " " + place + " and won; " + toll(fact, fact.b + " lost a unit") + ".";
            case "battle-even" -> fact.a + " attacked " + fact.b + " " + place + "; neither side won. " + toll(fact, "") + ".";
            case "battle-slew" -> fact.a + " attacked " + fact.b + " " + place + "; " + fact.b + " was killed.";
            case "battle-repelled" -> fact.a + " attacked " + fact.b + " " + place + " and was beaten back; " + toll(fact, fact.a + " lost a unit") + ".";
            case "battle-perished" -> fact.a + " attacked " + fact.b + " " + place + " and was killed.";
            case "siege-held" -> fact.a + " besieged the stronghold " + fact.b + "; the walls held" + (fact.detail == null || fact.detail.isEmpty() ? "" : "; " + fact.detail) + ".";
            case "siege-damaged" -> fact.a + " besieged the stronghold " + fact.b + "; " + toll(fact, "its garrison lost a unit") + ".";
            case "siege-captured" -> fact.a + " captured the stronghold " + fact.b + ".";
            case "ring-worn" -> fact.a + " put on the One Ring to hide.";
            case "ring-rest" -> fact.a + " rested and the Ring's burden eased.";
            case "eye" -> "Sauron's Eye grew stronger (burden " + fact.detail + "/12) and sensed " + fact.a + ".";
            case "ability" -> fact.a + " used the ability \"" + fact.b + "\".";
            case "trouble" -> fact.a + " met trouble on the " + fact.detail + " (" + fact.b + ").";
            case "ward" -> fact.a + " lost a battle against " + fact.b + " but suffered no loss (You shall not pass).";
            case "ring-destroyed" -> "The Ring was destroyed in Mount Doom.";
            case "ring-seized" -> "The Ring-bearer fell and Sauron's Forces seized the Ring.";
            default -> fact.kind + ": " + fact.a;
        };
    }

    /** Risk-style attacks record what they cost; in older games a battle always cost one unit. */
    private static String toll(Fact fact, String before) {
        return fact.detail == null ? before : fact.detail.isEmpty() ? "nobody was lost" : fact.detail;
    }

    private static String pick(Random random, String... options) {
        return options[random.nextInt(options.length)];
    }
}
