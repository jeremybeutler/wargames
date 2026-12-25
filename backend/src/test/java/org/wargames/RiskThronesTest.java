package org.wargames;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.wargames.ThronesGame.RuleException;
import org.wargames.ThronesState.Castle;
import org.wargames.ThronesState.Coalition;
import org.wargames.ThronesState.House;
import org.wargames.ThronesState.Room;

/** Risk-style battles in The Iron Throne: pressing an attack, the houses' powers and the Dead. */
class RiskThronesTest {
    private static ThronesMap map;
    private ThronesGame game;

    @BeforeAll
    static void loadMap() {
        map = new ThronesMap();
    }

    private Room room() {
        game = new ThronesGame(map, new Random(7));
        game.inlineAi = false;
        Room room = game.create("RISK02", "Host", "hash", 2500, 0, true, "now");
        room.rulesVersion = WesterosRoutes.CLASSIC;
        room.riskBattles = true;
        for (String id : List.of("stark", "lannister", "targaryen")) game.join(room, id, "Player " + id, null, "hash-" + id);
        game.start(room);
        turnOf(room, "stark");
        for (House house : room.houses) house.units = 3;
        return room;
    }

    private static House house(Room room, String id) {
        return ThronesGame.house(room, id);
    }

    private static Castle castle(Room room, String name) {
        return ThronesGame.castleNamed(room, name);
    }

    private void turnOf(Room room, String id) {
        room.turnIndex = game.turnOrder(room).indexOf(house(room, id));
        game.beginTurn(room);
    }

    private static void at(House house, String name) {
        ThronesMap.Place place = map.place(name);
        house.x = place.x();
        house.y = place.y();
    }

    private void dice(int... faces) {
        game.d6 = RiskBattleTest.dice(faces);
    }

    @Test
    void aCastleFallsToOnePressedAttackAtNoCost() {
        Room room = room();
        House stark = house(room, "stark");
        Castle twins = castle(room, "The Twins");
        twins.units = 2;
        int gold = stark.gold;
        at(stark, "The Twins");
        dice(6, 6, 1, 5, 5);
        game.attack(room, stark, twins.id);
        assertEquals(0, twins.units);
        assertTrue(game.pressable(room, stark));
        assertEquals("capture", game.pressView(room, stark).goal());
        assertNull(game.pressView(room, house(room, "lannister")));

        dice(6, 1, 1, 5);
        game.press(room, stark);
        assertEquals("stark", twins.owner);
        assertEquals(gold, stark.gold);
        assertEquals(2, room.lastBattle.clashes.size());
        assertEquals(Boolean.TRUE, room.lastBattle.captured);
        assertThrows(RuleException.class, () -> game.press(room, stark));
        assertThrows(RuleException.class, () -> game.attack(room, stark, castle(room, "The Eyrie").id));
    }

    @Test
    void aBrokenClashEndsTheAttackAndTheMoonDoorTakesOneMore() {
        Room room = room();
        House stark = house(room, "stark");
        stark.units = 5;
        at(stark, "The Eyrie");
        castle(room, "The Eyrie").units = 2;
        dice(1, 1, 1, 6, 6);
        game.attack(room, stark, castle(room, "The Eyrie").id);
        assertEquals(2, stark.units);
        assertNull(room.attack);
        assertEquals(1, room.lastBattle.clashes.size());
    }

    @Test
    void dragonsRollExtraDiceAndBurnOneMoreInASiege() {
        Room room = room();
        House daenerys = house(room, "targaryen");
        turnOf(room, "targaryen");
        daenerys.dragons = new ArrayList<>(List.of("Drogon", "Rhaegal", "Viserion"));
        Castle twins = castle(room, "The Twins");
        twins.units = 4;
        at(daenerys, "The Twins");
        dice(6, 6, 5, 1, 1, 1, 5, 5);
        game.attack(room, daenerys, twins.id);
        assertEquals(6, room.lastBattle.clashes.get(0).attackerDice().size());
        assertEquals(1, twins.units, "two pairs and dragonfire");
    }

    @Test
    void anArmyWithNoUnitsLeftFallsAndItsHeirRises() {
        Room room = room();
        House stark = house(room, "stark");
        House tywin = house(room, "lannister");
        String leader = tywin.leader;
        tywin.units = 0;
        at(stark, "The Twins");
        at(tywin, "The Twins");
        dice(6, 6, 6, 1);
        game.attack(room, stark, "lannister");
        assertFalse(leader.equals(tywin.leader));
        assertTrue(room.lastBattle.defenderFell);
        assertTrue(room.lastBattle.note.contains(tywin.leader), room.lastBattle.note);
        assertNull(room.attack);
    }

    @Test
    void alliesDefendingTogetherAddTheirUnitsAndADie() {
        Room room = room();
        Coalition pact = new Coalition("c1", 1);
        pact.members.addAll(List.of("lannister", "targaryen"));
        room.coalitions.add(pact);
        for (String id : List.of("stark", "lannister", "targaryen")) at(house(room, id), "The Twins");
        house(room, "lannister").units = 0;
        ThronesGame.Sides sides = game.sides(room, house(room, "stark"), house(room, "lannister"), null, Battle.Tactic.ASSAULT);
        assertEquals(1, sides.defense().extra());
        assertEquals(3, sides.defense().backing());
        dice(6, 6, 6, 1, 1, 1);
        game.attack(room, house(room, "stark"), "lannister");
        assertEquals(3, house(room, "targaryen").units, "allies lend dice, not lives");
    }

    @Test
    void theDeadRiseOncePerAttackTheyComeOutAheadIn() {
        Room room = room();
        room.round = room.winterRound;
        House king = house(room, ThronesRules.DEAD);
        turnOf(room, ThronesRules.DEAD);
        king.units = 4;
        House stark = house(room, "stark");
        stark.units = 4;
        at(king, "The Twins");
        at(stark, "The Twins");
        dice(6, 6, 1, 1, 1);
        game.attack(room, king, "stark");
        assertEquals(4, king.units, "not after each clash");
        dice(6, 6, 1, 1, 1);
        game.press(room, king);
        game.stopAttack(room, king);
        assertEquals(5, king.units);
        assertEquals(0, stark.units);

        // An even attack raises nobody.
        stark.units = 4;
        turnOf(room, ThronesRules.DEAD);
        dice(6, 1, 1, 5, 5);
        game.attack(room, king, "stark");
        game.stopAttack(room, king);
        assertEquals(4, king.units);
    }

    @Test
    void doingAnythingElseOrMakingPeaceEndsTheAttack() {
        Room room = room();
        House stark = house(room, "stark");
        House tywin = house(room, "lannister");
        at(stark, "The Twins");
        at(tywin, "The Twins");
        dice(6, 6, 6, 1, 1);
        game.attack(room, stark, "lannister");
        room.truces.add(new ThronesState.Truce("stark", "lannister", room.round + 2));
        assertFalse(game.pressable(room, stark));
        assertThrows(RuleException.class, () -> game.press(room, stark));
        game.endTurn(room, stark);
        assertNull(room.attack);
        assertFalse(room.lastBattle.open);
    }

    @Test
    void screamersBringASecondFreshAttack() {
        Room room = room();
        House daenerys = house(room, "targaryen");
        turnOf(room, "targaryen");
        game.usePower(room, daenerys, null);
        Castle twins = castle(room, "The Twins");
        twins.units = 6;
        at(daenerys, "The Twins");
        dice(6, 6, 6, 1, 1);
        game.attack(room, daenerys, twins.id);
        assertEquals(1, room.lastBattle.clashes.get(0).attackerBonus());
        int first = room.lastBattle.id;
        game.stopAttack(room, daenerys);
        dice(6, 6, 6, 1, 1);
        game.attack(room, daenerys, twins.id);
        assertEquals(first + 1, room.lastBattle.id);
        assertEquals(2, twins.units);
    }

    @Test
    void anOpenAttackSurvivesBeingSaved() throws Exception {
        Room room = room();
        House stark = house(room, "stark");
        Castle twins = castle(room, "The Twins");
        twins.units = 2;
        at(stark, "The Twins");
        assertEquals(36, game.attackOptions(room, stark).get(0).tactics().get("assault").win());
        dice(6, 6, 1, 5, 5);
        game.attack(room, stark, twins.id);
        ObjectMapper mapper = new ObjectMapper();
        Room loaded = mapper.readValue(mapper.writeValueAsString(room), Room.class);
        assertNotNull(game.pressView(loaded, house(loaded, "stark")));
        dice(6, 1, 1, 5);
        game.press(loaded, house(loaded, "stark"));
        assertEquals("stark", castle(loaded, "The Twins").owner);
    }

    @Test
    void wholeGamesOfBotsPlayOnWithoutStalling() {
        for (long seed = 1; seed <= 2; seed++) {
            game = new ThronesGame(map, new Random(seed));
            game.inlineAi = false;
            Room room = game.create("BOTS02", "Host", "hash", 2500, 0, true, "now");
            room.rulesVersion = seed == 1 ? WesterosRoutes.VERSION : WesterosRoutes.CLASSIC;
            room.riskBattles = true;
            String[] levels = {"hard", "easy", "hard", "easy", "hard"};
            String[] houses = {"stark", "lannister", "targaryen", "baratheon", "greyjoy"};
            for (int index = 0; index < levels.length; index++) {
                House house = house(room, houses[index]);
                house.claimed = true;
                house.bot = levels[index];
                house.playerName = "Bot";
            }
            game.start(room);
            Random random = new Random(seed);
            int pressed = 0;
            for (int turns = 0; turns < 300 && "campaign".equals(room.status); turns++) {
                House active = game.current(room);
                int round = room.round;
                int index = room.turnIndex;
                ThronesBot.playTurn(game, map, room, active, random);
                assertNull(room.attack, "no attack is left hanging after a turn");
                assertTrue(room.houses.stream().allMatch(house -> house.units >= 0));
                assertTrue(room.castles.stream().allMatch(castle -> castle.units >= 0));
                assertTrue(!"campaign".equals(room.status) || room.round != round || room.turnIndex != index
                    || game.current(room) != active, "A bot's turn did not end");
                if (room.lastBattle != null) pressed = Math.max(pressed, room.lastBattle.clashes.size());
            }
            assertTrue(pressed > 1, "bots press attacks");
            assertTrue(room.events.stream().anyMatch(event -> event.contains("captured")));
        }
    }
}
