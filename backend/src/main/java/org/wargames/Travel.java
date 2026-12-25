package org.wargames;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

/** Road and river marches as both games save and show them, and the troubles that interrupt them. */
final class Travel {
    private Travel() {}

    static final String WILDS = "wilds";

    record MarchView(String way, String name, int round, List<double[]> path) {}
    record TroubleView(String title, String text, String cost, String way, String name, double milesLeft) {}

    /** The last road or river march a party made. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class March {
        /** "road" or "river". */
        public String way;
        public String name;
        public int round;
        public List<double[]> path = new ArrayList<>();
        /** Index in the path where the party reached the road or river. */
        public int joined;
        public boolean startedHidden;
        /** Made under the Ring: opponents never see it. */
        public boolean secret;

        static March of(TravelNetwork.Journey journey, int round, boolean startedHidden) {
            March march = new March();
            march.way = journey.kind().key();
            march.name = journey.name();
            march.round = round;
            march.path = journey.path();
            march.joined = journey.joined();
            march.startedHidden = startedHidden;
            return march;
        }

        /** As a viewer may see it: opponents never learn where a hidden party set out from. */
        static MarchView view(March march, boolean opponent) {
            if (march == null || (opponent && march.secret)) return null;
            List<double[]> path = opponent && march.startedHidden
                ? march.path.subList(Math.min(march.joined, march.path.size() - 1), march.path.size()) : march.path;
            return new MarchView(march.way, march.name, march.round, List.copyOf(path));
        }
    }

    /** A march stopped by trouble, waiting for the player: pay the cost and go on, or stop here. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Trouble {
        public String title;
        public String text;
        public String cost;
        public String way;
        public String name;
        /** What is left of the march: its path from here, length and price. */
        public List<double[]> path = new ArrayList<>();
        public double miles;
        public double points;

        double[] end() {
            return path.get(path.size() - 1);
        }

        March rest(int round) {
            March march = new March();
            march.way = way;
            march.name = name;
            march.round = round;
            march.path = path;
            return march;
        }

        static TroubleView view(Trouble trouble, boolean riskBattles) {
            return trouble == null ? null : new TroubleView(trouble.title, trouble.text,
                RoadTroubles.costText(trouble.cost, riskBattles), trouble.way, trouble.name, trouble.miles);
        }
    }

    /** The part of a march made before trouble struck, and the trouble. */
    record Interrupted(TravelNetwork.Journey made, Trouble trouble) {}

    /**
     * Stops a march somewhere in the middle of its road or river.
     *
     * @param units    units in the army: a last unit is never lost, so the cost is lost time instead
     * @param burdened whether the traveller carries the Ring
     */
    static Interrupted interrupt(TravelNetwork network, TravelNetwork.Journey journey, String leader,
                                 int units, boolean burdened, RandomGenerator random) {
        TravelNetwork.Journey made = network.stopAt(journey, journey.wayMiles() * (0.35 + 0.35 * random.nextDouble()));
        RoadTroubles.Trouble kind = RoadTroubles.of(journey.kind(), leader);
        Trouble trouble = new Trouble();
        trouble.title = kind.title();
        trouble.text = kind.text();
        trouble.cost = (RoadTroubles.UNIT.equals(kind.cost()) && units <= 1)
            || (RoadTroubles.BURDEN.equals(kind.cost()) && !burdened) ? RoadTroubles.SLOW : kind.cost();
        trouble.way = journey.kind().key();
        trouble.name = journey.name();
        trouble.miles = journey.miles() - made.miles();
        trouble.points = journey.movementPoints() - made.movementPoints();
        double[] stop = made.end();
        trouble.path.add(stop);
        // The made path ends partway along a stretch of the full one; the rest starts at that stretch's far end.
        for (double[] point : journey.path().subList(made.path().size() - 1, journey.path().size())) {
            if (Math.hypot(point[0] - stop[0], point[1] - stop[1]) > 1e-6) trouble.path.add(point);
        }
        return new Interrupted(made, trouble);
    }
}
