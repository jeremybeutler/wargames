package org.wargames;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The shared table over real requests and a real (in-memory) database. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:saturnine;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class SaturnineControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    record Player(String code, String seat, Cookie cookie) {}

    private MockHttpServletResponse send(MockHttpServletRequestBuilder request, Player as, String body) throws Exception {
        if (as != null) request.cookie(as.cookie).header("X-Game-Seat", as.seat);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(request).andReturn().getResponse();
    }
    private MockHttpServletResponse post(Player as, String path, String body) throws Exception {
        return send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/saturnine/" + as.code + path), as, body);
    }
    private JsonNode read(MockHttpServletResponse response) throws Exception {
        assertEquals(200, response.getStatus(), response.getErrorMessage());
        return json.readTree(response.getContentAsString());
    }
    private JsonNode table(Player as, String query) throws Exception {
        return read(send(get("/api/saturnine/" + as.code + query), as, null));
    }
    private Player player(MockHttpServletResponse response) throws Exception {
        JsonNode view = read(response);
        String seat = view.get("you").asText();
        Cookie cookie = response.getCookie("wg_seat_" + seat);
        assertTrue(cookie.isHttpOnly());
        assertEquals("/api/saturnine/" + view.get("code").asText(), cookie.getPath());
        return new Player(view.get("code").asText(), seat, cookie);
    }
    private Player host() throws Exception {
        return player(send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/saturnine"), null,
            "{\"name\":\"Ann\",\"kind\":\"battle\",\"chatMode\":\"text\",\"plan\":{\"title\":\"The Heart\"}}"));
    }
    private MockHttpServletResponse tryJoin(String code, String name, int side) throws Exception {
        return send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/saturnine/" + code + "/join"), null,
            "{\"name\":\"" + name + "\",\"side\":" + side + "}");
    }

    @Test void oneCodeBoxServesEveryCampaign() throws Exception {
        Player ann = host();
        mvc.perform(get("/api/game-codes/" + ann.code.toLowerCase())).andExpect(status().isOk())
            .andExpect(jsonPath("$.type").value("saturnine"));
        mvc.perform(get("/api/games/" + ann.code)).andExpect(status().isNotFound())
            .andExpect(status().reason(containsString("Saturnine")));
        mvc.perform(get("/api/thrones/" + ann.code)).andExpect(status().isNotFound());
        mvc.perform(get("/api/saturnine/ZZZZZZ")).andExpect(status().isNotFound());
    }

    @Test void peopleJoinTakeSidesAndAnyoneWithTheCodeSeesOnlyTheDoor() throws Exception {
        Player ann = host(), ben = player(tryJoin(ann.code, "Ben", 1)), cat = player(tryJoin(ann.code, "Cat", 0));
        assertEquals(409, tryJoin(ann.code, "ben", 0).getStatus());
        player(tryJoin(ann.code, "Dan", 0));
        assertEquals(409, tryJoin(ann.code, "Eve", 0).getStatus());   // three to a side
        assertEquals(200, post(cat, "/side", "{\"side\":-1}").getStatus());
        JsonNode door = read(send(get("/api/saturnine/" + ann.code), null, null));
        assertTrue(door.get("you").isNull());
        assertEquals(4, door.get("people").size());
        assertFalse(door.toString().contains("tokenHash"));
        assertEquals(403, post(ben, "/battle", "{\"setup\":{}}").getStatus());   // only the host starts
        assertEquals(200, post(ann, "/open", "{\"open\":false}").getStatus());
        assertEquals(409, tryJoin(ann.code, "Fay", 1).getStatus());
        // A cookie for one seat does not open another.
        assertEquals(403, post(new Player(ann.code, ann.seat, ben.cookie), "/open", "{\"open\":true}").getStatus());
        assertEquals(403, send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .post("/api/saturnine/" + ann.code + "/open"), null, "{\"open\":true}").getStatus());
    }

    @Test void ordersAreNumberedRolledForAndKept() throws Exception {
        Player ann = host(), ben = player(tryJoin(ann.code, "Ben", 1)), cat = player(tryJoin(ann.code, "Cat", -1));
        String done = "{\"type\":\"done\"}";
        assertEquals(409, post(ann, "/orders", "{\"battle\":0,\"since\":0,\"order\":" + done + "}").getStatus());
        JsonNode begun = read(post(ann, "/battle", "{\"setup\":{\"seed\":\"x\"}}"));
        assertEquals("battle", begun.get("stage").asText());
        assertEquals(3, begun.get("total").asInt());   // two seats and the sharing out
        assertEquals("seat", begun.get("entries").get(0).get("order").get("type").asText());
        assertEquals("divide", begun.get("entries").get(2).get("order").get("type").asText());

        JsonNode accepted = read(post(ann, "/orders", "{\"battle\":1,\"since\":3,\"order\":" + done + "}"));
        assertTrue(accepted.get("accepted").asBoolean());
        assertEquals(ann.seat, accepted.get("entries").get(0).get("by").asText());
        // The sender cannot choose the dice, pose as the server, or speak out of order when it matters.
        JsonNode late = read(post(ben, "/orders", "{\"battle\":1,\"since\":3,\"at\":3,\"order\":{\"type\":\"endPhase\",\"ai\":true}}"));
        assertFalse(late.get("accepted").asBoolean());
        assertEquals(1, late.get("entries").size());
        assertEquals(400, post(ben, "/orders", "{\"battle\":1,\"since\":4,\"order\":{\"type\":\"seat\",\"id\":\"b\"}}").getStatus());
        assertEquals(409, post(cat, "/orders", "{\"battle\":1,\"since\":4,\"order\":" + done + "}").getStatus());   // watching
        assertEquals(400, post(ben, "/orders", "{\"battle\":1,\"since\":4,\"order\":{\"type\":\"move\",\"x\":\"" + "y".repeat(41_000) + "\"}}").getStatus());

        for (int i = 0; i < 20; i++) read(post(i % 2 == 0 ? ann : ben, "/orders", "{\"battle\":1,\"since\":99,\"order\":" + done + "}"));
        JsonNode all = table(cat, "?rev=-1&battle=0&since=0");
        assertEquals(24, all.get("entries").size());
        assertEquals("x", all.get("setup").get("seed").asText());
        Set<String> rolls = new HashSet<>();
        for (int i = 0; i < 24; i++) {
            assertEquals(i + 1, all.get("entries").get(i).get("n").asInt());
            rolls.add(all.get("entries").get(i).get("roll").asText());
        }
        assertEquals(24, rolls.size());
        // A poll with nothing new is small.
        JsonNode quiet = table(cat, "?rev=" + all.get("revision").asInt() + "&battle=1&since=24");
        assertTrue(quiet.get("setup").isNull());
        assertEquals(0, quiet.get("entries").size());

        assertEquals(1, read(post(ann, "/table", "{\"stage\":\"after\"}")).get("battle").asInt());
        JsonNode next = read(post(ann, "/battle", "{\"setup\":{\"seed\":\"y\"}}"));
        assertEquals(2, next.get("battle").asInt());
        assertEquals(3, next.get("entries").size());
        assertEquals(409, post(ben, "/orders", "{\"battle\":1,\"since\":0,\"order\":" + done + "}").getStatus());
    }

    @Test void eachSideChoosesItsOwnForce() throws Exception {
        Player ann = host(), ben = player(tryJoin(ann.code, "Ben", 1)), cat = player(tryJoin(ann.code, "Cat", -1));
        JsonNode view = read(post(ben, "/force", "{\"side\":1,\"force\":{\"legion\":\"ironWarriors\"}}"));
        assertEquals("ironWarriors", view.get("forces").get(1).get("legion").asText());
        assertEquals("The Heart", view.get("plan").get("title").asText());
        assertEquals(403, post(ben, "/force", "{\"side\":0,\"force\":{}}").getStatus());
        assertEquals(403, post(cat, "/force", "{\"side\":1,\"force\":{}}").getStatus());
        assertEquals(400, post(ann, "/force", "{\"side\":2,\"force\":{}}").getStatus());
        assertEquals(200, post(ann, "/force", "{\"side\":1,\"force\":{\"legion\":\"sonsOfHorus\"}}").getStatus());
        read(post(ann, "/battle", "{\"setup\":{}}"));
        assertEquals(409, post(ben, "/force", "{\"side\":1,\"force\":{}}").getStatus());
        // Everybody can still read the orders once the battle is over.
        read(post(ann, "/table", "{\"stage\":\"after\"}"));
        assertEquals(3, table(cat, "?rev=-1&battle=0&since=0").get("entries").size());
        read(post(ann, "/table", "{\"stage\":\"lobby\"}"));
        assertEquals(0, table(cat, "?rev=-1&battle=0&since=0").get("entries").size());
    }

    @Test void steppingAwayRecoveringAndRemoving() throws Exception {
        Player ann = host(), ben = player(tryJoin(ann.code, "Ben", 1));
        read(post(ann, "/battle", "{\"setup\":{}}"));
        assertEquals(409, post(ann, "/away", "{\"seat\":\"" + ben.seat + "\",\"on\":true}").getStatus());   // still here
        assertEquals(200, post(ben, "/away", "{\"on\":true}").getStatus());
        assertEquals(409, post(ben, "/orders", "{\"battle\":1,\"since\":0,\"order\":{\"type\":\"done\"}}").getStatus());
        JsonNode view = table(ann, "?rev=-1&battle=1&since=3");
        assertTrue(view.get("entries").get(0).get("order").get("away").asBoolean());
        assertEquals("", view.get("entries").get(0).get("by").asText());

        String recovery = read(post(ben, "/recovery", "{}")).get("recovery").asText();
        var recovered = send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .post("/api/saturnine/" + ann.code + "/recover"), null, "{\"recovery\":\"" + recovery + "\"}");
        assertEquals(ben.seat, read(recovered).get("seat").asText());
        Player again = new Player(ann.code, ben.seat, recovered.getCookie("wg_seat_" + ben.seat));
        assertEquals(403, post(ben, "/away", "{\"on\":false}").getStatus());   // the old device is out
        assertEquals(200, post(again, "/away", "{\"on\":false}").getStatus());

        assertEquals(403, post(again, "/host", "{\"seat\":\"" + again.seat + "\"}").getStatus());   // the host is here
        assertEquals(409, post(ann, "/remove", "{\"seat\":\"" + ann.seat + "\"}").getStatus());
        assertEquals(200, post(ann, "/host", "{\"seat\":\"" + again.seat + "\"}").getStatus());
        assertEquals(200, post(again, "/remove", "{\"seat\":\"" + ann.seat + "\"}").getStatus());
        assertEquals(403, send(get("/api/saturnine/" + ann.code), ann, null).getStatus());
        JsonNode last = table(again, "?rev=-1&battle=0&since=0").get("entries");
        assertEquals(-1, last.get(last.size() - 1).get("order").get("side").asInt());
    }

    @Test void tableTalkIsForPeopleAtTheTable() throws Exception {
        Player ann = host();
        assertEquals("Ann", read(post(ann, "/chat", "{\"text\":\"Hold the line\"}")).get("author").asText());
        assertEquals(1, read(send(get("/api/saturnine/" + ann.code + "/chat"), ann, null)).size());
        assertEquals(403, send(get("/api/saturnine/" + ann.code + "/chat"), null, null).getStatus());
    }
}
