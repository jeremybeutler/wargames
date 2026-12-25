package org.wargames;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.wargames.RiskBattleTest.dice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.function.IntSupplier;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.GameSessionController.Objective;
import org.wargames.GameSessionController.Party;
import org.wargames.GameSessionController.Room;

/** Risk-style battles in War of the Ring: pressing an attack, leaders' abilities and the Ring-bearer. */
class RiskWarTest {
    private static final Battle.Tactic ASSAULT = Battle.Tactic.ASSAULT;

    private static Room room() {
        Room room = new Room();
        room.code = "RISK01";
        room.status = "campaign";
        room.riskBattles = true;
        room.rulesVersion = 1;
        room.round = 1;
        room.ringHolder = "frodo";
        room.mapWidthMiles = 1000;
        room.mountDoomX = 81.5;
        room.mountDoomY = 67.5;
        room.parties.add(new Party("frodo", "Frodo", "Free Peoples", "Hobbits", 2, "Hobbiton", true, 14));
        room.parties.add(new Party("sauron", "Sauron", "Sauron's Forces", "Orcs", 4, "Barad-dûr", false, 12));
        room.parties.add(new Party("aragorn", "Aragorn", "Free Peoples", "Fellowship", 3, "Rivendell", false, 12));
        room.parties.add(new Party("saruman", "Saruman", "Sauron's Forces", "Uruk-hai", 3, "Isengard", false, 12));
        room.turnOrderIds = new ArrayList<>(List.of("sauron", "frodo", "saruman", "aragorn"));
        room.objectives.add(castle("edoras", 2, 40, 40));
        room.objectives.add(castle("gondor", 4, 90, 90));
        for (int index = 0; index < room.parties.size(); index++) at(room.parties.get(index), 10 + index * 5, 20);
        return room;
    }

    private static Objective castle(String id, int units, double x, double y) {
        Objective city = new Objective(id, id, id, "Free Peoples", units);
        city.x = x;
        city.y = y;
        return city;
    }

    private static void at(Party party, double x, double y) {
        party.x = x;
        party.y = y;
    }

    private static Party party(Room room, String id) {
        return room.parties.stream().filter(party -> party.id.equals(id)).findFirst().orElseThrow();
    }

    private static Party current(Room room) {
        return GameSessionController.turnOrder(room).get(room.turnIndex);
    }

    /** Brings two parties together and opens an attack with these dice. */
    private static void attack(Room room, String attacker, String defender, Battle.Tactic tactic, IntSupplier d6) {
        Party a = party(room, attacker);
        Party d = party(room, defender);
        at(a, d.x, d.y);
        room.turnIndex = room.turnOrderIds.indexOf(attacker);
        a.attacked = true;
        GameSessionController.startAttack(room, a, d, null, tactic, d6);
        GameSessionController.finishAction(room, a);
    }

    private static void attack(Room room, String attacker, String defender, IntSupplier d6) {
        attack(room, attacker, defender, ASSAULT, d6);
    }

    @Test
    void theAttackerPressesUntilAClashGoesAgainstThem() {
        Room room = room();
        attack(room, "sauron", "aragorn", dice(6, 5, 1, 3, 2));
        Party sauron = party(room, "sauron");
        Party aragorn = party(room, "aragorn");
        assertEquals(1, aragorn.units);
        assertEquals("sauron", current(room).id, "the turn waits for the choice");
        assertTrue(room.lastBattle.open);
        int id = room.lastBattle.id;

        // An even split isn't against the attacker.
        GameSessionController.applyPress(room, sauron, dice(6, 1, 1, 2));
        assertEquals(0, aragorn.units);
        assertNotNull(room.attack);

        GameSessionController.applyPress(room, sauron, dice(1, 1, 1, 6));
        assertEquals(3, sauron.units);
        assertTrue(aragorn.alive);
        assertNull(room.attack);
        assertFalse(room.lastBattle.open);
        assertEquals(id, room.lastBattle.id, "one battle, several clashes");
        assertEquals(3, room.lastBattle.clashes.size());
        assertEquals(1, room.lastBattle.attackerLosses);
        assertEquals(3, room.lastBattle.defenderLosses);
        assertEquals("frodo", current(room).id, "nothing left to do, so the turn moved on");
        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyPress(room, sauron, dice(6, 1)));
    }

    @Test
    void aLoneLeaderFallsToAFollowUpUnlessTheyCarryTheRing() {
        Room room = room();
        party(room, "aragorn").units = 1;
        attack(room, "sauron", "aragorn", dice(6, 6, 6, 1));
        assertNotNull(room.attack);
        GameSessionController.applyPress(room, party(room, "sauron"), dice(6, 6, 6, 1));
        assertFalse(party(room, "aragorn").alive);
    }

    @Test
    void theRingBearersArmyCanBePressedButOnlyAFreshAttackTakesTheirLife() {
        Room room = room();
        Party frodo = party(room, "frodo");
        frodo.units = 3;
        // Pressed like any army while it still has units...
        attack(room, "sauron", "frodo", dice(6, 6, 1, 2, 1));
        assertEquals(1, frodo.units);
        assertNotNull(room.attack);
        // ...but the attack ends the moment the last one is gone.
        GameSessionController.applyPress(room, party(room, "sauron"), dice(6, 6, 6, 1));
        assertEquals(0, frodo.units);
        assertTrue(frodo.alive);
        assertNull(room.attack);
        assertEquals("frodo", room.ringHolder);

        // Another party's attack is a fresh one, and Frodo now stands alone.
        attack(room, "saruman", "frodo", dice(6, 6, 6, 1));
        assertFalse(frodo.alive);
        assertEquals("sauron", room.ringHolder);
        assertEquals("Sauron's Forces", room.winner);
    }

    @Test
    void theRingBearerCannotDieInAFollowUpToTheirOwnAttackEither() {
        Room room = room();
        Party frodo = party(room, "frodo");
        party(room, "saruman").units = 2;
        attack(room, "frodo", "saruman", dice(6, 1, 5, 5));
        assertEquals(1, frodo.units);
        assertNotNull(room.attack);
        GameSessionController.applyPress(room, frodo, dice(1, 6));
        assertEquals(0, frodo.units);
        assertNull(room.attack);
        assertTrue(frodo.alive);
    }

    @Test
    void takingAStrongholdNeedsAClashAgainstBareWalls() {
        Room room = room();
        Party saruman = party(room, "saruman");
        Objective edoras = room.objectives.get(0);
        at(saruman, edoras.x, edoras.y);
        room.turnIndex = 2;
        saruman.attacked = true;
        GameSessionController.startAttack(room, saruman, null, edoras, ASSAULT, dice(6, 6, 1, 5, 5));
        assertEquals(0, edoras.units);
        assertEquals("Free Peoples", edoras.owner);
        assertEquals(Boolean.FALSE, room.lastBattle.captured);
        GameSessionController.applyPress(room, saruman, dice(6, 1, 1, 5));
        assertEquals("Sauron's Forces", edoras.owner);
        assertEquals(Boolean.TRUE, room.lastBattle.captured);
        assertTrue(room.events.contains("Saruman pressed the attack on edoras: 6-1-1 vs. 5. Saruman captured edoras."), room.events.toString());
        assertEquals("siege-captured", room.roundFacts.get(0).kind);
        assertEquals(1, room.roundFacts.size(), "the chronicle tells one attack once");
    }

    @Test
    void chargesLastTheWholeAttackAndNoLonger() {
        Room room = room();
        Party theoden = party(room, "aragorn");
        theoden.name = "Théoden";
        GameSessionController.applyAbility(room, theoden);
        attack(room, "aragorn", "saruman", dice(4, 1, 1, 5, 1));
        assertEquals(2, room.lastBattle.clashes.get(0).attackerBonus());
        assertEquals(Heroes.CHARGE, theoden.charge);
        GameSessionController.applyPress(room, theoden, dice(4, 1, 6, 6));
        assertEquals(2, room.lastBattle.clashes.get(1).attackerBonus());
        assertNull(theoden.charge);
        assertTrue(room.lastBattle.notes.contains("Forth Eorlingas!: +2 on the highest die"));
    }

    @Test
    void aragornSummonsThreeExtraDiceAndTheVoiceWeakensTheDefenders() {
        Room room = room();
        Party aragorn = party(room, "aragorn");
        aragorn.charge = Heroes.DEAD;
        assertEquals(3, GameSessionController.sides(room, aragorn, party(room, "saruman"), null, ASSAULT).attack().extra());
        Party saruman = party(room, "saruman");
        saruman.charge = Heroes.VOICE;
        assertEquals(-2, GameSessionController.sides(room, saruman, aragorn, null, ASSAULT).defense().bonus());
        saruman.shaken = true;
        assertEquals(-1, GameSessionController.sides(room, saruman, aragorn, null, ASSAULT).attack().bonus());
    }

    @Test
    void gandalfLosesNothingInTheFirstClashThatGoesAgainstHim() {
        Room room = room();
        Party gandalf = party(room, "aragorn");
        gandalf.name = "Gandalf";
        attack(room, "sauron", "aragorn", dice(6, 6, 6, 1, 1));
        assertEquals(3, gandalf.units);
        assertTrue(gandalf.abilityUsed);
        GameSessionController.applyPress(room, party(room, "sauron"), dice(6, 6, 6, 1, 1));
        assertEquals(1, gandalf.units);
    }

    @Test
    void aChargeThatFailsCostsOneMoreAndAProbeCannotBePressed() {
        Room room = room();
        attack(room, "sauron", "aragorn", Battle.Tactic.CHARGE, dice(1, 1, 1, 6, 6));
        assertEquals(1, party(room, "sauron").units);

        room = room();
        attack(room, "sauron", "aragorn", Battle.Tactic.PROBE, dice(6, 1, 1));
        assertEquals(2, party(room, "aragorn").units);
        assertNull(room.attack);
    }

    @Test
    void anotherActionStopsTheAttackAndEndingTheTurnDoesToo() {
        Room room = room();
        attack(room, "sauron", "aragorn", dice(6, 5, 1, 3, 2));
        GameSessionController.applyStop(room, party(room, "sauron"));
        assertNull(room.attack);
        assertEquals("frodo", current(room).id);

        room = room();
        attack(room, "sauron", "aragorn", dice(6, 5, 1, 3, 2));
        GameSessionController.advanceTurn(room);
        assertNull(room.attack);
        assertFalse(room.lastBattle.open);
        assertEquals("battle-won", room.roundFacts.get(0).kind);
        assertEquals("Aragorn lost 2 units", room.roundFacts.get(0).detail);
    }

    @Test
    void anOpenAttackSurvivesBeingSavedAndOnlyItsAttackerIsOfferedThePress() throws Exception {
        Room room = room();
        attack(room, "sauron", "frodo", dice(6, 5, 1, 6, 2));
        ObjectMapper mapper = new ObjectMapper();
        Room loaded = mapper.readValue(mapper.writeValueAsString(room), Room.class);
        assertEquals(1, loaded.lastBattle.clashes.size());
        GameSessionController.GameView mine = GameSessionController.view(loaded, "sauron");
        assertTrue(mine.riskBattles());
        assertEquals("scatter", mine.press().goal(), "a follow-up can't kill the Ring-bearer");
        assertEquals(3, mine.press().units());
        assertTrue(mine.press().odds().win() > 40);
        assertNull(GameSessionController.view(loaded, "frodo").press());
        GameSessionController.applyPress(loaded, party(loaded, "sauron"), dice(6, 6, 6, 1));
        assertEquals(0, party(loaded, "frodo").units);
    }

    @Test
    void theAttackButtonsKnowTheirOdds() {
        Room room = room();
        Party saruman = party(room, "saruman");
        at(saruman, 40, 40);
        room.turnIndex = 2;
        List<GameSessionController.AttackOption> options = GameSessionController.view(room, "saruman").attackOptions();
        assertEquals("edoras", options.get(0).targetId());
        assertEquals(36, options.get(0).tactics().get("assault").win());
        assertEquals(List.of("assault", "probe"), List.copyOf(options.get(0).tactics().keySet()));
        // A hidden enemy here is not given away.
        Party frodo = party(room, "frodo");
        at(frodo, 40, 40);
        frodo.hidden = true;
        assertEquals("edoras", GameSessionController.attackOptions(room, saruman).get(0).targetId());
        assertEquals(1, GameSessionController.attackOptions(room, saruman).size());
        assertTrue(GameSessionController.view(room, "frodo").attackOptions().isEmpty());
    }

    @Test
    void eachGuardOnMountDoomFightsTheRingBearerOneClash() {
        Room room = room();
        Party frodo = party(room, "frodo");
        frodo.units = 1;
        for (String id : List.of("frodo", "sauron", "saruman")) at(party(room, id), 81.5, 67.5);
        GameSessionController.resolveRingDestruction(room, frodo, dice(6, 6, 6, 1, 1, 1, 1, 6));
        assertEquals("Free Peoples", room.winner);
        assertEquals(0, frodo.units);
        assertEquals(2, room.battleCount);
        assertNull(room.attack);
    }

    @Test
    void aGameFromBeforeKeepsItsOldBattles() throws Exception {
        Room old = new ObjectMapper().readValue("{\"status\":\"campaign\",\"rulesVersion\":2}", Room.class);
        assertFalse(old.riskBattles);
        assertTrue(GameSessionController.attackOptions(old, new Party()).isEmpty());
        assertEquals("Attacks at +1 on every die.", GameSessionController.heroView(old, "Legolas", null).text());
        assertEquals("Attacks at +1 on the highest die.", GameSessionController.heroView(room(), "Legolas", null).text());
    }

    // ------------------------------------------------------------------ bots

    /** Attacks go through the real rules; nothing here moves. */
    private static final class Table implements WarBot.Actions {
        int presses;
        boolean stopped;

        @Override public double cost(Room room, Party party, double x, double y) { return 99; }
        @Override public void move(Room room, Party party, double x, double y) {}
        @Override public void destroyRing(Room room, Party bearer) {}
        @Override public void endTurn(Room room) { GameSessionController.advanceTurn(room); }
        @Override public void attack(Room room, Party party, String targetId) { GameSessionController.applyAttack(room, party, targetId); }

        @Override
        public void press(Room room, Party party) {
            presses++;
            WarBot.Actions.super.press(room, party);
        }

        @Override
        public void stop(Room room, Party party) {
            stopped = true;
            WarBot.Actions.super.stop(room, party);
        }
    }

    @Test
    void botsPressGoodAttacksAndAlwaysHandTheTurnOn() {
        int presses = 0;
        boolean stopped = false;
        for (int seed = 0; seed < 400; seed++) {
            Room room = room();
            Party saruman = party(room, "saruman");
            saruman.bot = seed % 2 == 0 ? "hard" : "easy";
            at(saruman, 40, 40);
            room.objectives.get(0).units = 2 + seed % 5;
            room.turnIndex = 2;
            Table table = new Table();
            WarBot.playTurn(room, saruman, table, new Random(seed));
            presses += table.presses;
            stopped |= table.stopped;
            assertNull(room.attack);
            assertTrue(saruman.alive, "a bot never presses with only its leader left");
            assertFalse(room.winner == null && current(room) == saruman);
        }
        assertTrue(presses > 20, "bots press attacks that go well");
        assertTrue(stopped, "and call off attacks that no longer look good");
    }

    @Test
    void aBotKnowsAWholeAttackWearsDownTheRingBearersArmy() {
        Room room = room();
        Party sauron = party(room, "sauron");
        sauron.bot = "hard";
        at(sauron, party(room, "frodo").x, party(room, "frodo").y);
        room.turnIndex = 0;
        WarBot.playTurn(room, sauron, new Table(), new Random(1));
        assertTrue(party(room, "frodo").alive);
        assertTrue(sauron.attacked || room.turnIndex != 0);
        assertFalse(room.lastBattle.clashes.isEmpty());
    }
}
