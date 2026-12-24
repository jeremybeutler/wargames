package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Plays through the real web layer, as browsers do. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:vespertest;DB_CLOSE_DELAY=-1", "VAPID_PUBLIC_KEY=", "VAPID_PRIVATE_KEY="})
@AutoConfigureMockMvc
class VesperOnlineTest {
    @Autowired MockMvc mvc;
    private final ObjectMapper json = new ObjectMapper();

    /** One browser: its cookies and the seat it plays. */
    class Player {
        final Map<String, Cookie> cookies = new HashMap<>();
        String seat, code;
        int status;

        JsonNode call(String method, String path, Object body) throws Exception {
            var request = ("GET".equals(method) ? get("/api/vesper" + path) : post("/api/vesper" + path))
                .contentType(MediaType.APPLICATION_JSON);
            if (body != null) request.content(json.writeValueAsString(body));
            if (seat != null) request.header("X-Game-Seat", seat);
            if (!cookies.isEmpty()) request.cookie(cookies.values().toArray(new Cookie[0]));
            var response = mvc.perform(request).andReturn().getResponse();
            for (Cookie c : response.getCookies()) cookies.put(c.getName(), c);
            status = response.getStatus();
            return response.getContentAsString().isBlank() ? json.createObjectNode() : json.readTree(response.getContentAsString());
        }

        JsonNode see() throws Exception { return call("GET", "/" + code, null); }
        JsonNode order(Object... pairs) throws Exception {
            Map<String, Object> body = new HashMap<>();
            for (int i = 0; i < pairs.length; i += 2) body.put((String) pairs[i], pairs[i + 1]);
            return call("POST", "/" + code + "/order", body);
        }
        JsonNode end() throws Exception { return call("POST", "/" + code + "/end-turn", Map.of()); }
    }

    private Player host(String fleet, boolean solo) throws Exception {
        Player p = new Player();
        JsonNode war = p.call("POST", "", Map.of("playerName", "Host", "fleet", fleet, "solo", solo, "difficulty", 0));
        assertEquals(200, p.status);
        p.seat = fleet;
        p.code = war.get("code").asText();
        return p;
    }

    private Player join(String code, String fleet) throws Exception {
        Player p = new Player();
        p.call("POST", "/" + code + "/join", Map.of("playerName", fleet, "fleet", fleet));
        assertEquals(200, p.status);
        p.seat = fleet;
        p.code = code;
        return p;
    }

    @Test void soloWarFromStartToFinish() throws Exception {
        for (String fleet : List.of("morrow", "ploughshares")) {
            Player p = host(fleet, true);
            JsonNode war = p.see();
            for (int guard = 0; guard < 200 && war.get("winner").asInt() < 0; guard++) {
                assertTrue(war.get("yours").asBoolean());
                assertEquals(war.get("side").asInt(), war.get("active").asInt());
                if (war.get("choices").size() > 0) war = p.order("kind", "doctrine", "option", war.get("choices").get(0).asInt());
                if (!war.get("dilemma").isNull()) war = p.order("kind", "decide", "option", war.get("dilemma").get("options").get(0).get("allowed").asBoolean() ? 0 : 1);
                for (int id = 0; id < 8 && war.get("winner").asInt() < 0; id++) {
                    JsonNode l = war.get("fleets").get(id);
                    if (l.get("targets").isEmpty()) continue;
                    JsonNode target = l.get("targets").get(0);
                    war = p.order("kind", target.get("attack").asBoolean() ? "attack" : "move", "fleet", l.get("key").asText(), "world", target.get("world").asInt());
                    assertEquals(200, p.status, war.toString());
                    if (!war.get("pending").isNull()) war = p.order("kind", "resolve", "choice", "steady");
                    assertEquals(200, p.status, war.toString());
                }
                if (war.get("winner").asInt() < 0) war = p.end();
                assertEquals(200, p.status);
            }
            assertEquals("over", war.get("status").asText());
        }
    }

    @Test void playersSeeOnlyTheirOwnSide() throws Exception {
        Player unlit = host("morrow", false), vigil = join(unlit.code, "ploughshares"), stranger = new Player();
        stranger.code = unlit.code;
        vigil.call("POST", "/" + vigil.code + "/start", Map.of());
        assertEquals(403, vigil.status, "only the host starts the war");
        unlit.call("POST", "/" + unlit.code + "/start", Map.of());
        assertEquals(200, unlit.status);
        stranger.see();
        assertEquals(403, stranger.status);

        unlit.order("kind", "stance", "fleet", "quarry", "choice", "counter");
        assertEquals(200, unlit.status);
        JsonNode mine = unlit.see(), theirs = vigil.see();
        assertEquals("counter", mine.get("fleets").get(1).get("stance").asText());
        assertTrue(theirs.get("fleets").get(1).get("stance").isNull());
        assertTrue(theirs.get("fleets").get(1).get("units").isNull(), "Cutstone is beyond the Vigil's sensors");
        assertFalse(theirs.get("fleets").get(2).get("units").isNull(), "the Harrow never hide");
        assertEquals(0, theirs.get("plans").size());
        assertEquals(0, mine.get("plans").size(), "a person's plans are never shown");

        vigil.order("kind", "dig", "fleet", "ploughshares");
        assertEquals(409, vigil.status, "not their phase");
        unlit.order("kind", "dig", "fleet", "quarry");
        assertEquals(200, unlit.status, "unclaimed fleets are shared");
        unlit.order("kind", "dig", "fleet", "lampwrights");
        assertEquals(409, unlit.status);
        assertFalse(vigil.see().get("reports").toString().contains("Cutstone"));
        assertFalse(vigil.see().toString().contains("okenHash"));
        unlit.end();
        assertTrue(vigil.see().get("yours").asBoolean());
    }

    @Test void eightPlayersCanFinishARoundAndResumeABattle() throws Exception {
        Player host = host("morrow", false);
        List<Player> all = new ArrayList<>(List.of(host));
        for (String fleet : List.of("quarry", "harrow", "choir", "lampwrights", "kestrels", "ploughshares", "swallowtails"))
            all.add(join(host.code, fleet));
        host.call("POST", "/" + host.code + "/start", Map.of());
        assertEquals(8, host.see().get("seats").size());
        host.order("kind", "attack", "fleet", "morrow", "world", 12);
        assertEquals(200, host.status);
        assertEquals(2, host.see().at("/pending/losses/press").asInt());
        assertTrue(all.get(4).see().get("pending").isNull());
        assertFalse(all.get(1).see().at("/pending/mine").asBoolean());
        host.order("kind", "resolve", "choice", "withdraw");
        for (Player p : all) {
            assertTrue(p.see().get("yours").asBoolean());
            if (p != host) p.order("kind", "dig", "fleet", p.seat);
            assertEquals(200, p.status);
            p.end();
            assertEquals(200, p.status);
        }
        for (Player p : all) assertEquals(2, p.see().get("round").asInt());
    }

    @Test void teammatesShareAPhase() throws Exception {
        Player one = host("morrow", false), two = join(one.code, "harrow");
        one.call("POST", "/" + one.code + "/start", Map.of());
        one.order("kind", "dig", "fleet", "harrow");
        assertEquals(409, one.status, "another player commands them");
        one.end();
        assertTrue(two.see().get("yours").asBoolean());
        assertFalse(one.see().get("yours").asBoolean());
        JsonNode next = two.end();
        assertEquals(2, next.get("round").asInt(), "the AI Vigil have acted");
        assertTrue(one.see().get("plans").size() > 0);

        // One leaves: the other keeps playing and gains the Fleet.
        two.call("POST", "/" + two.code + "/clock", Map.of("action", "leave"));
        assertEquals(200, two.status);
        one.order("kind", "dig", "fleet", "harrow");
        assertEquals(200, one.status);
        Player late = new Player();
        late.code = one.code;
        assertTrue(late.call("GET", "/" + one.code + "/open", null).toString().contains("harrow"));
        late.call("POST", "/" + one.code + "/claim", Map.of("seat", "harrow", "name", "Late"));
        assertEquals(200, late.status);
        two.see();
        assertEquals(403, two.status, "the old seat is gone");
        one.call("POST", "/" + one.code + "/claim", Map.of("seat", "swallowtails", "name", "Spy"));
        assertEquals(409, one.status, "one browser cannot sit on both sides");
    }

    @Test void abandonedMidBattleTheWarGoesOn() throws Exception {
        Player one = host("morrow", false), two = join(one.code, "ploughshares");
        one.call("POST", "/" + one.code + "/start", Map.of());
        one.order("kind", "attack", "fleet", "morrow", "world", 2);
        assertEquals(200, one.status);
        one.end();
        assertEquals(409, one.status);
        one.call("POST", "/" + one.code + "/clock", Map.of("action", "leave"));
        assertEquals(200, one.status);
        assertTrue(two.see().get("yours").asBoolean());
        assertTrue(two.see().get("pending").isNull());
    }
}
