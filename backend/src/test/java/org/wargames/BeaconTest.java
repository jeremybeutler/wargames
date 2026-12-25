package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import static org.wargames.GameSessionController.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class BeaconTest {
    Room room = new Room();
    Party hero = new Party();
    BeaconTest() {
        hero.id = room.ringHolder = "frodo";
        hero.name = "Frodo";
        hero.team = "Free Peoples";
        hero.alive = hero.hidden = true;
        hero.x = hero.y = 30;
        room.landmarks.add(new Landmark("Amon Hen",30,30,1));
        room.parties.add(hero);
        room.rulesVersion = 2;
    }

    @Test void oncePerSiteAcrossReloads() throws Exception {
        assertArrayEquals(new double[]{30,30},snap(room,hero,30.2,30));
        assertThrows(ResponseStatusException.class,()->signal(room,hero,"Black Gate","rally"));
        hero.ringWorn = true;
        signal(room,hero,"Amon Hen","rally");
        assertFalse(hero.hidden || hero.ringWorn);
        assertEquals(2,hero.units);
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        Room loaded = mapper.readValue(mapper.writeValueAsBytes(room),Room.class);
        assertEquals(hero.team,beacons(loaded).get(0).owner());
        assertNull(available(loaded,hero));
    }

    @Test void hiddenTurnsDoNotDiscloseBeaconContact() {
        room.status = "campaign";
        room.turnOrderIds = java.util.List.of(hero.id);
        hero.moved = true;
        advanceIfNoActions(room);
        int round = room.round;
        hero.x = 50;
        advanceIfNoActions(room);
        assertEquals(round,room.round);
    }

    @Test void oppositeSidesChangeBurden() {
        room.corruption = 4;
        signal(room,hero,"Amon Hen","burden");
        assertEquals(1,room.corruption);
        Party foe = new Party();
        foe.alive = true;
        foe.team = "Sauron's Forces";
        room.landmarks.add(new Landmark("Black Gate",0,0,1));
        signal(room,foe,"Black Gate","burden");
        assertEquals(4,room.corruption);
    }

    @Test void forcedMarchBreaksCoverAndExcludesRing() {
        forceMarch(room,hero);
        assertEquals(5,hero.movementRemaining);
        assertEquals(3,hero.weary);
        assertFalse(concealed(room,hero,"mountain"));
        assertThrows(ResponseStatusException.class,()->forceMarch(room,hero));
        assertThrows(ResponseStatusException.class,()->applyWearRing(room,hero));
    }

    @Test void aForcedMarchCannotEndInAnAttack() {
        Party sauron = new Party();
        sauron.id = "sauron";
        sauron.name = "Sauron";
        sauron.team = "Sauron's Forces";
        sauron.alive = true;
        sauron.x = sauron.y = 30;
        room.parties.add(sauron);
        hero.hidden = false;
        forceMarch(room,sauron);
        assertThrows(ResponseStatusException.class,()->applyAttack(room,sauron,"frodo"));
        assertTrue(hero.alive);
        assertFalse(sauron.attacked);
    }

    @Test void aDistantGoalTakesMultipleMarches() {
        room.mapWidthMiles = 1200;
        hero.movementRemaining = 12;
        double[] goal = {80,30};
        var end = wildLeg(room,hero,goal,java.util.List.of());
        assertEquals(45,end[0],0.01);
        assertEquals(30,end[1]);
        room.rulesVersion = 1;
        assertArrayEquals(goal,wildLeg(room,hero,goal,java.util.List.of()));
    }

    @Test void classicKeepsOriginalActions() {
        room.rulesVersion = 1;
        assertTrue(beacons(room).isEmpty());
        assertThrows(ResponseStatusException.class,()->forceMarch(room,hero));
        assertNull(available(room,hero));
    }
}
