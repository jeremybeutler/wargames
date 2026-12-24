package org.wargames;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.wargames.TravelNetwork.Journey;
import org.wargames.TravelNetwork.Kind;
import org.wargames.TravelNetwork.Leg;
import org.wargames.TravelNetwork.Trip;
import org.wargames.TravelNetwork.Way;
import org.wargames.model.TerrainRegion;

class TravelNetworkTest {
    private static final TravelNetwork.Speed NORMAL = (x, y) -> TravelNetwork.MILES_PER_POINT;

    // ---------------------------------------------------------------- made-up roads

    @Test
    void walksToTheRoadFollowsItAndWalksOff() {
        Journey journey = flat(way("Long Road", Kind.ROAD, 10, 50, 90, 50)).route(Kind.ROAD, trip(10, 54, 90, 50));

        // Straight down to the road would be 20 miles at 15 a point, then 800 at 20. Slanting is quicker.
        assertEquals("Long Road", journey.name());
        assertTrue(journey.wayMiles() > 750 && journey.wayMiles() < 800);
        assertTrue(journey.movementPoints() > 40 && journey.movementPoints() < 20 / 15.0 + 40);
        assertTrue(journey.complete());
        assertEquals(90, journey.end()[0], 0.001);
        assertEquals(journey.movementPoints(), journey.segments().stream().mapToDouble(MovementPathCalculator.Segment::movementPoints).sum(), 0.001);
    }

    @Test
    void changesRoadsWhereTheyMeet() {
        TravelNetwork network = flat(way("East", Kind.ROAD, 10, 50, 50, 50), way("South", Kind.ROAD, 50, 50, 50, 70));

        Journey journey = network.route(Kind.ROAD, trip(10, 50, 50, 70));

        assertEquals(500, journey.miles(), 5);
        assertEquals(25, journey.movementPoints(), 0.3);
    }

    @Test
    void neverMixesRoadsAndRivers() {
        TravelNetwork network = flat(way("Road", Kind.ROAD, 10, 50, 50, 50), way("River", Kind.RIVER, 50, 50, 90, 50));

        assertEquals("Road", network.route(Kind.ROAD, trip(10, 50, 50, 50)).name());
        assertEquals("River", network.route(Kind.RIVER, trip(50, 50, 90, 50)).name());
        assertNull(network.route(Kind.RIVER, trip(10, 50, 40, 50)));
    }

    @Test
    void isNotOfferedWhenMostOfTheTripWouldBeOffTheRoad() {
        assertNull(flat(way("Far Road", Kind.ROAD, 40, 10, 60, 10)).route(Kind.ROAD, trip(40, 90, 60, 90)));
        assertNull(flat().route(Kind.ROAD, trip(10, 50, 90, 50)));
    }

    @Test
    void isNotOfferedWhenTheWildsAreQuicker() {
        TravelNetwork network = flat(way("Long Way Round", Kind.ROAD, 10, 50, 10, 90, 50, 90, 50, 50));

        assertNull(network.route(Kind.ROAD, trip(10, 50, 50, 50)));
        // Unless there is no way across country at all.
        TravelNetwork.Wilds gulf = (fromX, fromY, toX, toY) -> Math.abs(fromX - toX) > 5 ? Leg.BLOCKED
            : wilds(1000, List.of()).leg(fromX, fromY, toX, toY);
        assertNotNull(network.route(Kind.ROAD, new Trip(10, 50, 50, 50, 1000, gulf, NORMAL, null)));
    }

    @Test
    void bridgesRiversForFree() {
        TerrainRegion river = region("river", 2, 50, 30, 50, 70);
        TravelNetwork network = flat(way("Bridge Road", Kind.ROAD, 10, 50, 90, 50));

        Journey journey = network.route(Kind.ROAD, new Trip(10, 50, 90, 50, 1000, wilds(1000, List.of(river)), NORMAL, null));

        assertEquals(40, journey.movementPoints(), 0.01);
    }

    @Test
    void steppingOntoARiverIsNotACrossing() {
        // The old river stroke lies a hair this side of the line being travelled.
        TerrainRegion stroke = region("river", 2, 10, 49.9, 90, 49.9);
        TravelNetwork network = flat(way("River", Kind.RIVER, 10, 50, 90, 50));

        Journey journey = network.route(Kind.RIVER, new Trip(10, 40, 90, 50, 1000, wilds(1000, List.of(stroke)), NORMAL, null));

        // The same trip with no stroke to cross: a charged crossing would make it a whole point dearer.
        double free = network.route(Kind.RIVER, trip(10, 40, 90, 50)).movementPoints();
        assertEquals(free, journey.movementPoints(), 0.7);
        assertEquals(1, wilds(1000, List.of(stroke)).leg(20, 40, 20, 50).riverCrossings());
    }

    @Test
    void stopsPartwayWhenThePointsRunOut() {
        TravelNetwork network = flat(way("Long Road", Kind.ROAD, 10, 50, 90, 50));
        Journey whole = network.route(Kind.ROAD, trip(10, 50, 90, 50));

        Journey part = network.within(whole, 12);

        assertFalse(part.complete());
        GameAccess access = new GameAccess();
        access.march("a", part, false);
        assertEquals(90, access.stops.get("a").x(), .001);
        access.march("a", part, true);
        assertTrue(access.stops.get("a").trouble());
        access.pressed("a", 34, 50);
        assertFalse(access.stops.get("a").trouble());
        access.pressed("a", 90, 50);
        assertTrue(access.stops.isEmpty());
        assertEquals(12, part.movementPoints(), 0.01);
        assertEquals(34, part.end()[0], 0.05);
        assertSame(whole, network.within(whole, 40));
    }

    @Test
    void stopsPartwayAcrossCountryAfterLeavingTheRoad() {
        TravelNetwork network = flat(way("Road", Kind.ROAD, 10, 50, 50, 50));
        Journey whole = network.route(Kind.ROAD, trip(10, 50, 60, 50));

        Journey part = network.within(whole, 22);

        assertEquals(22, part.movementPoints(), 0.05);
        assertEquals(53, part.end()[0], 0.1);
    }

    @Test
    void cannotTakeTheRoadWhenItIsTooFarToReach() {
        TravelNetwork network = flat(way("Road", Kind.ROAD, 10, 50, 90, 50));
        Journey whole = network.route(Kind.ROAD, trip(10, 90, 90, 50));

        assertNull(network.within(whole, 12));
    }

    @Test
    void snowSlowsTheRoadWhereItLies() {
        TravelNetwork network = flat(way("Kingsroad", Kind.ROAD, 50, 10, 50, 90));

        Journey journey = network.route(Kind.ROAD, new Trip(50, 10, 50, 90, 1000,
            wilds(1000, List.of(region("snow", 30, 50, 0, 50, 35))), (x, y) -> y < 50 ? 8 : 20, null));

        assertEquals(200 / 8.0 + 200 / 20.0, journey.movementPoints(), 0.2);
    }

    @Test
    void refusesGroundTheGameBlocks() {
        TravelNetwork network = flat(way("Island Road", Kind.ROAD, 10, 50, 90, 50));

        assertNull(network.route(Kind.ROAD, new Trip(10, 60, 90, 50, 1000, (a, b, c, d) -> Leg.BLOCKED, NORMAL, null)));
    }

    @Test
    void neverEndsAMarchOnMountDoom() {
        TravelNetwork network = flat(way("Road", Kind.ROAD, 10, 50, 90, 50));
        double[] doom = {90, 50};

        assertNull(network.route(Kind.ROAD, new Trip(10, 50, 90, 50, 1000, wilds(1000, List.of()), NORMAL, doom)));
        assertNotNull(network.route(Kind.ROAD, new Trip(10, 50, 85, 50, 1000, wilds(1000, List.of()), NORMAL, doom)));
    }

    // ---------------------------------------------------------------- the real maps

    @Test
    void theEastRoadTakesFrodoFromHobbitonToRivendellInAboutATurn() throws Exception {
        List<TerrainRegion> terrain = terrain(Path.of("../terrain/middle-earth.json"));
        Map<String, double[]> places = places("/map-seed-data.json", "middleEarthPlaces");
        Journey journey = between(TravelNetwork.load("middle-earth"), places, "Hobbiton", "Rivendell", 1200, terrain);

        assertEquals("East Road", journey.name());
        assertTrue(journey.movementPoints() > 10 && journey.movementPoints() < 16, "points: " + journey.movementPoints());
        double wilds = wilds(1200, terrain).leg(24, 35, 40.2, 26.4).points();
        assertTrue(journey.movementPoints() < wilds, journey.movementPoints() + " by road, " + wilds + " across country");
    }

    @Test
    void everyRoadMeetsThePlacesItNames() {
        check(TravelNetwork.load("middle-earth"), places("/map-seed-data.json", "middleEarthPlaces"));
        check(TravelNetwork.load("westeros"), places("/westeros-map.json", "places"));
    }

    @Test
    void westerosRoadsStayOnLandAndSouthOfTheWall() {
        ThronesMap map = new ThronesMap();
        for (Way way : TravelNetwork.load("westeros").ways()) {
            if (way.kind() != Kind.ROAD) continue;
            for (int index = 1; index < way.points().size(); index++) {
                double[] a = way.points().get(index - 1);
                double[] b = way.points().get(index);
                assertEquals(0, map.waterFraction(a[0], a[1], b[0], b[1]), way.name() + " is in the sea near " + b[0] + "," + b[1]);
                assertTrue(map.wallSide(b[0], b[1]) >= 0, way.name() + " goes beyond the Wall");
            }
        }
    }

    @Test
    void theKingsroadRunsFromWinterfellToKingsLanding() throws Exception {
        List<TerrainRegion> terrain = terrain(Path.of("src/main/resources/westeros-terrain.json"));
        Map<String, double[]> places = places("/westeros-map.json", "places");
        TravelNetwork.Wilds square = squareWilds(2250, terrain);
        double[] a = places.get("Winterfell");
        double[] b = places.get("King's Landing");
        Journey journey = TravelNetwork.load("westeros").route(Kind.ROAD,
            new Trip(a[0], a[1], b[0], b[1], 2250, square, NORMAL, null));

        assertEquals("Kingsroad", journey.name());
        assertTrue(journey.movementPoints() < square.leg(a[0], a[1], b[0], b[1]).points());
    }

    // ---------------------------------------------------------------- helpers

    private static void check(TravelNetwork network, Map<String, double[]> places) {
        for (Way way : network.ways()) {
            for (String name : way.places()) {
                double[] place = places.get(name);
                double nearest = way.points().stream()
                    .mapToDouble(point -> Math.hypot(point[0] - place[0], (point[1] - place[1]) / 2)).min().orElseThrow();
                assertTrue(nearest < 0.15, way.name() + " misses " + name + " by " + nearest);
            }
        }
    }

    private static Journey between(TravelNetwork network, Map<String, double[]> places, String from, String to,
                                   double width, List<TerrainRegion> terrain) {
        double[] a = places.get(from);
        double[] b = places.get(to);
        return network.route(Kind.ROAD, new Trip(a[0], a[1], b[0], b[1], width, wilds(width, terrain), NORMAL, null));
    }

    private static TravelNetwork flat(Way... ways) {
        return new TravelNetwork(List.of(ways));
    }

    private static Trip trip(double fromX, double fromY, double toX, double toY) {
        return new Trip(fromX, fromY, toX, toY, 1000, wilds(1000, List.of()), NORMAL, null);
    }

    private static TravelNetwork.Wilds wilds(double width, List<TerrainRegion> terrain) {
        return (fromX, fromY, toX, toY) -> {
            MovementPathCalculator.Result result = MovementPathCalculator.calculate(fromX, fromY, toX, toY, width,
                Double.NaN, Double.NaN, terrain);
            return new Leg(result.miles(), result.movementPoints(), result.riverCrossings(), result.segments());
        };
    }

    /** The wilds on the square Westeros map. */
    private static TravelNetwork.Wilds squareWilds(double width, List<TerrainRegion> terrain) {
        return (fromX, fromY, toX, toY) -> {
            MovementPathCalculator.Result result = MovementPathCalculator.calculate(fromX, fromY, toX, toY, width,
                Double.NaN, Double.NaN, terrain, Map.of(), ThronesMap.HEIGHT_RATIO);
            return new Leg(result.miles(), result.movementPoints(), result.riverCrossings(), result.segments());
        };
    }

    private static Way way(String name, Kind kind, double... coordinates) {
        return new Way(name, kind, List.of(), points(coordinates));
    }

    private static List<double[]> points(double... coordinates) {
        List<double[]> points = new ArrayList<>();
        for (int index = 0; index < coordinates.length; index += 2) {
            points.add(new double[] {coordinates[index], coordinates[index + 1]});
        }
        return points;
    }

    private static TerrainRegion region(String type, double brush, double... coordinates) {
        return new TerrainRegion("test", "test", type, type, brush, points(coordinates).stream()
            .map(point -> new TerrainRegion.RegionPoint(point[0], point[1])).toList());
    }

    private static List<TerrainRegion> terrain(Path file) throws Exception {
        List<TerrainRegion> regions = new ArrayList<>();
        for (JsonNode region : new ObjectMapper().readTree(file.toFile()).get("regions")) {
            List<TerrainRegion.RegionPoint> points = new ArrayList<>();
            for (JsonNode point : region.get("points")) {
                points.add(new TerrainRegion.RegionPoint(point.get("x").asDouble(), point.get("y").asDouble()));
            }
            regions.add(new TerrainRegion("map", "map", region.get("name").asText(), region.get("terrainType").asText(),
                region.get("brushSize").asDouble(), points));
        }
        return regions;
    }

    private static Map<String, double[]> places(String resource, String field) {
        try (var input = TravelNetworkTest.class.getResourceAsStream(resource)) {
            Map<String, double[]> places = new HashMap<>();
            for (JsonNode place : new ObjectMapper().readTree(input).get(field)) {
                places.put(place.get("name").asText(), new double[] {place.get("x").asDouble(), place.get("y").asDouble()});
            }
            return places;
        } catch (java.io.IOException error) {
            throw new java.io.UncheckedIOException(error);
        }
    }
}
