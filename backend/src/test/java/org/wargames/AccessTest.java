package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import static org.wargames.GameSessionController.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class AccessTest {
    @Test void oldRoomsAndRecovery() throws Exception {
        var mapper = new ObjectMapper();
        Room room = mapper.readValue("{}", Room.class);
        assertEquals(0, room.rulesVersion);
        assertEquals(0, mapper.readValue("{}", ThronesState.Room.class).rulesVersion);
        String code = room.access.issue("frodo");
        assertFalse(mapper.writeValueAsString(room).contains(code));
        assertEquals("frodo", room.access.recover(code));
        room.access.issue("frodo");
        assertThrows(RuntimeException.class, () -> room.access.recover(code));
    }

    @Test void proxy() {
        var req = new MockHttpServletRequest();
        req.addHeader("X-Forwarded-For","untrusted, last");
        assertEquals("last", GameGuard.address(req,1));
        assertEquals(req.getRemoteAddr(), GameGuard.address(req,0));
    }

    @Test void snapOnlyVisible() {
        Room room = new Room();
        Party mover = new Party(), enemy = new Party();
        mover.team = "a";
        enemy.team = "b";
        enemy.alive = true;
        enemy.x = enemy.y = 20;
        room.parties.add(enemy);
        assertEquals(20.9, snap(room,mover,20.9,20)[0]);
        room.rulesVersion = 1;
        assertEquals(20, snap(room,mover,20.9,20)[0]);
        assertEquals(20.91, snap(room,mover,20.91,20)[0]);
        enemy.hidden = true;
        assertEquals(20.9, snap(room,mover,20.9,20)[0]);
        var city = new Objective();
        city.x = 21;
        city.y = 20;
        room.objectives.add(city);
        assertEquals(21, snap(room,mover,20.9,20)[0]);
    }
}
