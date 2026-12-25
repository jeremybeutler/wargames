package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.Cookie;
import java.util.*;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.wargames.model.GameSession;
import org.wargames.repository.GameSessionRepository;

/** A group that stays together from game to game, through the real web layer. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:partytest;DB_CLOSE_DELAY=-1", "VAPID_PUBLIC_KEY=", "VAPID_PRIVATE_KEY="})
@AutoConfigureMockMvc
class PartyTest {
    @Autowired MockMvc mvc;
    @Autowired GameSessionRepository games;
    private final ObjectMapper json = new ObjectMapper();

    /** One browser. Cookies are kept by path, as browsers do. */
    class Browser {
        final Map<String, Cookie> cookies = new HashMap<>();
        String kind, code, seat;
        int status;

        JsonNode call(String method, String path, Object body) throws Exception {
            String url = "/api/" + kind + path;
            var request = ("GET".equals(method) ? get(url) : post(url)).contentType(MediaType.APPLICATION_JSON);
            if (body != null) request.content(json.writeValueAsString(body));
            if (seat != null) request.header("X-Game-Seat", seat);
            Cookie[] sent = cookies.values().stream().filter(c -> (url + "/").startsWith(c.getPath() + "/")).toArray(Cookie[]::new);
            if (sent.length > 0) request.cookie(sent);
            var response = mvc.perform(request).andReturn().getResponse();
            for (Cookie c : response.getCookies()) cookies.put(c.getPath() + c.getName(), c);
            status = response.getStatus();
            String text = response.getContentAsString();
            return text.isBlank() ? json.createObjectNode() : json.readTree(text);
        }
        JsonNode party() throws Exception { return call("GET", "/" + code + "/party", null); }
        JsonNode next(String to, boolean revised) throws Exception {
            return call("POST", "/" + code + "/party/next", Map.of("kind", to, "revised", revised));
        }
        JsonNode leave(boolean back) throws Exception { return call("POST", "/" + code + "/party/leave", Map.of("back", back)); }
        void go(String to, String wanted, String as) { kind = to; code = wanted; seat = as; }
        void join(String name, String field, String choice) throws Exception {
            seat = null;
            call("POST", "/" + code + "/join", Map.of("playerName", name, field, choice));
            assertEquals(200, status);
            seat = choice;
        }
    }

    private Browser browser(String kind, String code) {
        Browser b = new Browser();
        b.go(kind, code, null);
        return b;
    }

    private void edit(String code, Consumer<ObjectNode> change) throws Exception {
        GameSession saved = games.findById(code).orElseThrow();
        ObjectNode state = (ObjectNode) json.readTree(saved.getState());
        change.accept(state);
        games.save(new GameSession(code, json.writeValueAsString(state), saved.getGameType()));
    }

    /** War of the Ring, hosted by Ana (who also plays Aragorn on another device), with Ben and Cat, already won. */
    private Browser[] finished() throws Exception {
        Browser host = browser("games", null);
        JsonNode game = host.call("POST", "", Map.of("playerName", "Ana", "players", 6, "signals", true, "chatMode", "off"));
        host.go("games", game.get("code").asText(), "host");
        Browser ana = browser("games", host.code), ben = browser("games", host.code), cat = browser("games", host.code);
        ana.join("Ana", "characterId", "aragorn");
        ben.join("Ben", "characterId", "sauron");
        cat.join("Cat", "characterId", "frodo");
        host.next("thrones", true);
        assertEquals(409, host.status, "a first lobby has no party to move");
        edit(host.code, room -> { room.put("status", "campaign"); room.put("winner", "Free Peoples"); ((ObjectNode) room.get("clock")).put("minutes", 10); });
        return new Browser[] {host, ana, ben, cat};
    }

    private static List<String> names(JsonNode view, String flag) {
        List<String> names = new ArrayList<>();
        view.get("members").forEach(m -> { if (flag == null || m.get(flag).asBoolean()) names.add(m.get("name").asText()); });
        Collections.sort(names);
        return names;
    }

    @Test void newLobbiesSetTheEscortAndPaceWithoutChangingOtherArmies() throws Exception {
        for (int players : List.of(6, 8)) {
            for (boolean fires : List.of(false, true)) {
                Browser host = browser("games", null);
                JsonNode game = host.call("POST", "", Map.of("playerName", "Ana", "players", players, "signals", fires));
                assertEquals(200, host.status);
                JsonNode saved = json.readTree(games.findById(game.get("code").asText()).orElseThrow().getState());
                assertEquals(players, saved.get("parties").size());
                for (JsonNode party : saved.get("parties")) {
                    boolean bearer = party.get("id").asText().equals("frodo");
                    int pace = bearer ? (fires || players == 8 ? 13 : 11) : 12;
                    assertEquals(pace, party.get("movementMax").asInt());
                    assertEquals(pace, party.get("movementRemaining").asInt());
                    if (bearer) assertEquals(fires ? 4 : 3, party.get("initialUnits").asInt());
                    assertEquals(party.get("initialUnits"), party.get("units"));
                }
            }
        }
    }

    @Test void theHostTakesEveryoneThroughAllThreeCampaigns() throws Exception {
        Browser[] all = finished();
        Browser host = all[0], ana = all[1], ben = all[2], cat = all[3];
        JsonNode seen = ben.party();
        assertEquals(List.of("Ana", "Ben", "Cat"), names(seen, null));
        assertEquals(List.of("Ana"), names(seen, "host"));
        assertEquals(List.of("Ben"), names(seen, "you"));
        assertFalse(seen.get("lead").asBoolean());
        assertTrue(host.party().get("lead").asBoolean());
        ben.next("thrones", true);
        assertEquals(403, ben.status);
        Browser stranger = browser("games", host.code);
        stranger.party();
        assertEquals(403, stranger.status);

        JsonNode next = host.next("thrones", true).get("next");
        assertEquals("thrones", next.get("kind").asText());
        assertEquals(next, host.next("games", true).get("next"), "a second tap opens nothing new");
        String throne = next.get("code").asText();
        assertEquals(throne, ben.party().get("next").get("code").asText());

        // The host's browser already hosts the new lobby, which keeps the chat and clock settings.
        host.go("thrones", throne, "host");
        JsonNode lobby = host.call("GET", "/" + throne, null);
        assertTrue(lobby.get("host").asBoolean());
        assertEquals("off", lobby.get("chatMode").asText());
        assertEquals(10, lobby.get("clock").get("minutes").asInt());
        assertEquals(List.of("Ana", "Ben", "Cat"), names(host.party(), "waiting"));
        ben.go("thrones", throne, null);
        ben.join("ben", "houseId", "stark");
        assertEquals(List.of("Ana", "Cat"), names(host.party(), "waiting"));
        assertEquals("lobby", browser("thrones", throne).party().get("stage").asText());

        // From the lobby the host changes their mind; a person still on the first game's page can follow both hops.
        JsonNode vesper = host.next("vesper", false).get("next");
        cat.go("thrones", throne, null);
        assertEquals(vesper, cat.party().get("next"));
        String war = vesper.get("code").asText();
        host.go("vesper", war, null);
        assertTrue(host.call("GET", "/" + war, null).get("host").asBoolean());
        host.call("POST", "/" + war + "/start", Map.of());
        assertEquals(403, host.status, "no fleet yet");
        host.join("Ana", "fleet", "morrow");
        cat.go("vesper", war, null);
        cat.join("Cat", "fleet", "ploughshares");
        assertEquals(List.of("Ben"), names(host.party(), "waiting"));
        host.call("POST", "/" + war + "/start", Map.of());
        assertEquals(200, host.status);
        host.next("games", true);
        assertEquals(409, host.status, "not in the middle of a war");

        // And back again, from the third campaign.
        edit(war, room -> room.put("status", "over"));
        assertEquals("games", host.next("games", true).get("next").get("kind").asText());
        assertEquals("games", cat.party().get("next").get("kind").asText());
    }

    @Test void leavingAndHandingOver() throws Exception {
        Browser[] all = finished();
        Browser host = all[0], ana = all[1], ben = all[2], cat = all[3];
        assertTrue(ben.leave(false).get("left").asBoolean());
        assertEquals(List.of("Ben"), names(cat.party(), "left"));
        // The host leaves on the shared screen: Ana's own seat takes over, then Cat.
        host.leave(false);
        assertFalse(host.party().get("lead").asBoolean());
        assertTrue(ana.party().get("lead").asBoolean());
        assertEquals("Ana", cat.party().get("leader").asText());
        ana.leave(false);
        assertTrue(cat.party().get("lead").asBoolean());
        String code = cat.next("thrones", false).get("next").get("code").asText();
        assertTrue(ben.party().get("next").isNull(), "whoever left isn't told where the party went");
        cat.go("thrones", code, "host");
        assertEquals("Cat", cat.call("GET", "/" + code, null).get("hostName").asText());
        assertEquals(List.of("Cat"), names(cat.party(), "waiting"));
        assertEquals(code, ben.leave(true).get("next").get("code").asText(), "back in the party");
    }

    @Test void botsAndPeopleWhoLeftAreNotInTheParty() throws Exception {
        Browser[] all = finished();
        edit(all[0].code, room -> {
            ((ObjectNode) room.get("clock")).putArray("left").add("frodo");
            room.get("parties").forEach(p -> { if (p.get("id").asText().equals("theoden")) ((ObjectNode) p).put("bot", "hard").put("playerName", "Bot"); });
        });
        assertEquals(List.of("Ana", "Ben"), names(all[0].party(), null));
    }

    @Test void theAlertFollowsTheGameOverChoice() {
        assertEquals("over", GamePush.consent("party"));
        assertEquals("turn", GamePush.consent("turn"));
    }
}
