package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;

class TurnClockTest {
    private final TurnClock clock = new TurnClock();
    private final ArrayList<String> events = new ArrayList<>();

    @Test void oldGamesOffAndRestart() {
        assertEquals(0,clock.minutes);
        clock.minutes = 1;
        clock.sync(1,"a",100);
        assertFalse(clock.sync(1,"a",500));
        assertEquals(60100,clock.deadline);
        clock.boot = "previous";
        assertTrue(clock.sync(1,"a",500));
        assertEquals(60500,clock.deadline);
        assertTrue(clock.sync(1,"a",100000));
        assertEquals(160000,clock.deadline);
    }

    @Test void oldDeadlineCannotPlayNewTurn() {
        clock.minutes = 1;
        clock.sync(1,"a",0);
        assertTrue(clock.expired(1,"a",60000,60000));
        clock.sync(1,"b",60000);
        assertFalse(clock.expired(1,"a",60000,60000));
        clock.sync(2,"a",80000);
        assertFalse(clock.expired(1,"a",60000,140000));
    }

    @Test void missedSeatsStayPrivate() {
        for (int round=1;round<=3;round++) {
            clock.sync(round,"a",0);
            clock.miss(events);
            clock.sync(round,"b",1);
        }
        assertEquals("hard",clock.effectiveBot("a",null));
        assertFalse(clock.left.contains("a"));
        clock.configure("campaign","a",new TurnClock.Settings(null,null,null,"return"),events);
        assertNull(clock.effectiveBot("a",null));
    }

    @Test void activeLeaveThenTakeover() {
        clock.sync(2,"a",0);
        clock.configure("campaign","a",new TurnClock.Settings(null,null,null,"leave"),events);
        assertTrue(clock.left.contains("a"));
        clock.claim("a");
        assertFalse(clock.left.contains("a"));
        assertThrows(RuntimeException.class,()->clock.requireControl("a"));
        clock.sync(2,"b",1);
        assertNull(clock.effectiveBot("a",null));
    }

    @Test void pausePreventsActions() {
        clock.configure("campaign","host",new TurnClock.Settings(null,false,true,null),events);
        assertThrows(RuntimeException.class,()->clock.requireControl("a"));
        assertFalse(clock.joining);
        clock.configure("campaign","host",new TurnClock.Settings(null,true,false,null),events);
        clock.requireControl("a");
    }
}
