package org.wargames;

import java.util.*;
import org.wargames.ThronesMap.Place;
import org.wargames.ThronesState.House;
import org.wargames.ThronesState.Room;

/** Named routes on the painted board. Coordinates are always read from the map. */
final class WesterosRoutes {
    static final int VERSION = 3;
    static final int CLASSIC = 4;
    static boolean council(Room room) { return room.rulesVersion == VERSION; }
    record Link(String a, String b, boolean sea) {}
    record Option(String name, String mode) {}
    record Board(List<Link> links, String here, List<Option> options, int pressCost, String breach, int councilRound) {}

    private static final String ROADS = """
        The Fist of the First Men|The Lands of Always Winter|Craster's Keep|Hardhome
        The Fist of the First Men|The Shadow Tower|Castle Black|Eastwatch-by-the-Sea|Hardhome
        Craster's Keep|Castle Black|Winterfell|Moat Cailin|The Twins|Riverrun|Casterly Rock|Lannisport|Oldtown|Highgarden
        The Shadow Tower|Deepwood Motte|Torrhen's Square|Moat Cailin|White Harbor|The Dreadfort|Last Hearth|Castle Black
        Eastwatch-by-the-Sea|Last Hearth|Winterfell|The Dreadfort
        Deepwood Motte|Winterfell|Torrhen's Square
        Winterfell|White Harbor
        The Eyrie|Harrenhal|The Twins
        Riverrun|Harrenhal|King's Landing|Storm's End|Sunspear|Yronwood|Starfall|Oldtown
        The Eyrie|King's Landing|Bitterbridge|Highgarden|Yronwood
        Casterly Rock|Stoney Sept|Riverrun
        Harrenhal|Stoney Sept|Bitterbridge|Storm's End|Yronwood
        Lannisport|Bitterbridge
        Braavos|Pentos|Norvos|Qohor
        Braavos|Norvos|Myr|Pentos
        Myr|Tyrosh|Lys|Volantis|Valyria|Astapor|Yunkai|Meereen
        Volantis|Astapor
        Qohor|Meereen
        """;
    private static final String SEAS = """
        Torrhen's Square|Pyke|Lannisport
        Pyke|Riverrun
        Pyke|Oldtown|Starfall|Sunspear|Lys
        White Harbor|The Eyrie
        White Harbor|Braavos|Dragonstone|King's Landing
        White Harbor|Dragonstone|Storm's End|Tyrosh|Dragonstone|Pentos
        King's Landing|Myr
        Sunspear|Storm's End
        Eastwatch-by-the-Sea|White Harbor
        """;

    private final Map<String, Place> places = new LinkedHashMap<>();
    private final Map<String, List<Link>> exits = new HashMap<>();
    private final List<Link> links = new ArrayList<>();

    WesterosRoutes(ThronesMap map) {
        for (Place place : map.places()) places.put(place.name(), place);
        connect(ROADS, false);
        connect(SEAS, true);
    }

    private void connect(String paths, boolean sea) {
        paths.lines().forEach(line -> {
            String[] names = line.split("[|]");
            for (int i = 1; i < names.length; i++) {
                Link link = new Link(names[i-1], names[i], sea);
                for (String name : List.of(link.a, link.b)) {
                    if (!places.containsKey(name)) throw new IllegalArgumentException("Unknown location " + name);
                    exits.computeIfAbsent(name, k -> new ArrayList<>()).add(link);
                }
                links.add(link);
            }
        });
    }

    static boolean enabled(Room room) { return room.rulesVersion >= VERSION; }

    Place at(double x, double y) {
        return places.values().stream().filter(p -> ThronesMap.distance(x,y,p.x(),p.y()) < 0.001)
            .findFirst().orElse(null);
    }

    // Legal exits depend only on the moving house and public information, never on opponents.
    private Map<String,String> exits(ThronesGame game, Room room, House mover, String from) {
        Map<String,String> result = new LinkedHashMap<>();
        boolean dead = ThronesRules.isDead(mover.id);
        boolean storm = game.fateActive(room, "storm");
        for (Link link : exits.getOrDefault(from, List.of())) {
            if (link.sea && (dead || (storm && mover.dragons.isEmpty()))) continue;
            String to = link.a.equals(from) ? link.b : link.a;
            result.put(to, link.sea ? "sail" : "land");
        }
        if ("greyjoy".equals(mover.id) && places.get(from).port() && !storm) {
            for (Place p : places.values()) {
                if (p.port() && p.y() > 15 && places.get(from).y() > 15) result.putIfAbsent(p.name(), "sail");
            }
        }
        if (!mover.dragons.isEmpty() || (dead && mover.movementRemaining > mover.movementMax)) {
            for (String via : List.copyOf(result.keySet())) {
                if (dead && ThronesRules.WALL_CASTLES.contains(via) && !room.wallBreached) continue;
                for (Link link : exits.getOrDefault(via, List.of())) {
                    if (dead && link.sea) continue;
                    if (storm && link.sea && mover.dragons.isEmpty()) continue;
                    String to = link.a.equals(via) ? link.b : link.a;
                    result.putIfAbsent(to, dead ? "land" : "fly");
                }
            }
            if (!dead) result.replaceAll((k,v) -> "fly");
        }
        result.remove(from);
        return result;
    }

    Map<String,String> legal(ThronesGame game, Room room, House mover) {
        Place here = at(mover.x,mover.y);
        if (here == null) return Map.of();
        var options = exits(game,room,mover,here.name());
        options.entrySet().removeIf(entry -> {
            Place target = places.get(entry.getKey());
            if ("fly".equals(entry.getValue())) return false;
            try {
                game.checkWall(room,mover,target.x(),target.y());
                return false;
            } catch (ThronesGame.RuleException blocked) {
                return true;
            }
        });
        return options;
    }

    Board board(ThronesGame game, Room room, House own) {
        if (!enabled(room) || !"campaign".equals(room.status)) return null;
        Place here = own == null || !own.alive ? null : at(own.x,own.y);
        List<Option> options = here == null ? List.of() : legal(game,room,own).entrySet().stream()
            .map(e -> new Option(e.getKey(),e.getValue())).toList();
        return new Board(links, here == null ? null : here.name(), options, ThronesGame.PRESS_COST,
            here == null ? null : own.breach, council(room) ? ThronesGame.COUNCIL_ROUND : 0);
    }

    /** Shortest path in turns, with the same first step the player could choose. */
    Place next(ThronesGame game, Room room, House mover, double x, double y) {
        Place goal = at(x,y);
        Place origin = at(mover.x,mover.y);
        if (origin == null || goal == null || origin.equals(goal)) return null;
        var first = new HashMap<String,String>();
        var queue = new ArrayDeque<String>();
        queue.add(origin.name());
        first.put(origin.name(),origin.name());
        while (!queue.isEmpty()) {
            String current = queue.remove();
            boolean start = current.equals(origin.name());
            var options = start ? legal(game,room,mover) : exits(game,room,mover,current);
            for (String dest : options.keySet()) {
                if (first.containsKey(dest)) continue;
                String step = start ? dest : first.get(current);
                if (dest.equals(goal.name())) return places.get(step);
                first.put(dest, step);
                queue.add(dest);
            }
        }
        return null;
    }
}
