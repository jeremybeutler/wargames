package org.wargames;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.wargames.GameSessionController.Party;
import org.wargames.GameSessionController.Room;

/** The AI bot against a stand-in for the Gemini API. */
class WarAiTest {
    private final ObjectMapper json = new ObjectMapper();
    private final AtomicInteger requests = new AtomicInteger();
    private final AtomicReference<String> received = new AtomicReference<>("");
    private HttpServer server;
    private volatile String answer = "{\"intent\":\"I hold the mountain.\",\"option\":1,\"attack\":false,\"ability\":false,\"wearRing\":false}";
    private volatile int status = 200;
    private volatile long delay;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(Executors.newCachedThreadPool());
        server.createContext("/", exchange -> {
            requests.incrementAndGet();
            received.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            try {
                Thread.sleep(delay);
            } catch (InterruptedException stopped) {
                return;
            }
            byte[] body = json.writeValueAsBytes(Map.of("candidates", List.of(Map.of("content",
                Map.of("parts", List.of(Map.of("text", answer)))))));
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private WarAi ai(String key) {
        return new WarAi(key, "test-model", "http://127.0.0.1:" + server.getAddress().getPort(), "minimal", json);
    }

    @Test
    void itPlaysTheOptionTheModelPicksAndAsksOncePerTurn() throws Exception {
        WarAi ai = ai("key");
        WarBot.Brief brief = brief(room(), "khamul");
        int doom = option(brief, "March to Mount Doom") + 1;
        answer = "{\"option\":" + doom + ",\"attack\":true,\"ability\":false,\"wearRing\":false}";
        for (int poll = 0; poll < 5; poll++) ai.think("GAME01", "1:khamul", () -> brief);
        Thread.sleep(300);
        WarBot.Choice choice = ai.take("GAME01", "1:khamul");
        ai.think("GAME01", "1:khamul", () -> brief);
        // A screen still showing the last turn polls after the next one has begun.
        ai.think("GAME01", "1:saruman", () -> brief);
        ai.think("GAME01", "1:khamul", () -> brief);
        ai.think("GAME01", "1:saruman", () -> brief);
        assertNotNull(ai.take("GAME01", "1:saruman"));
        assertEquals(brief.options().get(doom - 1), choice.option());
        assertTrue(choice.attack());
        assertEquals(2, requests.get());
    }

    @Test
    void aSlowAnswerIsDroppedInsteadOfHoldingUpTheGame() {
        delay = 8000;
        WarAi ai = ai("key");
        ai.think("GAME01", "1:khamul", () -> brief(room(), "khamul"));
        long started = System.nanoTime();
        assertNull(ai.take("GAME01", "1:khamul"));
        assertTrue((System.nanoTime() - started) / 1_000_000 < WarAi.GRACE_MS + 700);
    }

    @Test
    void badAnswersAndRefusalsFallBackAndARefusalPausesTheAsking() {
        WarAi ai = ai("key");
        answer = "{\"option\":999,\"attack\":true}";
        ai.think("GAME01", "1:khamul", () -> brief(room(), "khamul"));
        assertNull(ai.take("GAME01", "1:khamul"));
        answer = "I would march south.";
        ai.think("GAME01", "2:khamul", () -> brief(room(), "khamul"));
        assertNull(ai.take("GAME01", "2:khamul"));
        status = 429;
        ai.think("GAME01", "3:khamul", () -> brief(room(), "khamul"));
        assertNull(ai.take("GAME01", "3:khamul"));
        ai.think("GAME01", "4:khamul", () -> brief(room(), "khamul"));
        assertEquals(3, requests.get());
    }

    @Test
    void anOverloadedApiIsAskedOnceMoreAndDoesNotPauseTheAsking() {
        WarAi ai = ai("key");
        status = 503;
        ai.think("GAME01", "1:khamul", () -> brief(room(), "khamul"));
        assertNull(ai.take("GAME01", "1:khamul"));
        assertEquals(2, requests.get());
        status = 200;
        ai.think("GAME01", "2:khamul", () -> brief(room(), "khamul"));
        assertNotNull(ai.take("GAME01", "2:khamul"));
    }

    @Test
    void theRingBearerIsToldItsChanceAgainstTheGuards() {
        Room room = room();
        Party frodo = party(room, "frodo");
        Party sauron = party(room, "sauron");
        frodo.x = 80;
        frodo.y = 68;
        frodo.units = 0;
        sauron.x = room.mountDoomX;
        sauron.y = room.mountDoomY;
        WarBot.Brief brief = brief(room, "frodo");
        String doom = brief.options().get(option(brief, "March to Mount Doom")).text();
        assertTrue(doom.matches(".*one fight each with Sauron: about [0-3]%.*"), doom);
        assertEquals(0, frodo.units);
        assertEquals("plains", frodo.terrain);
    }

    @Test
    void withoutAKeyNothingIsSent() {
        WarAi ai = ai("");
        ai.think("GAME01", "1:khamul", () -> fail("must not prepare a question"));
        assertNull(ai.take("GAME01", "1:khamul"));
        assertEquals(0, requests.get());
    }

    @Test
    void theQuestionNeverGivesAwayHiddenEnemiesOrPlayersNames() {
        Room room = room();
        Party frodo = party(room, "frodo");
        frodo.hidden = true;
        frodo.x = 61.7;
        frodo.y = 33.3;
        frodo.playerName = "Zebedee";
        WarBot.Brief hidden = brief(room, "khamul");
        assertTrue(hidden.prompt().contains("Frodo (enemy), the Ring-bearer: hidden, whereabouts unknown."));
        assertFalse(hidden.prompt().contains("Zebedee"));
        assertEquals(-1, option(hidden, "March to the enemy Frodo"));
        // Moving the hidden party must not change a word of the question.
        frodo.x = 12;
        assertEquals(hidden.prompt().replaceAll("\\d+%", ""), brief(room, "khamul").prompt().replaceAll("\\d+%", ""));
        frodo.hidden = false;
        assertTrue(option(brief(room, "khamul"), "March to the enemy Frodo") >= 0);
    }

    @Test
    void leadersHearTheirAlliesIntentionsButNotTheEnemys() {
        WarAi ai = ai("key");
        ai.think("GAME01", "1:khamul", () -> brief(room(), "khamul"));
        assertNotNull(ai.take("GAME01", "1:khamul"));
        Room room = room();
        assertTrue(WarBot.brief(room, party(room, "sauron"), actions(), ai.memory("GAME01", "sauron")).prompt().contains("Khamûl last told you: \"I hold the mountain.\""));
        assertFalse(WarBot.brief(room, party(room, "frodo"), actions(), ai.memory("GAME01", "sauron")).prompt().contains("I hold the mountain"));
        assertTrue(ai.memory("OTHER1", "sauron").intents().isEmpty());
        assertEquals(1, ai.memory("GAME01", "khamul").journey().size());
        assertTrue(WarBot.brief(room, party(room, "khamul"), actions(), ai.memory("GAME01", "khamul")).prompt().contains("Where your last turns began: round 1 "));
    }

    @Test
    void theNewsLeavesOutTheLobbyWherePlayersAreNamed() {
        Room room = room();
        room.events.add("Zebedee joined as Frodo.");
        assertFalse(brief(room, "khamul").prompt().contains("Zebedee"));
        room.events.add("Campaign begins — all 6 parties and armies are at their starting locations.");
        room.events.add("Théoden attacked Isengard.");
        String prompt = brief(room, "khamul").prompt();
        assertTrue(prompt.contains("Théoden attacked Isengard."));
        assertFalse(prompt.contains("Zebedee"));
    }

    @Test
    void theRingBearerDestroysTheRingWhenTheAiSaysSo() {
        Room room = room();
        Party frodo = party(room, "frodo");
        frodo.x = 80;
        frodo.y = 68;
        WarBot.Brief brief = brief(room, "frodo");
        WarBot.Option doom = brief.options().get(option(brief, "March to Mount Doom"));
        assertTrue(doom.text().contains("destroy the Ring"));
        WarBot.playChoice(room, frodo, actions(), new Random(1), new WarBot.Choice(doom, true, false, false, ""));
        assertEquals("Free Peoples", room.winner);
    }

    @Test
    void aReadiedAbilityAndAttackAreUsedTogether() {
        Room room = room();
        Party saruman = party(room, "saruman");
        Party theoden = party(room, "theoden");
        room.turnIndex = 2;
        theoden.x = saruman.x + 3;
        theoden.y = saruman.y;
        WarBot.Brief brief = brief(room, "saruman");
        WarBot.Option march = brief.options().get(option(brief, "March to the enemy Théoden"));
        assertTrue(march.text().contains("with your ability"));
        WarBot.playChoice(room, saruman, actions(), new Random(1), new WarBot.Choice(march, true, true, false, ""));
        assertTrue(saruman.abilityUsed);
        assertNotNull(room.lastBattle);
        assertEquals(3, room.turnIndex);
    }

    // ------------------------------------------------------------------ helpers

    private static int option(WarBot.Brief brief, String start) {
        for (int i = 0; i < brief.options().size(); i++) if (brief.options().get(i).text().startsWith(start)) return i;
        return -1;
    }

    private static WarBot.Brief brief(Room room, String id) {
        return WarBot.brief(room, party(room, id), actions(), WarBot.Memory.NONE);
    }

    private static Party party(Room room, String id) {
        return room.parties.stream().filter(party -> party.id.equals(id)).findFirst().orElseThrow();
    }

    private static Room room() {
        Room room = new Room();
        room.code = "GAME01";
        room.status = "campaign";
        room.round = 1;
        room.mapWidthMiles = 1200;
        room.ringHolder = "frodo";
        room.mountDoomX = 81.6;
        room.mountDoomY = 68.4;
        for (Party template : GameSessionController.roster(6)) {
            Party party = template.copyAt(20 + room.parties.size() * 10, 30);
            party.movementRemaining = party.movementMax;
            party.terrain = "plains";
            party.bot = "ai";
            room.parties.add(party);
        }
        for (GameSessionController.Objective city : GameSessionController.objectives(6)) {
            room.objectives.add(city.copyAt(10 + room.objectives.size() * 12, 85));
        }
        room.turnOrderIds = new ArrayList<>(List.of("frodo", "khamul", "saruman", "theoden", "aragorn", "sauron"));
        return room;
    }

    /** Open plains: one movement point takes a party 1.25% of the map's width. */
    private static WarBot.Actions actions() {
        return new WarBot.Actions() {
            @Override
            public double cost(Room room, Party party, double x, double y) {
                return WarBot.mapDistance(party.x, party.y, x, y) / 1.25;
            }

            @Override
            public void move(Room room, Party party, double x, double y) {
                party.x = x;
                party.y = y;
                party.moved = true;
            }

            @Override
            public void attack(Room room, Party party, String targetId) {
                GameSessionController.applyAttack(room, party, targetId);
            }

            @Override
            public void destroyRing(Room room, Party bearer) {
                GameSessionController.resolveRingDestruction(room, bearer, () -> 3);
            }

            @Override
            public void endTurn(Room room) {
                GameSessionController.advanceTurn(room);
            }
        };
    }
}
