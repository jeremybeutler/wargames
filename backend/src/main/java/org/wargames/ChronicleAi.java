package org.wargames;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Optional: retells each chronicle entry with Google's Gemini API (its free tier is enough for
 * family games). Turned on by setting GEMINI_API_KEY; without it the template drafts stand.
 * Only the round's public facts and the leaders' names are sent, never players' names.
 */
@Component
public class ChronicleAi {
    private static final Logger LOG = LoggerFactory.getLogger(ChronicleAi.class);
    private static final int MAX_LENGTH = 700;

    private final String key;
    private final String model;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private final ExecutorService worker = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "chronicle-ai");
        thread.setDaemon(true);
        return thread;
    });
    /** Entries already sent ("CODE:round"), so each is asked for once. */
    private final Set<String> requested = ConcurrentHashMap.newKeySet();

    public ChronicleAi(@Value("${chronicle.gemini.key:}") String key,
                       @Value("${chronicle.gemini.model:gemini-2.5-flash}") String model,
                       ObjectMapper json) {
        this.key = key == null ? "" : key.trim();
        this.model = model;
        this.json = json;
    }

    boolean enabled() {
        return !key.isEmpty();
    }

    /** Asks for a retelling in the background; {@code apply} receives the new text if one comes back. */
    void retell(String code, Chronicle.Entry entry, Consumer<String> apply) {
        if (!enabled() || !requested.add(code + ":" + entry.round)) return;
        List<String> facts = List.copyOf(entry.facts);
        String draft = entry.text;
        int round = entry.round;
        boolean last = entry.last;
        worker.submit(() -> {
            try {
                String text = ask(prompt(round, facts, draft, last));
                if (text != null) apply.accept(text);
            } catch (Exception failure) {
                LOG.info("The chronicle AI could not retell round {} of {}: {}", round, code, failure.getMessage());
            }
        });
    }

    private static String prompt(int round, List<String> facts, String draft, boolean last) {
        return "You are the chronicler of a family board game set in Tolkien's Middle-earth, the War of the Ring. "
            + "Retell what happened in round " + round + (last ? ", the final round," : "")
            + " in 2 to 4 sentences, in the voice of an old chronicle: vivid but plain, no headings, no lists, no quotation marks around the whole text. "
            + "Use only these facts and do not invent other battles, deaths or outcomes:\n- "
            + (facts.isEmpty() ? "No battles were fought; the armies moved unseen." : String.join("\n- ", facts))
            + (last ? "\nEnd with how the war was won." : "")
            + "\nA plain draft, for reference: " + draft;
    }

    private String ask(String prompt) throws Exception {
        String body = json.writeValueAsString(Map.of(
            "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
            "generationConfig", Map.of("temperature", 0.9, "maxOutputTokens", 1024)));
        HttpRequest request = HttpRequest.newBuilder(URI.create(
                "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"))
            .timeout(Duration.ofSeconds(40))
            .header("Content-Type", "application/json")
            .header("x-goog-api-key", key)
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("Gemini answered " + response.statusCode());
        }
        JsonNode parts = json.readTree(response.body()).path("candidates").path(0).path("content").path("parts");
        StringBuilder text = new StringBuilder();
        for (JsonNode part : parts) {
            if (!part.path("thought").asBoolean(false)) text.append(part.path("text").asText(""));
        }
        String clean = text.toString().replaceAll("[*#_`]", "").replaceAll("\\s+", " ").trim();
        if (clean.isEmpty()) return null;
        return clean.length() > MAX_LENGTH ? clean.substring(0, MAX_LENGTH).replaceAll("\\s+\\S*$", "") + "…" : clean;
    }
}
