package org.wargames;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class GameAccess {
    public Map<String,GamePush.Subscription> subscriptions = new HashMap<>();
    public boolean announced;
    public long warnAt;
    final transient Set<GamePush.Alert> alerts = new HashSet<>();

    void alert(String id, String type) {
        if (subscriptions.containsKey(id)) alerts.add(new GamePush.Alert(id,type));
    }

    static final String HOST = SeatSessions.HOST_SEAT;

    /** Where this game's party went next. */
    public record Next(String kind, String code) {}
    public Next next;
    /** Seats whose player left the party after the game. */
    public Set<String> quit = new HashSet<>();
    /** In a lobby the party moved to: the names of everyone expected. */
    public java.util.List<String> party = new java.util.ArrayList<>();

    public Map<String,String> hashes = new HashMap<>();
    public Map<String,Stop> stops = new HashMap<>();
    public record Stop(double x, double y, boolean trouble) {}

    void march(String seat, TravelNetwork.Journey journey, boolean trouble) {
        stops.remove(seat);
        if (trouble || !journey.complete()) {
            var path = journey.wholePath();
            double[] end = path.get(path.size() - 1);
            stops.put(seat, new Stop(end[0], end[1], trouble));
        }
    }

    void pressed(String seat, double x, double y) {
        Stop stop = stops.get(seat);
        if (stop == null) return;
        if (Math.hypot(stop.x - x, stop.y - y) < 0.00001) stops.remove(seat);
        else stops.put(seat, new Stop(stop.x, stop.y, false));
    }

    String issue(String seat) {
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        String code = SeatSessions.newSecret().substring(0, 14);
        hashes.put(seat, SeatSessions.hash(code));
        return code;
    }

    String recover(String code) {
        return hashes.entrySet().stream().filter(e -> SeatSessions.matches(code, e.getValue()))
            .map(Map.Entry::getKey).findFirst().orElseThrow(() ->
                new ResponseStatusException(HttpStatus.FORBIDDEN, "Check your recovery code."));
    }
}
