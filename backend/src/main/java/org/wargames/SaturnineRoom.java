package org.wargames;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;

/**
 * A Saturnine table: who is at it and what is being fought. The rules run on the players' devices, so the
 * force lists, the campaign and the battle's starting position are stored here as the host sent them.
 */
public class SaturnineRoom {
    static final int WATCHING = -1;

    public static class Person {
        public String id;
        public String name;
        public String tokenHash;
        /** 0 or 1, or WATCHING. */
        public int side = WATCHING;
        /** Stepped away: teammates, or else the AI, command their squads. */
        public boolean away;
    }

    public String code;
    /** The seat id of whoever sets up battles. */
    public String host;
    /** campaign or battle. */
    public String kind;
    /** lobby, command (between campaign battles), battle or after. */
    public String stage = "lobby";
    public String chatMode;
    public String createdAt;
    /** New people may join. */
    public boolean open = true;
    /** Goes up whenever plan, campaign, setup or stage change, so a poll can leave them out. */
    public int revision = 1;
    public JsonNode plan;
    /** What each side is bringing to a single battle, chosen by its own commanders. */
    public JsonNode[] forces = new JsonNode[2];
    public JsonNode campaign;
    public JsonNode setup;
    /** Which battle this is, from 1. */
    public int battle;
    /** Orders given in this battle so far. */
    public int orders;
    public List<Person> people = new ArrayList<>();
    /** Seats the battle is waiting for, as the players' devices last reported it. Only used for alerts. */
    public List<String> waiting = new ArrayList<>();
    public GameAccess access = new GameAccess();

    Person person(String id) {
        return people.stream().filter(p -> p.id.equals(id)).findFirst().orElse(null);
    }

    long commanders(int side) {
        return people.stream().filter(p -> p.side == side).count();
    }
}
