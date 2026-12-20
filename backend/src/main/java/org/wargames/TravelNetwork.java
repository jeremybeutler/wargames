package org.wargames;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

/**
 * The roads and rivers of one map, and the quickest way to travel by them. Shared by War of the
 * Ring and The Iron Throne. Built from &lt;map&gt;-ways.json, which scripts/draw_ways.mjs draws.
 *
 * A journey walks through the wilds to a road (or river), follows it, and walks off again at the
 * end. It never mixes roads with rivers. The wilds stretches are priced by the game, so this class
 * knows nothing of terrain, seas or the Wall.
 *
 * Coordinates are map percentages; distances are in % of map width until they are turned into
 * miles. Middle-earth is 2:1 and Westeros is square, so each network knows its map's shape.
 */
final class TravelNetwork {
    enum Kind { ROAD, RIVER;
        String key() { return name().toLowerCase(java.util.Locale.ROOT); }
    }

    /** Miles per movement point on a road or river, unless the game says otherwise for a spot. */
    static final double MILES_PER_POINT = 20;
    /** A road or river route is only worth offering if it covers at least this share of the trip. */
    static final double LEAST_SHARE = 0.5;

    private static final double NODE_SPACING = 0.25;
    private static final double JUNCTION_REACH = 0.3;
    private static final double CANDIDATE_SPACING = 0.8;
    private static final int CANDIDATES = 12;
    private static final double EPSILON = 1e-9;

    record Way(String name, Kind kind, List<String> places, List<double[]> points) {}

    /** A straight stretch through the wilds, as the game prices it. Infinite points: not allowed. */
    record Leg(double miles, double points, int riverCrossings, List<MovementPathCalculator.Segment> segments) {
        static final Leg BLOCKED = new Leg(0, Double.POSITIVE_INFINITY, 0, List.of());
    }

    interface Wilds {
        Leg leg(double fromX, double fromY, double toX, double toY);
    }

    interface Speed {
        /** Miles per movement point for a traveller on a road or river at this spot. */
        double at(double x, double y);
    }

    /** One traveller's trip. {@code noArrival} is a spot no road or river march may end on, or null. */
    record Trip(double fromX, double fromY, double toX, double toY, double mapWidthMiles,
                Wilds wilds, Speed speed, double[] noArrival) {}

    /**
     * A priced route. {@code path} is every bend from start to end, {@code wayMiles} the miles spent
     * on the road or river, and {@code name} the one it follows longest.
     */
    record Journey(Kind kind, String name, List<double[]> path, double miles, double movementPoints,
                   double wayMiles, List<MovementPathCalculator.Segment> segments, boolean complete,
                   Plan plan) {
        /** Where in the path the traveller reaches the road or river. */
        int joined() {
            double[] on = plan.way.get(0);
            return Math.hypot(path.get(0)[0] - on[0], path.get(0)[1] - on[1]) > 1e-6 ? 1 : 0;
        }

        double[] end() {
            return path.get(path.size() - 1);
        }

        /** The whole route to where the traveller is going, past any stop partway: for drawing it. */
        List<double[]> wholePath() {
            List<double[]> whole = new ArrayList<>();
            add(whole, plan.trip.fromX, plan.trip.fromY);
            for (double[] point : plan.way) add(whole, point[0], point[1]);
            add(whole, plan.trip.toX, plan.trip.toY);
            return List.copyOf(whole);
        }
    }

    /** What a journey was built from, so it can be cut short. */
    private record Plan(Trip trip, Leg on, List<double[]> way, double[] miles, double[] points, Leg off) {}

    private record Node(double x, double y, int way) {}
    private record Edge(int to, double width) {}

    private final List<Way> ways;
    private final Map<Kind, Graph> graphs = new HashMap<>();

    private static final Map<String, TravelNetwork> LOADED = new java.util.concurrent.ConcurrentHashMap<>();

    /** The roads and rivers of "middle-earth" or "westeros", read once. */
    static TravelNetwork load(String mapKey) {
        return LOADED.computeIfAbsent(mapKey, TravelNetwork::read);
    }

    private static TravelNetwork read(String mapKey) {
        String resource = "/" + mapKey + "-ways.json";
        try (InputStream input = TravelNetwork.class.getResourceAsStream(resource)) {
            if (input == null) throw new IllegalStateException("Missing " + resource);
            List<Way> loaded = new ArrayList<>();
            for (JsonNode way : new ObjectMapper().readTree(input).get("ways")) {
                List<double[]> points = new ArrayList<>();
                for (JsonNode point : way.get("points")) {
                    points.add(new double[] {point.get(0).asDouble(), point.get(1).asDouble()});
                }
                List<String> places = new ArrayList<>();
                for (JsonNode place : way.get("places")) places.add(place.asText());
                loaded.add(new Way(way.get("name").asText(),
                    "river".equals(way.get("kind").asText()) ? Kind.RIVER : Kind.ROAD, places, points));
            }
            return new TravelNetwork(loaded,
                "westeros".equals(mapKey) ? ThronesMap.HEIGHT_RATIO : MovementPathCalculator.WIDE_MAP);
        } catch (IOException error) {
            throw new UncheckedIOException(error);
        }
    }

    /** The map's height over its width. */
    private final double heightRatio;

    TravelNetwork(List<Way> ways) {
        this(ways, MovementPathCalculator.WIDE_MAP);
    }

    TravelNetwork(List<Way> ways, double heightRatio) {
        this.heightRatio = heightRatio;
        this.ways = List.copyOf(ways);
        for (Kind kind : Kind.values()) graphs.put(kind, new Graph(this.ways, kind));
    }

    List<Way> ways() {
        return ways;
    }

    /** The quickest journey of one kind, or null if none is possible or worth offering. */
    Journey route(Kind kind, Trip trip) {
        if (trip.noArrival != null
                && distance(trip.toX, trip.toY, trip.noArrival[0], trip.noArrival[1]) < 0.5) return null;
        Graph graph = graphs.get(kind);
        List<Integer> starts = graph.near(trip.fromX, trip.fromY);
        List<Integer> ends = graph.near(trip.toX, trip.toY);
        if (starts.isEmpty() || ends.isEmpty()) return null;

        Map<Integer, Leg> on = new HashMap<>();
        for (int node : starts) {
            Node at = graph.nodes.get(node);
            Leg leg = boarding(kind, trip.wilds.leg(trip.fromX, trip.fromY, at.x, at.y));
            if (Double.isFinite(leg.points)) on.put(node, leg);
        }
        Map<Integer, Leg> off = new HashMap<>();
        for (int node : ends) {
            Node at = graph.nodes.get(node);
            Leg leg = boarding(kind, trip.wilds.leg(at.x, at.y, trip.toX, trip.toY));
            if (Double.isFinite(leg.points)) off.put(node, leg);
        }
        if (on.isEmpty() || off.isEmpty()) return null;

        double[] best = new double[graph.nodes.size()];
        int[] back = new int[graph.nodes.size()];
        Arrays.fill(best, Double.POSITIVE_INFINITY);
        Arrays.fill(back, -1);
        PriorityQueue<double[]> queue = new PriorityQueue<>(Comparator.comparingDouble(entry -> entry[0]));
        on.forEach((node, leg) -> {
            best[node] = leg.points;
            queue.add(new double[] {leg.points, node});
        });
        int last = -1;
        double total = Double.POSITIVE_INFINITY;
        while (!queue.isEmpty()) {
            double[] entry = queue.poll();
            int node = (int) entry[1];
            if (entry[0] > best[node] + EPSILON) continue;
            if (entry[0] >= total) break;
            Leg leave = off.get(node);
            if (leave != null && entry[0] + leave.points < total) {
                total = entry[0] + leave.points;
                last = node;
            }
            for (Edge edge : graph.edges.get(node)) {
                double points = entry[0] + points(trip, graph.nodes.get(node), graph.nodes.get(edge.to), edge.width);
                if (points < best[edge.to] - EPSILON) {
                    best[edge.to] = points;
                    back[edge.to] = node;
                    queue.add(new double[] {points, edge.to});
                }
            }
        }
        if (last < 0) return null;
        // A road or river carries a risk and gives the traveller away, so it has to be quicker.
        if (total >= trip.wilds.leg(trip.fromX, trip.fromY, trip.toX, trip.toY).points) return null;

        List<Integer> order = new ArrayList<>();
        for (int node = last; node >= 0; node = back[node]) order.add(0, node);
        List<double[]> way = new ArrayList<>();
        double[] miles = new double[order.size()];
        double[] points = new double[order.size()];
        Map<String, Double> byName = new HashMap<>();
        for (int index = 0; index < order.size(); index++) {
            Node node = graph.nodes.get(order.get(index));
            way.add(new double[] {node.x, node.y});
            if (index == 0) continue;
            Node before = graph.nodes.get(order.get(index - 1));
            double width = distance(before.x, before.y, node.x, node.y);
            miles[index] = miles[index - 1] + width * trip.mapWidthMiles / 100;
            points[index] = points[index - 1] + points(trip, before, node, width);
            byName.merge(ways.get(node.way).name, width, Double::sum);
        }
        Leg first = on.get(order.get(0));
        Leg leave = off.get(last);
        double wayMiles = miles[miles.length - 1];
        double allMiles = first.miles + wayMiles + leave.miles;
        if (wayMiles <= EPSILON || wayMiles < allMiles * LEAST_SHARE) return null;
        String name = byName.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse("");
        return build(kind, name, new Plan(trip, first, way, miles, points, leave), wayMiles, leave, true);
    }

    /**
     * As much of the journey as {@code movement} points allow: all of it, or a stop partway. Null if
     * the traveller can't even get on the road, in which case they are better off in the wilds.
     */
    Journey within(Journey journey, double movement) {
        if (journey.movementPoints <= movement + 0.0001) return journey;
        Plan plan = journey.plan;
        double left = movement - plan.on.points;
        double[] points = plan.points;
        if (left <= EPSILON) return null;
        int end = points.length - 1;
        if (left >= points[end]) {
            // Off the road, but not all the way there: as far across country as the points allow.
            double[] from = plan.way.get(end);
            double low = 0;
            double high = 1;
            Leg best = null;
            for (int step = 0; step < 16; step++) {
                double t = (low + high) / 2;
                Leg leg = boarding(journey.kind, plan.trip.wilds.leg(from[0], from[1],
                    lerp(from[0], plan.trip.toX, t), lerp(from[1], plan.trip.toY, t)));
                if (leg.points <= left - points[end] + 0.0001) {
                    low = t;
                    best = leg;
                } else {
                    high = t;
                }
            }
            return build(journey.kind, journey.name, plan, plan.miles[end], best, false, low);
        }
        int index = 1;
        while (points[index] < left) index++;
        double share = (left - points[index - 1]) / (points[index] - points[index - 1]);
        return stopAt(journey, lerp(plan.miles[index - 1], plan.miles[index], share));
    }

    /** The journey ended after this many miles on the road or river itself. */
    Journey stopAt(Journey journey, double wayMiles) {
        return build(journey.kind, journey.name, journey.plan,
            Math.max(0, Math.min(wayMiles, journey.plan.miles[journey.plan.miles.length - 1])), null, false);
    }

    private static Journey build(Kind kind, String name, Plan plan, double wayMiles, Leg off, boolean complete) {
        return build(kind, name, plan, wayMiles, off, complete, 1);
    }

    /** Puts a journey together from its plan, following the way for {@code wayMiles}. */
    private static Journey build(Kind kind, String name, Plan plan, double wayMiles, Leg off, boolean complete,
                                 double offShare) {
        List<double[]> path = new ArrayList<>();
        add(path, plan.trip.fromX, plan.trip.fromY);
        add(path, plan.way.get(0)[0], plan.way.get(0)[1]);
        double wayPoints = 0;
        for (int index = 1; index < plan.way.size(); index++) {
            double[] from = plan.way.get(index - 1);
            double[] to = plan.way.get(index);
            if (plan.miles[index] <= wayMiles + EPSILON) {
                add(path, to[0], to[1]);
                wayPoints = plan.points[index];
                continue;
            }
            double share = (wayMiles - plan.miles[index - 1]) / (plan.miles[index] - plan.miles[index - 1]);
            if (share > EPSILON) {
                add(path, lerp(from[0], to[0], share), lerp(from[1], to[1], share));
                wayPoints = lerp(plan.points[index - 1], plan.points[index], share);
            }
            break;
        }
        List<MovementPathCalculator.Segment> segments = new ArrayList<>(plan.on.segments);
        segments.add(new MovementPathCalculator.Segment(kind.key(), wayMiles, wayPoints));
        double miles = plan.on.miles + wayMiles;
        double points = plan.on.points + wayPoints;
        if (off != null) {
            double[] from = plan.way.get(plan.way.size() - 1);
            add(path, lerp(from[0], plan.trip.toX, offShare), lerp(from[1], plan.trip.toY, offShare));
            segments.addAll(off.segments);
            miles += off.miles;
            points += off.points;
        }
        return new Journey(kind, name, List.copyOf(path), miles, points, wayMiles, List.copyOf(segments), complete, plan);
    }

    private static void add(List<double[]> path, double x, double y) {
        if (path.isEmpty() || Math.hypot(path.get(path.size() - 1)[0] - x, path.get(path.size() - 1)[1] - y) > 1e-6) {
            path.add(new double[] {x, y});
        }
    }

    /** Stepping on or off a river isn't crossing it, so that crossing is free. */
    private static Leg boarding(Kind kind, Leg leg) {
        if (kind != Kind.RIVER || leg.riverCrossings == 0) return leg;
        return new Leg(leg.miles, Math.max(0, leg.points - 1), leg.riverCrossings - 1, leg.segments);
    }

    private static double points(Trip trip, Node from, Node to, double width) {
        return width * trip.mapWidthMiles / 100 / trip.speed.at((from.x + to.x) / 2, (from.y + to.y) / 2);
    }

    private static double lerp(double from, double to, double t) {
        return from + (to - from) * t;
    }

    private double distance(double x1, double y1, double x2, double y2) {
        return Math.hypot(x1 - x2, (y1 - y2) * heightRatio);
    }

    /** Every road, or every river, cut into short steps and joined where they meet. */
    private final class Graph {
        final List<Node> nodes = new ArrayList<>();
        final List<List<Edge>> edges = new ArrayList<>();

        Graph(List<Way> ways, Kind kind) {
            for (int way = 0; way < ways.size(); way++) {
                if (ways.get(way).kind != kind) continue;
                double[] before = null;
                for (double[] point : ways.get(way).points) {
                    if (before == null) {
                        node(point[0], point[1], way);
                    } else {
                        int steps = Math.max(1, (int) Math.ceil(distance(before[0], before[1], point[0], point[1]) / NODE_SPACING));
                        for (int step = 1; step <= steps; step++) {
                            node(lerp(before[0], point[0], (double) step / steps), lerp(before[1], point[1], (double) step / steps), way);
                            link(nodes.size() - 2, nodes.size() - 1);
                        }
                    }
                    before = point;
                }
            }
            for (int first = 0; first < nodes.size(); first++) {
                for (int second = first + 1; second < nodes.size(); second++) {
                    Node a = nodes.get(first);
                    Node b = nodes.get(second);
                    if (a.way != b.way && distance(a.x, a.y, b.x, b.y) <= JUNCTION_REACH) link(first, second);
                }
            }
        }

        private void node(double x, double y, int way) {
            nodes.add(new Node(x, y, way));
            edges.add(new ArrayList<>());
        }

        private void link(int first, int second) {
            double width = distance(nodes.get(first).x, nodes.get(first).y, nodes.get(second).x, nodes.get(second).y);
            edges.get(first).add(new Edge(second, width));
            edges.get(second).add(new Edge(first, width));
        }

        /** The closest spots to get on or off, a little apart from each other. */
        List<Integer> near(double x, double y) {
            List<Integer> order = new ArrayList<>();
            for (int index = 0; index < nodes.size(); index++) order.add(index);
            double[] away = new double[nodes.size()];
            for (int index = 0; index < away.length; index++) away[index] = distance(x, y, nodes.get(index).x, nodes.get(index).y);
            order.sort(Comparator.comparingDouble(index -> away[index]));
            List<Integer> chosen = new ArrayList<>();
            for (int index : order) {
                Node node = nodes.get(index);
                boolean crowded = chosen.stream().map(nodes::get)
                    .anyMatch(other -> distance(node.x, node.y, other.x, other.y) < CANDIDATE_SPACING);
                if (!crowded) chosen.add(index);
                if (chosen.size() == CANDIDATES) break;
            }
            return chosen;
        }
    }
}
