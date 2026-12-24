package org.wargames;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntSupplier;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.GameSessionController.Objective;
import org.wargames.GameSessionController.Party;
import org.wargames.GameSessionController.Room;

class HeroesAndBurdenTest {

    // ------------------------------------------------------------------ the Ring's burden

    @Test
    void wearingTheRingHidesTheBearerAndAddsTwoToTheBurden() {
        Room room = room();
        Party frodo = party(room, "frodo");

        GameSessionController.applyWearRing(room, frodo);

        assertTrue(frodo.ringWorn);
        assertTrue(frodo.hidden);
        assertEquals(2, room.corruption);
        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyWearRing(room, frodo));
    }

    @Test
    void samCarriesTheRingMoreLightly() {
        Room room = room();
        Party frodo = party(room, "frodo");
        frodo.name = "Sam";

        GameSessionController.applyWearRing(room, frodo);

        assertEquals(1, room.corruption);
    }

    @Test
    void theBurdenGrowsEachRoundAndTheRingComesOffAtDawn() {
        Room room = room();
        Party frodo = party(room, "frodo");
        GameSessionController.applyWearRing(room, frodo);
        endRound(room);

        assertEquals(2, room.round);
        assertEquals(3, room.corruption);
        assertFalse(frodo.ringWorn);
    }

    @Test
    void crossingSixMakesTheEyeGlanceAndRevealTheBearer() {
        Room room = room();
        Party frodo = party(room, "frodo");
        room.corruption = 5;
        frodo.hidden = true;

        GameSessionController.addBurden(room, 1);

        assertFalse(frodo.hidden);
        assertNotNull(room.eyeAlert);
        assertEquals(6, room.eyeAlert.level);
        assertEquals("The Eye glances", room.eyeAlert.title);
    }

    @Test
    void atNineTheLandNoLongerHidesTheBearerButTheRingStillDoes() {
        Room room = room();
        Party frodo = party(room, "frodo");
        room.corruption = 9;

        assertFalse(GameSessionController.concealed(room, frodo, "mountain"));
        frodo.ringWorn = true;
        assertTrue(GameSessionController.concealed(room, frodo, "plains"));
    }

    @Test
    void atTwelveTheBearerCannotHideAndFightsAtMinusOne() {
        Room room = room();
        Party frodo = party(room, "frodo");
        Party sauron = party(room, "sauron");
        room.corruption = 11;

        GameSessionController.addBurden(room, 1);

        assertEquals(12, room.eyeAlert.level);
        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyWearRing(room, frodo));
        GameSessionController.Matchup matchup = GameSessionController.matchup(room, sauron, frodo, null);
        assertEquals(-1, matchup.defenseModifier());
        assertFalse(GameSessionController.concealed(room, frodo, "mountain"));
    }

    @Test
    void restingOnAFriendlyStrongholdEasesTheBurdenAndEndsTheTurn() {
        Room room = room();
        Party frodo = party(room, "frodo");
        Objective shire = stronghold("shire", "Free Peoples", frodo.x, frodo.y);
        room.objectives.add(shire);
        room.corruption = 7;

        GameSessionController.applyRest(room, frodo);

        assertEquals(5, room.corruption);
        assertEquals(1, room.turnIndex);
    }

    @Test
    void restingNeedsAFriendlyStronghold() {
        Room room = room();
        room.corruption = 7;

        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyRest(room, party(room, "frodo")));
    }

    @Test
    void aHiddenPartyDoesNotStopASiegeButAVisibleOneDoes() {
        Room room = room();
        Party frodo = party(room, "frodo");
        Party sauron = party(room, "sauron");
        room.objectives.add(stronghold("shire", "Free Peoples", frodo.x, frodo.y));
        moveTo(sauron, frodo.x, frodo.y);

        frodo.hidden = false;
        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyAttack(room, sauron, "shire"));
        assertFalse(sauron.attacked);

        frodo.hidden = true;
        GameSessionController.applyAttack(room, sauron, "shire");
        assertTrue(sauron.attacked);
        assertEquals(1, frodo.units);
        assertTrue(frodo.hidden);
    }

    // ------------------------------------------------------------------ heroes

    @Test
    void theodensChargeAddsTwoToEveryDieOfTheNextAttackOnly() {
        Room room = room();
        Party theoden = party(room, "theoden");
        Party saruman = party(room, "saruman");
        moveTo(saruman, theoden.x, theoden.y);

        GameSessionController.applyAbility(room, theoden);
        assertEquals(Heroes.CHARGE, theoden.charge);
        // Théoden's 2 dice (1+2, 1+2 = 6) vs. Saruman's 2 (2, 2 = 4): the charge wins it.
        GameSessionController.fight(room, theoden, saruman, dice(1, 1, 2, 2));

        assertEquals(1, saruman.units);
        assertNull(theoden.charge);
        assertTrue(theoden.abilityUsed);
        assertTrue(room.lastBattle.notes.contains("Forth Eorlingas!: +2 a die"));
        assertThrows(ResponseStatusException.class, () -> GameSessionController.applyAbility(room, theoden));
    }

    @Test
    void gandalfLosesNothingTheFirstTime() {
        Room room = room();
        Party gandalf = party(room, "aragorn");
        gandalf.name = "Gandalf";
        Party sauron = party(room, "sauron");

        GameSessionController.fight(room, sauron, gandalf, dice(6, 6, 6, 1, 1, 1));
        assertEquals(3, gandalf.units);
        assertEquals(0, room.lastBattle.defenderLosses);

        GameSessionController.fight(room, sauron, gandalf, dice(6, 6, 6, 1, 1, 1));
        assertEquals(2, gandalf.units);
    }

    @Test
    void theWitchKingsTerrorWeakensBothWays() {
        Room room = room();
        Party witchking = party(room, "sauron");
        witchking.name = "Witch-king";
        Party aragorn = party(room, "aragorn");

        assertEquals(-1, GameSessionController.matchup(room, witchking, aragorn, null).defenseModifier());
        assertEquals(-1, GameSessionController.matchup(room, aragorn, witchking, null).attackModifier());
    }

    @Test
    void stingRevealsHiddenEnemiesNearTheRingBearerAtTheStartOfHisTurn() {
        Room room = room();
        room.mapWidthMiles = 1000;
        Party frodo = party(room, "frodo");
        Party khamul = party(room, "khamul");
        Party sauron = party(room, "sauron");
        moveTo(khamul, frodo.x + 5, frodo.y);   // 50 miles away
        moveTo(sauron, frodo.x + 40, frodo.y);  // 400 miles away
        khamul.hidden = true;
        sauron.hidden = true;

        GameSessionController.onTurnStart(room);

        assertFalse(khamul.hidden);
        assertTrue(sauron.hidden);
    }

    @Test
    void arwenRidesFurther() {
        Party arwen = new Party("elves", "Arwen", "Free Peoples", "Elves", 2, "Lothlórien", false, 12);
        assertEquals(4, Heroes.movementBonus(arwen));
    }

    // ------------------------------------------------------------------ the chronicle

    @Test
    void theChronicleTellsEachFinishedRoundFromPublicFacts() {
        Room room = room();
        room.chronicledThrough = 0;
        Party theoden = party(room, "theoden");
        Party saruman = party(room, "saruman");
        moveTo(saruman, theoden.x, theoden.y);
        GameSessionController.fight(room, theoden, saruman, dice(6, 6, 1, 1));
        endRound(room);

        Chronicle.update(room);

        assertEquals(1, room.chronicle.size());
        Chronicle.Entry entry = room.chronicle.get(0);
        assertEquals(1, entry.round);
        assertEquals("draft", entry.source);
        assertTrue(entry.text.contains("Théoden") && entry.text.contains("Saruman"), entry.text);
        assertTrue(room.roundFacts.isEmpty());
    }

    @Test
    void quietRoundsStillGetAnEntryAndTheLastRoundIsToldWhenTheWarEnds() {
        Room room = room();
        room.chronicledThrough = 0;
        endRound(room);
        Party frodo = party(room, "frodo");
        moveTo(frodo, 81.5, 67.5);
        GameSessionController.resolveRingDestruction(room, frodo, () -> 1);

        Chronicle.update(room);

        assertEquals(2, room.chronicle.size());
        assertTrue(room.chronicle.get(1).last);
        assertTrue(room.chronicle.get(1).text.contains("Mount Doom"), room.chronicle.get(1).text);
    }

    // ------------------------------------------------------------------ helpers

    private static void endRound(Room room) {
        room.turnIndex = GameSessionController.turnOrder(room).size() - 1;
        GameSessionController.advanceTurn(room);
    }

    private static Objective stronghold(String id, String owner, double x, double y) {
        Objective objective = new Objective();
        objective.id = id;
        objective.name = id;
        objective.owner = owner;
        objective.x = x;
        objective.y = y;
        return objective;
    }

    private static IntSupplier dice(int... faces) {
        AtomicInteger rolls = new AtomicInteger();
        return () -> {
            int index = rolls.getAndIncrement();
            if (index >= faces.length) throw new AssertionError("Unexpected extra die roll.");
            return faces[index];
        };
    }

    private static Room room() {
        Room room = new Room();
        room.code = "TEST02";
        room.status = "campaign";
        room.round = 1;
        room.ringHolder = "frodo";
        room.mapWidthMiles = 1000;
        room.mountDoomX = 81.5;
        room.mountDoomY = 67.5;
        room.parties.add(new Party("frodo", "Frodo", "Free Peoples", "Hobbits", 1, "Hobbiton", true, 14));
        room.parties.add(new Party("theoden", "Théoden", "Free Peoples", "Riders of Rohan", 2, "Edoras", false, 12));
        room.parties.add(new Party("aragorn", "Aragorn", "Free Peoples", "Fellowship", 3, "Rivendell", false, 12));
        room.parties.add(new Party("khamul", "Khamûl", "Sauron's Forces", "Easterlings", 1, "Rhûn", false, 12));
        room.parties.add(new Party("saruman", "Saruman", "Sauron's Forces", "Uruk-hai", 2, "Isengard", false, 12));
        room.parties.add(new Party("sauron", "Sauron", "Sauron's Forces", "Orcs", 3, "Barad-dûr", false, 12));
        room.turnOrderIds = new ArrayList<>(List.of("frodo", "khamul", "theoden", "saruman", "aragorn", "sauron"));
        // A Free Peoples stronghold far away, so the war isn't already lost.
        room.objectives.add(stronghold("gondor", "Free Peoples", 90, 90));
        for (int index = 0; index < room.parties.size(); index++) {
            moveTo(room.parties.get(index), 10 + index * 5, 20);
        }
        return room;
    }

    private static Party party(Room room, String id) {
        return room.parties.stream().filter(party -> party.id.equals(id)).findFirst().orElseThrow();
    }

    private static void moveTo(Party party, double x, double y) {
        party.x = x;
        party.y = y;
        party.terrain = "plains";
    }
}
