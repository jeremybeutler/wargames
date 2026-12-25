package org.wargames;

import java.util.ArrayList;
import java.util.List;

/** The fixed data of The Vesper War: worlds, star lanes, fleets, tactics, doctrines and events. */
final class VesperRules {
    private VesperRules() {}

    /** The Unlit have sworn to put out the beacon at Vesper. The Vigil keep it burning. */
    static final int UNLIT = 0, VIGIL = 1, NEUTRAL = -1;
    static final List<String> SIDES = List.of("The Unlit", "The Vigil");
    static final int ROUNDS = 14, LAMPS = 6, HUSH_MAX = 12, SUPPLY_MAX = 12, HAND = 3;
    /** Every held world has a garrison while no fleet guards it. Vesper's walls add to either, so guarding it always helps. */
    static final int GARRISON = 3, KEEP = 6;
    /** The Veil is a shield nothing can pass. It holds through this round, so both sides learn the war before the siege. */
    static final int VEIL_ROUND = 4;
    /** Gate worlds the Unlit must hold before Vesper can be attacked. */
    static final int GATES_NEEDED = 2;
    /** One new thing at a time: tactics, then doctrines and bounties, then events, then the siege. */
    static final int TACTICS_ROUND = 2, BOUNTY_ROUND = 3, EVENTS_ROUND = 4;

    static final int VESPER = 0, ANVIL = 1, HOLLOWMERE = 2, SORREL = 3, RIMEWATCH = 4;
    static final List<Integer> GATES = List.of(ANVIL, HOLLOWMERE, SORREL, RIMEWATCH);
    /** Anvil Reach, Longlight, Crosskeys and Greenmantle: supply on capture and every round while linked. */
    static final List<Integer> DEPOTS = List.of(ANVIL, 12, 20, 21);

    /** Position is % of the galaxy map, which is twice as wide as it is tall. */
    record World(String name, double x, double y) {}

    static final List<World> WORLDS = List.of(
        new World("Vesper", 50, 50), new World("Anvil Reach", 57, 61), new World("Hollowmere", 40, 62),
        new World("Sorrel", 59, 37), new World("Rimewatch", 43, 28), new World("Skerry", 30, 19),
        new World("Goldacre", 88, 52), new World("Pell's Drift", 74, 79), new World("Carrowmoor", 27, 75),
        new World("Cutstone", 14, 52), new World("Tallow", 50, 88), new World("Deepsong", 9, 32),
        new World("Longlight", 22, 34), new World("Coralline", 43, 10), new World("Old Amber", 60, 15),
        new World("The Stacks", 28, 50), new World("Paperwhite", 7, 71), new World("Thole", 36, 90),
        new World("Wormwood", 63, 92), new World("Fenlow", 68, 64), new World("Crosskeys", 70, 38),
        new World("Greenmantle", 78, 17), new World("Orchard", 91, 32), new World("Palefall", 85, 70));

    private static final int[][] LANES = {{0, 1, 2, 3, 4}, {1, 2, 3, 10, 19}, {2, 4, 8, 10, 15, 17}, {3, 4, 14, 20},
        {4, 5, 13, 14, 15}, {5, 12, 13}, {6, 22, 23, 20}, {7, 18, 19, 23}, {8, 9, 15, 16, 17}, {9, 11, 12, 15, 16},
        {10, 17, 18}, {11, 12}, {12, 15}, {13, 14}, {14, 20, 21}, {15, 16}, {19, 18, 20, 23}, {20, 21, 22}, {21, 22}};
    static final List<List<Integer>> NEAR = new ArrayList<>();
    static {
        for (int i = 0; i < WORLDS.size(); i++) NEAR.add(new ArrayList<>());
        for (int[] lane : LANES) for (int i = 1; i < lane.length; i++) {
            NEAR.get(lane[0]).add(lane[i]);
            NEAR.get(lane[i]).add(lane[0]);
        }
    }

    record FleetDef(String id, String name, String leader, int side, int home, int units, String ability) {}

    static final int MORROW = 0, QUARRY = 1, HARROW = 2, CHOIR = 3, WRIGHTS = 4, KESTRELS = 5, PLOUGHS = 6, SWALLOWS = 7;
    static final List<FleetDef> FLEETS = List.of(
        new FleetDef("morrow", "House Morrow", "Marshal Ysolde Carrow", UNLIT, 8, 6,
            "The Long Plan: once per war, add 4 to an attack. If this fleet breaks, the war is lost."),
        new FleetDef("quarry", "Quarry Guild", "Foreman Tam Osterwick", UNLIT, 9, 5,
            "Breaching charges: +2 against garrisons and Vesper."),
        new FleetDef("harrow", "The Harrow", "Captain Rusk Adair", UNLIT, 10, 5,
            "No way back: +2 when attacking a fleet, and +3 when pressing. Never withdraws."),
        new FleetDef("choir", "Drowned Choir", "Precentor Inagh", UNLIT, 11, 5,
            "Pressure hulls: ignores its first loss of ships each round."),
        new FleetDef("lampwrights", "The Lampwrights", "Warden Emeric Sole", VIGIL, RIMEWATCH, 5,
            "Wallkeepers: +2 when defending any world."),
        new FleetDef("kestrels", "Kestrel Wardens", "Wingleader Strix Halloran", VIGIL, 5, 5,
            "Stooping strike: +2 when attacking a fleet."),
        new FleetDef("ploughshares", "Ploughshare Concord", "Speaker Bethan Orr", VIGIL, 6, 6,
            "Deep granaries: reinforces with one extra ship, even when cut off."),
        new FleetDef("swallowtails", "The Swallowtails", "Pilot-General Ilo Fenwright", VIGIL, 7, 5,
            "Old charts: moves two worlds at a time, even past the enemy."));

    record Card(String name, String text, int cost) {}

    static final int BROADSIDE = 0, BOARDING = 1, TENDERS = 2, FLANK = 3, SCREEN = 4, SABOTAGE = 5;
    static final List<Card> TACTICS = List.of(
        new Card("Broadside", "+3 to the attack.", 1),
        new Card("Boarding action", "+5 to the attack. Lose 1 ship even if you win.", 1),
        new Card("Repair tenders", "Restore 2 ships before the battle.", 1),
        new Card("Flanking run", "+2 for each friendly world beside the target, up to +6.", 2),
        new Card("Rearguard screen", "Lose no ships if repelled.", 0),
        new Card("Sabotage", "Remove fortifications and 3 defence.", 1));

    static final int SHIELDS = 0, SIEGE = 1, HOSPITALS = 2, LOGISTICS = 3, COORDINATED = 4, VETERANS = 5;
    static final List<Card> DOCTRINES = List.of(
        new Card("Layered shields", "All your fleets and worlds gain 1 defence.", 0),
        new Card("Siege trains", "+2 against garrisons and Vesper.", 0),
        new Card("Forward shipyards", "Reinforcing adds one extra ship.", 0),
        new Card("Logistics", "Gain 1 extra supply each round.", 0),
        new Card("Coordinated fire", "Double the bonus from nearby fleets.", 0),
        new Card("Veterans", "All your attacks gain 1.", 0));

    static final int CLEAR = 0, SURGE = 1, LONG_NIGHT = 2, CONVOY = 3, LINES = 4, NO_QUARTER = 5, FOUNDRIES = 6;
    static final List<Card> EVENTS = List.of(
        new Card("Clear skies", "All lanes are open.", 0),
        new Card("Lane surge", "Every fleet can move two worlds away, even past the enemy.", 0),
        new Card("Long night", "Every defender loses 2 strength.", 0),
        new Card("Convoy day", "Both sides receive 2 extra supply.", 0),
        new Card("Entrenched lines", "Every held world gains 1 defence.", 0),
        new Card("No quarter", "Beat a fleet by 4 or more and it loses an extra ship.", 0),
        new Card("Quiet foundries", "Reinforcing costs no supply.", 0));

    static int fleet(String id) {
        for (int i = 0; i < FLEETS.size(); i++) if (FLEETS.get(i).id().equals(id)) return i;
        return -1;
    }

    static String world(int w) { return WORLDS.get(w).name(); }
}
