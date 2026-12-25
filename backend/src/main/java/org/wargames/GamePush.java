package org.wargames;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.security.Security;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;
import nl.martijndwars.webpush.AbstractPushService;
import nl.martijndwars.webpush.Encoding;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.Urgency;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** One opt-in browser per seat. No positions, names or game events in the payload. */
@Service
class GamePush {
    static final Set<String> TYPES = Set.of("turn","minute","attack","offer","cover","over");
    record Subscription(String endpoint, String p256dh, String auth, Set<String> types) {}
    record Alert(String seat, String type) {}
    record State(GameAccess access, TurnClock clock, boolean over) {}
    private final ObjectMapper json;
    private final String key;
    private final Sender sender;
    private final Map<String,Long> visible = new ConcurrentHashMap<>();
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
        .followRedirects(HttpClient.Redirect.NEVER).build();
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread thread = new Thread(r, "game-notifications");
        thread.setDaemon(true);
        return thread;
    });

    GamePush(ObjectMapper json, @Value("${VAPID_PUBLIC_KEY:}") String pub,
            @Value("${VAPID_PRIVATE_KEY:}") String priv, @Value("${VAPID_SUBJECT:}") String subject) {
        this.json = json;
        Sender configured = null;
        if (!pub.isBlank() && !priv.isBlank() && !subject.isBlank()) {
            try {
                Security.addProvider(new BouncyCastleProvider());
                configured = new Sender(pub, priv, subject);
            } catch (Exception invalid) {
                org.slf4j.LoggerFactory.getLogger(GamePush.class).warn("Push disabled: check VAPID configuration.");
            }
        }
        sender = configured;
        key = sender == null ? "" : pub;
    }

    String key() { return key; }

    static boolean allowed(String endpoint) {
        if (endpoint == null || endpoint.length() > 2048) return false;
        try {
            URI url = URI.create(endpoint);
            String host = url.getHost();
            return "https".equals(url.getScheme()) && url.getRawUserInfo() == null && url.getPort() == -1
                && url.getFragment() == null && host != null && url.getPath().length() > 1
                && (Set.of("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com",
                    "wns.windows.com").contains(host) || host.endsWith(".notify.windows.com")
                    || host.endsWith(".push.apple.com"));
        } catch (IllegalArgumentException bad) {
            return false;
        }
    }

    static boolean valid(Subscription sub) {
        if (sub == null || !allowed(sub.endpoint) || sub.types == null || !TYPES.containsAll(sub.types)) return false;
        try {
            var decoder = Base64.getUrlDecoder();
            return sub.p256dh != null && sub.auth != null && decoder.decode(sub.p256dh).length == 65
                && decoder.decode(sub.auth).length == 16;
        } catch (IllegalArgumentException bad) {
            return false;
        }
    }

    void presence(String code, String seat, String flag) {
        if (sender == null || seat == null) return;
        long now = System.currentTimeMillis();
        if ("1".equals(flag)) visible.put(code+seat,now);
        else visible.remove(code+seat);
        if (visible.size() > 1000) visible.values().removeIf(last -> now-last > 6000);
    }

    void saved(String code, String game, State state, boolean changed, Supplier<State> read,
               BiConsumer<String,Subscription> expire) {
        GameAccess access = state.access;
        TurnClock clock = state.clock;
        if (sender == null || access.subscriptions.isEmpty()) return;
        if (state.over && !access.announced) {
            access.announced = true;
            access.subscriptions.keySet().forEach(id -> access.alert(id,"over"));
        } else if (changed && !state.over) {
            access.alert(clock.active,"turn");
            clock.team.forEach(id -> access.alert(id,"turn"));
        }
        boolean warning = !state.over && clock.deadline > 0 && clock.deadline != access.warnAt
            && access.subscriptions.containsKey(clock.active);
        access.warnAt = access.subscriptions.containsKey(clock.active) ? clock.deadline : 0;
        var alerts = List.copyOf(access.alerts);
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                for (Alert alert : alerts) worker.execute(() -> send(code,game,state,alert,read,expire));
                if (warning && clock.deadline - System.currentTimeMillis() >= 59000) worker.schedule(() ->
                    send(code,game,state,new Alert(clock.active,"minute"),read,expire),
                    Math.max(0,clock.deadline-System.currentTimeMillis()-60000),TimeUnit.MILLISECONDS);
            }
        });
    }

    private void send(String code, String game, State snapshot, Alert alert, Supplier<State> read,
                      BiConsumer<String,Subscription> expire) {
        String seat = alert.seat;
        Subscription sub = snapshot.access.subscriptions.get(seat);
        if (sub == null || !sub.types.contains(consent(alert.type)) || !valid(sub)) return;
        try {
            // Wait for the committing request to release its lock. Recheck ownership and stale timers.
            State fresh = BotScheduler.withLock(code, read);
            if (!sub.equals(fresh.access.subscriptions.get(seat))) return;
            if (fresh.over && !"over".equals(consent(alert.type))) return;
            long now = System.currentTimeMillis();
            if (now - visible.getOrDefault(code+seat,0L) < 5500) return;
            if (Set.of("turn","minute").contains(alert.type) && (fresh.clock.paused
                || !fresh.clock.acts(seat) || fresh.clock.round != snapshot.clock.round
                || fresh.clock.covered.contains(seat) || seat.equals(fresh.clock.finishing))) return;
            if ("minute".equals(alert.type) && (fresh.clock.deadline != snapshot.clock.deadline
                || fresh.clock.deadline <= now)) return;
            var data = json.writeValueAsBytes(Map.of("type",alert.type,"url","/?"+game+"="+code+"&seat="+seat));
            int status = client.send(sender.prepare(sub,data,keepFor(alert.type)),HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status == 404 || status == 410) BotScheduler.withLock(code, () -> {
                expire.accept(seat,sub);
                return null;
            });
        } catch (Exception failed) {
            org.slf4j.LoggerFactory.getLogger(GamePush.class).warn("Could not deliver a game alert.");
        }
    }

    /** The choice that allows an alert: whoever wants to hear a game is over also hears where the party goes next. */
    static String consent(String type) { return "party".equals(type) ? "over" : type; }

    /** Seconds a phone that is asleep or offline can still receive an alert. A one-minute warning is useless later. */
    static int keepFor(String type) { return "minute".equals(type) ? 60 : 3600; }

    static class Sender extends AbstractPushService<Sender> {
        Sender(String pub, String priv, String subject) throws Exception { super(pub,priv,subject); }
        java.net.http.HttpRequest prepare(Subscription sub, byte[] payload, int seconds) throws Exception {
            var message = Notification.builder().endpoint(sub.endpoint).userPublicKey(sub.p256dh)
                .userAuth(sub.auth).payload(payload).ttl(seconds).urgency(Urgency.HIGH).build();
            var encoded = prepareRequest(message,Encoding.AES128GCM);
            var request = java.net.http.HttpRequest.newBuilder(URI.create(sub.endpoint)).timeout(Duration.ofSeconds(8));
            encoded.getHeaders().forEach(request::header);
            return request.POST(java.net.http.HttpRequest.BodyPublishers.ofByteArray(encoded.getBody())).build();
        }
    }
}
