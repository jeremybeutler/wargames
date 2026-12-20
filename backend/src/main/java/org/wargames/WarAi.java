package org.wargames;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Optional: lets Google's Gemini API choose the moves of War of the Ring's AI bots. The server
 * lists the bot's legal options with their odds ({@link WarBot#brief}) and the model picks one.
 *
 * <p>The question is sent as soon as the bot's turn comes up, so the answer normally arrives
 * during the pause before every bot turn. If it is late, wrong or refused, the bot plays that
 * turn as a hard bot; a game never waits on the AI for more than {@link #GRACE_MS}.
 * Only what the bot's team can see is sent, with leaders' names and never players' names.
 */
@Component
@RestController
public class WarAi {
    private static final Logger LOG = LoggerFactory.getLogger(WarAi.class);
    /** The longest an answer may take, counted from when the bot's turn came up. */
    static final long TIMEOUT_MS = 5000;
    /** How long a due turn waits for an answer still on its way. */
    static final long GRACE_MS = 1500;
    /**
     * After the API refuses (a used-up quota, a bad key), don't ask again for this long. Each
     * refusal in a row doubles it, up to the maximum; one good answer resets it.
     */
    static final long BACK_OFF_MS = 5_000;
    private static final long MAX_BACK_OFF_MS = 300_000;
    /** An overloaded API (a 5xx answer) is asked once more, if it said so within this long. */
    private static final long RETRY_WITHIN_MS = 2500;

    /** Answers are kept this long, so a screen that polls around the turn's end doesn't ask twice. */
    private static final long KEEP_MS = 120_000;

    /** Games nobody has played for this long are forgotten. */
    private static final long FORGET_MS = 6 * 60 * 60 * 1000L;

    private record Intent(long since, String text, List<String> journey) {}

    private record Thinking(long since, String place, CompletableFuture<WarBot.Choice> answer) {}

    private final String key;
    private final String model;
    private final String url;
    private final String thinkingLevel;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    /** "CODE:turn" → the answer on its way. */
    private final Map<String, Thinking> thinking = new ConcurrentHashMap<>();
    /** "CODE:" + party id → what that leader last said and where it has been. Kept in memory only. */
    private final Map<String, Intent> intents = new ConcurrentHashMap<>();
    private volatile long quietUntil;
    private final AtomicInteger refusals = new AtomicInteger();

    public WarAi(@Value("${chronicle.gemini.key:}") String key,
                 @Value("${war.ai.model:gemini-3.5-flash-lite}") String model,
                 @Value("${war.ai.url:https://generativelanguage.googleapis.com/v1beta}") String url,
                 @Value("${war.ai.thinking:minimal}") String thinkingLevel,
                 ObjectMapper json) {
        this.key = key == null ? "" : key.trim();
        this.model = model;
        this.url = url;
        this.thinkingLevel = thinkingLevel;
        this.json = json;
    }

    boolean enabled() {
        return !key.isEmpty();
    }

    /** Whether the lobby can offer AI bots. */
    @GetMapping("/api/bots/ai")
    public Map<String, Boolean> available() {
        return Map.of("available", enabled());
    }

    /** What a leader knows beyond the board. The brief shows it only its own side's words. */
    WarBot.Memory memory(String code, String partyId) {
        Map<String, String> found = new HashMap<>();
        intents.forEach((speaker, intent) -> {
            if (speaker.startsWith(code + ":") && !intent.text().isEmpty()) found.put(speaker.substring(code.length() + 1), intent.text());
        });
        Intent own = intents.get(code + ":" + partyId);
        return new WarBot.Memory(found, own == null ? List.of() : own.journey());
    }

    /** Starts thinking about a turn, unless it already has. {@code turn} names the turn within the game. */
    void think(String code, String turn, Supplier<WarBot.Brief> brief) {
        if (!enabled() || System.currentTimeMillis() < quietUntil) return;
        long now = System.currentTimeMillis();
        thinking.values().removeIf(old -> now - old.since() > KEEP_MS);
        thinking.computeIfAbsent(code + ":" + turn, ignored -> {
            WarBot.Brief question = brief.get();
            return new Thinking(now, question.place(), ask(question));
        });
    }

    /** The answer for this turn, or null if there is none in time (the caller then plays as a hard bot). */
    WarBot.Choice take(String code, String turn) {
        Thinking current = thinking.get(code + ":" + turn);
        if (current == null) return null;
        try {
            WarBot.Choice choice = current.answer().get(GRACE_MS, TimeUnit.MILLISECONDS);
            long now = System.currentTimeMillis();
            intents.values().removeIf(old -> now - old.since() > FORGET_MS);
            String speaker = code + turn.substring(turn.indexOf(':'));
            intents.compute(speaker, (ignored, before) -> {
                List<String> journey = new ArrayList<>(before == null ? List.of() : before.journey());
                journey.add("round " + turn.substring(0, turn.indexOf(':')) + " " + current.place());
                return new Intent(now, choice.intent(), List.copyOf(journey.subList(Math.max(0, journey.size() - 6), journey.size())));
            });
            return choice;
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception late) {
            current.answer().cancel(true);
            Throwable cause = late.getCause() == null ? late : late.getCause();
            LOG.info("The AI bot in {} had no answer, so the hard bot plays this turn: {}", code, cause.toString());
            return null;
        }
    }

    private CompletableFuture<WarBot.Choice> ask(WarBot.Brief brief) {
        long started = System.currentTimeMillis();
        try {
            Map<String, Object> flag = Map.of("type", "boolean");
            // In this order, so the leader puts its purpose into words before it chooses.
            Map<String, Object> fields = new LinkedHashMap<>();
            fields.put("intent", Map.of("type", "string"));
            fields.put("option", Map.of("type", "integer"));
            fields.put("attack", flag);
            fields.put("ability", flag);
            fields.put("wearRing", flag);
            Map<String, Object> schema = Map.of("type", "object", "properties", fields, "required", List.copyOf(fields.keySet()));
            String body = json.writeValueAsString(Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", brief.prompt())))),
                "generationConfig", Map.of(
                    "maxOutputTokens", 1024,
                    "thinkingConfig", Map.of("thinkingLevel", thinkingLevel),
                    "responseMimeType", "application/json",
                    "responseJsonSchema", schema)));
            HttpRequest request = HttpRequest.newBuilder(URI.create(url + "/models/" + model + ":generateContent"))
                .timeout(Duration.ofMillis(TIMEOUT_MS))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", key)
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
            return http.sendAsync(request, HttpResponse.BodyHandlers.ofString()).thenCompose(response ->
                response.statusCode() >= 500 && System.currentTimeMillis() - started < RETRY_WITHIN_MS
                    ? http.sendAsync(request, HttpResponse.BodyHandlers.ofString())
                    : CompletableFuture.completedFuture(response)).thenApply(response -> {
                if (response.statusCode() != 200) {
                    if (response.statusCode() < 500) {
                        long wait = Math.min(MAX_BACK_OFF_MS, BACK_OFF_MS << Math.min(10, refusals.getAndIncrement()));
                        quietUntil = System.currentTimeMillis() + wait;
                    }
                    throw new IllegalStateException("Gemini answered " + response.statusCode() + " " + reason(response.body()));
                }
                refusals.set(0);
                WarBot.Choice choice = read(response.body(), brief);
                LOG.info("The AI bot chose in {} ms", System.currentTimeMillis() - started);
                return choice;
            });
        } catch (Exception failure) {
            return CompletableFuture.failedFuture(failure);
        }
    }

    private static String brief(String intent) {
        String clean = intent.replaceAll("[\\s\"]+", " ").trim();
        return clean.length() > 200 ? clean.substring(0, 200) : clean;
    }

    /** Google's own words for why it refused, for the log. */
    private String reason(String body) {
        try {
            JsonNode error = json.readTree(body).path("error");
            String text = (error.path("status").asText("") + ": " + error.path("message").asText("")).replaceAll("\\s+", " ");
            return text.length() > 300 ? text.substring(0, 300) : text;
        } catch (com.fasterxml.jackson.core.JsonProcessingException unreadable) {
            return "";
        }
    }

    private WarBot.Choice read(String body, WarBot.Brief brief) {
        try {
            StringBuilder text = new StringBuilder();
            for (JsonNode part : json.readTree(body).path("candidates").path(0).path("content").path("parts")) {
                if (!part.path("thought").asBoolean(false)) text.append(part.path("text").asText(""));
            }
            JsonNode answer = json.readTree(text.toString());
            int number = answer.path("option").asInt(0);
            if (number < 1 || number > brief.options().size()) throw new IllegalStateException("no such option: " + number);
            return new WarBot.Choice(brief.options().get(number - 1), answer.path("attack").asBoolean(false),
                answer.path("ability").asBoolean(false), answer.path("wearRing").asBoolean(false), brief(answer.path("intent").asText("")));
        } catch (com.fasterxml.jackson.core.JsonProcessingException unreadable) {
            throw new IllegalStateException("unreadable answer");
        }
    }
}
