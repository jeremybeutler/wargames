package org.wargames;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.wargames.RiskBattleTest.dice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.ThronesGame.RuleException;
import org.wargames.ThronesState.Castle;
import org.wargames.ThronesState.Coalition;
import org.wargames.ThronesState.House;

/** Bigger armies that regroup, garrisons that grow back and captors who leave units behind (see Reinforcements). */
class ReplenishTest {
    private static final Battle.Tactic ASSAULT = Battle.Tactic.ASSAULT;

    @Nested
    class WarOfTheRing {
        private GameSessionController.Room room() {
            GameSessionController.Room room = new GameSessionController.Room();
            room.code = "FRESH1";
            room.status = "campaign";
            room.riskBattles = true;
            room.rulesVersion = 1;
            room.round = 1;
            room.ringHolder = "frodo";
            room.mapWidthMiles = 1000;
            room.mountDoomX = 81.5;
            room.mountDoomY = 67.5;
            room.parties.add(new GameSessionController.Party("frodo", "Frodo", "Free Peoples", "Hobbits", 2, "Hobbiton", true, 14));
            room.parties.add(new GameSessionController.Party("theoden", "Théoden", "Free Peoples", "Riders of Rohan", 3, "Edoras", false, 12));
            room.parties.add(new GameSessionController.Party("saruman", "Saruman", "Sauron's Forces", "Uruk-hai", 3, "Isengard", false, 12));
            room.turnOrderIds = new ArrayList<>(List.of("theoden", "saruman", "frodo"));
            room.objectives.add(stronghold("edoras", "Free Peoples", 2, 40, 40));
            room.objectives.add(stronghold("isengard", "Sauron's Forces", 2, 30, 30));
            GameSessionController.useReplenishing(room);
            at(party(room, "frodo"), 10, 20);
            at(party(room, "theoden"), 40, 40);
            at(party(room, "saruman"), 30, 30);
            return room;
        }

        private GameSessionController.Objective stronghold(String id, String owner, int units, double x, double y) {
            GameSessionController.Objective city = new GameSessionController.Objective(id, id, id, owner, units);
            city.x = x;
            city.y = y;
            return city;
        }

        private void at(GameSessionController.Party party, double x, double y) {
            party.x = x;
            party.y = y;
            party.hidden = false;
        }

        private GameSessionController.Party party(GameSessionController.Room room, String id) {
            return room.parties.stream().filter(party -> party.id.equals(id)).findFirst().orElseThrow();
        }

        private GameSessionController.Party current(GameSessionController.Room room) {
            return GameSessionController.turnOrder(room).get(room.turnIndex);
        }

        /** Théoden storms Isengard, whose walls stand bare, and takes it with the first clash. */
        private GameSessionController.Party capture(GameSessionController.Room room) {
            GameSessionController.Party theoden = party(room, "theoden");
            at(theoden, 30, 30);
            at(party(room, "saruman"), 60, 60);
            room.objectives.get(1).units = 0;
            theoden.moved = true;
            theoden.attacked = true;
            GameSessionController.startAttack(room, theoden, null, room.objectives.get(1), ASSAULT, dice(6, 6, 6, 1));
            GameSessionController.finishAction(room, theoden);
            return theoden;
        }

        @Test
        void growthRequiresRegroupingAndStopsAtFourExtra() {
            var room = room();
            var army = current(room);
            room.round = 9;
            assertEquals(0, GameSessionController.regrouping(room, army));
            room.armyGrowth = true;
            for (int round = 1; round <= 12; round++) {
                room.round = round;
                assertEquals(6 + Math.min(4, (round - 1) / 2), GameSessionController.capacity(room, army));
                assertEquals(4, GameSessionController.capacity(room, party(room, "frodo")));
            }
            assertEquals(6, army.units);
            assertEquals(2, GameSessionController.view(room, "theoden").regroup());
            GameSessionController.advanceTurn(room);
            assertEquals(8, army.units);
            assertEquals(6, army.initialUnits);
        }

        @Test
        void reinforcementEndsTheTurnWithoutRegroupingOrWithdrawing() {
            var room = room();
            var army = current(room);
            assertThrows(ResponseStatusException.class, () -> GameSessionController.reinforce(room, army, 1));
            room.armyGrowth = true;
            army.moved = true;
            GameSessionController.advanceIfNoActions(room);
            assertEquals(army, current(room));
            assertNotNull(GameSessionController.view(room, army.id).reinforce());
            assertNull(GameSessionController.view(room, "saruman").reinforce());
            for (int invalid : List.of(-1, 0, 7))
                assertThrows(ResponseStatusException.class, () -> GameSessionController.reinforce(room, army, invalid));
            var enemy = party(room, "saruman");
            at(enemy, 40, 40);
            assertThrows(ResponseStatusException.class, () -> GameSessionController.reinforce(room, army, 1));
            enemy.hidden = true;
            army.hidden = true;
            GameSessionController.reinforce(room, army, 2);
            assertEquals(4, army.units);
            assertEquals(6, room.objectives.get(0).units);
            assertFalse(army.hidden);
            assertEquals(enemy, current(room));
            assertThrows(ResponseStatusException.class, () -> GameSessionController.reinforce(room, army, 1));
        }

        @Test
        void everyArmyAndGarrisonStartsTwiceTheSize() {
            GameSessionController.Room room = room();
            assertEquals(List.of(4, 6, 6), room.parties.stream().map(party -> party.units).toList());
            assertEquals(List.of(4, 6, 6), room.parties.stream().map(party -> party.initialUnits).toList());
            assertEquals(List.of(4, 4), room.objectives.stream().map(city -> city.units).toList());
        }

        @Test
        void endingATurnAtAFriendlyStrongholdWinsBackTwoUnits() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = party(room, "theoden");
            theoden.units = 1;
            assertEquals(2, GameSessionController.view(room, "theoden").regroup());
            assertEquals(0, GameSessionController.view(room, "saruman").regroup(), "only the active player is told");
            GameSessionController.advanceTurn(room);
            assertEquals(3, theoden.units);
            assertTrue(room.events.stream().anyMatch(event -> event.equals("Théoden regrouped at edoras and won back 2 units.")));

            theoden.units = 5;
            assertEquals(1, GameSessionController.regrouping(room, theoden), "never above the starting size");
            theoden.units = 8;
            assertEquals(0, GameSessionController.regrouping(room, theoden), "and never takes any away");
        }

        @Test
        void anAttackAnEnemyInSightOrOpenGroundPreventsIt() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = party(room, "theoden");
            GameSessionController.Party saruman = party(room, "saruman");
            theoden.units = 1;
            theoden.attacked = true;
            assertEquals(0, GameSessionController.regrouping(room, theoden));
            theoden.attacked = false;
            at(saruman, 40, 40);
            assertEquals(0, GameSessionController.regrouping(room, theoden));
            // Refusing for a hidden enemy would give it away.
            saruman.hidden = true;
            assertEquals(2, GameSessionController.regrouping(room, theoden));
            at(theoden, 41, 41);
            assertEquals(0, GameSessionController.regrouping(room, theoden));
            at(theoden, 30, 30);
            assertEquals(0, GameSessionController.regrouping(room, theoden), "not at an enemy stronghold");
        }

        @Test
        void aHiddenPartyRegroupsInSilence() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = party(room, "theoden");
            theoden.units = 2;
            theoden.hidden = true;
            int told = room.events.size();
            GameSessionController.advanceTurn(room);
            assertEquals(4, theoden.units);
            assertTrue(room.events.subList(told, room.events.size()).stream().noneMatch(event -> event.contains("Théoden")));
        }

        @Test
        void aFallenAttackersTurnDoesNotRegroupSomeoneElse() {
            GameSessionController.Room room = room();
            GameSessionController.Party saruman = party(room, "saruman");
            room.turnOrderIds = new ArrayList<>(List.of("frodo", "theoden", "saruman"));
            room.turnIndex = 2;
            party(room, "theoden").units = 1;
            saruman.units = 0;
            at(saruman, 10, 20);
            saruman.attacked = true;
            GameSessionController.startAttack(room, saruman, party(room, "frodo"), null, ASSAULT, dice(1, 6, 6));
            GameSessionController.finishAction(room, saruman);
            assertFalse(saruman.alive);
            assertEquals(2, room.round);
            assertEquals(1, party(room, "theoden").units, "Théoden's turn was over long ago");
        }

        @Test
        void aCaptorChoosesHowManyUnitsStay() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = capture(room);
            GameSessionController.Objective isengard = room.objectives.get(1);
            assertEquals("Free Peoples", isengard.owner);
            assertEquals(theoden, current(room), "the turn waits for the choice");
            assertEquals(new Reinforcements.HoldView("isengard", "isengard", 6), GameSessionController.view(room, "theoden").hold());
            assertNull(GameSessionController.view(room, "frodo").hold());
            assertThrows(ResponseStatusException.class, () -> GameSessionController.applyHold(room, theoden, 7));
            assertThrows(ResponseStatusException.class, () -> GameSessionController.applyHold(room, theoden, -1));
            assertThrows(ResponseStatusException.class, () -> GameSessionController.applyHold(room, party(room, "frodo"), 1));

            GameSessionController.applyHold(room, theoden, 2);
            assertEquals(4, theoden.units);
            assertEquals(2, isengard.units);
            assertNull(room.hold);
            assertEquals("saruman", current(room).id, "with nothing left to do, the turn moves on");
            assertThrows(ResponseStatusException.class, () -> GameSessionController.applyHold(room, theoden, 1));
        }

        @Test
        void leavingNobodyOrEndingTheTurnSettlesItToo() {
            GameSessionController.Room none = room();
            GameSessionController.applyHold(none, capture(none), 0);
            assertEquals(0, none.objectives.get(1).units);
            assertEquals("saruman", current(none).id);

            GameSessionController.Room ended = room();
            GameSessionController.Party theoden = capture(ended);
            theoden.units = 3;
            GameSessionController.advanceTurn(ended);
            assertNull(ended.hold);
            assertEquals(3, theoden.units, "an attacker doesn't regroup in the castle it took");
        }

        @Test
        void aWaitingCaptorSurvivesBeingSaved() throws Exception {
            GameSessionController.Room room = room();
            capture(room);
            ObjectMapper mapper = new ObjectMapper();
            GameSessionController.Room loaded = mapper.readValue(mapper.writeValueAsString(room), GameSessionController.Room.class);
            assertTrue(loaded.replenish);
            GameSessionController.applyHold(loaded, party(loaded, "theoden"), 1);
            assertEquals(1, loaded.objectives.get(1).units);
        }

        @Test
        void garrisonsWinBackAUnitEverySecondRound() {
            GameSessionController.Room room = room();
            room.objectives.get(0).units = 1;
            room.objectives.get(1).owner = "Free Peoples";
            room.objectives.get(1).units = 0;
            List<Integer> edoras = new ArrayList<>();
            while (room.round < 9) {
                int round = room.round;
                while (room.round == round) GameSessionController.advanceTurn(room);
                edoras.add(room.objectives.get(0).units);
            }
            assertEquals(List.of(1, 2, 2, 3, 3, 4, 4, 4), edoras);
            assertEquals(4, room.objectives.get(1).units, "a captured stronghold grows back for its new holder");
        }

        @Test
        void olderGamesKeepTheirNumbers() {
            GameSessionController.Room room = room();
            room.replenish = false;
            GameSessionController.Party theoden = party(room, "theoden");
            theoden.units = 1;
            room.objectives.get(0).units = 1;
            for (int turn = 0; turn < 12; turn++) GameSessionController.advanceTurn(room);
            assertEquals(1, theoden.units);
            assertEquals(1, room.objectives.get(0).units);
            room.turnIndex = room.turnOrderIds.indexOf("theoden");
            capture(room);
            assertNull(room.hold);
        }

        @Test
        void aWornBotFallsBackAndStaysUntilItIsWhole() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = party(room, "theoden");
            theoden.bot = "hard";
            theoden.units = 2;
            at(theoden, 42, 42);
            for (int turn = 0; turn < 2; turn++) {
                room.turnIndex = room.turnOrderIds.indexOf("theoden");
                theoden.moved = false;
                WarBot.playTurn(room, theoden, new Table(), new Random(1));
                assertEquals(40, theoden.x);
                assertEquals(4 + 2 * turn, theoden.units);
            }
        }

        @Test
        void aBotLeavesAThirdOfItsArmyBehind() {
            GameSessionController.Room room = room();
            GameSessionController.Party theoden = party(room, "theoden");
            theoden.bot = "hard";
            at(theoden, 30, 30);
            at(party(room, "saruman"), 60, 60);
            room.objectives.get(1).units = 0;
            for (int seed = 0; seed < 50 && room.objectives.get(1).units == 0; seed++) {
                room.turnIndex = room.turnOrderIds.indexOf("theoden");
                theoden.attacked = false;
                theoden.units = 6;
                WarBot.playTurn(room, theoden, new Table(), new Random(seed));
            }
            assertEquals("Free Peoples", room.objectives.get(1).owner);
            assertTrue(room.objectives.get(1).units > 0);
            assertNull(room.hold);
        }

        /** Marches without terrain, for bots; everything else is the real rules. */
        private static class Table implements WarBot.Actions {
            @Override
            public double cost(GameSessionController.Room room, GameSessionController.Party party, double x, double y) {
                return WarBot.mapDistance(party.x, party.y, x, y);
            }

            @Override
            public void move(GameSessionController.Room room, GameSessionController.Party party, double x, double y) {
                party.x = x;
                party.y = y;
                party.moved = true;
            }

            @Override
            public void attack(GameSessionController.Room room, GameSessionController.Party party, String targetId) {
                party.attacked = true;
                GameSessionController.startAttack(room, party,
                    room.parties.stream().filter(other -> other.id.equals(targetId)).findFirst().orElse(null),
                    room.objectives.stream().filter(city -> city.id.equals(targetId)).findFirst().orElse(null),
                    ASSAULT, GameSessionController::rollDie);
                GameSessionController.finishAction(room, party);
            }

            @Override
            public void destroyRing(GameSessionController.Room room, GameSessionController.Party ringBearer) {
                GameSessionController.resolveRingDestruction(room, ringBearer, GameSessionController::rollDie);
            }

            @Override
            public void endTurn(GameSessionController.Room room) {
                GameSessionController.advanceTurn(room);
            }
        }
    }

    @Nested
    class IronThrone {
        private static ThronesMap map;
        private ThronesGame game;

        @BeforeAll
        static void loadMap() {
            map = new ThronesMap();
        }

        private ThronesState.Room room(String... houses) {
            game = new ThronesGame(map, new Random(7));
            game.inlineAi = false;
            ThronesState.Room room = game.create("FRESH2", "Host", "hash", 2500, 0, true, "now");
            room.rulesVersion = WesterosRoutes.CLASSIC;
            room.riskBattles = true;
            game.useReplenishing(room);
            for (String id : houses) game.join(room, id, "Player " + id, null, "hash-" + id);
            game.start(room);
            turnOf(room, houses[0]);
            return room;
        }

        private ThronesState.Room room() {
            return room("stark", "lannister", "targaryen");
        }

        private House house(ThronesState.Room room, String id) {
            return ThronesGame.house(room, id);
        }

        private Castle castle(ThronesState.Room room, String name) {
            return ThronesGame.castleNamed(room, name);
        }

        private void turnOf(ThronesState.Room room, String id) {
            room.turnIndex = game.turnOrder(room).indexOf(house(room, id));
            game.beginTurn(room);
        }

        private void at(House house, String name) {
            ThronesMap.Place place = map.place(name);
            house.x = place.x();
            house.y = place.y();
            house.hidden = false;
        }

        @Test
        void armiesAndGarrisonsStartBigger() {
            ThronesState.Room room = room();
            assertEquals(6, house(room, "stark").units);
            assertEquals(6, house(room, "lannister").units);
            assertEquals(4, house(room, "targaryen").units);
            assertEquals(6, house(room, "dead").units);
            assertEquals(4, house(room, "deadfrost").units);
            assertEquals(4, castle(room, "Casterly Rock").units);
            assertEquals(3, castle(room, "Highgarden").units, "a great seat nobody holds");
            assertEquals(2, castle(room, "Moat Cailin").units);
            assertEquals(4, castle(room, "Castle Black").units);
        }

        @Test
        void winterfellHasTwoMoreDefendersButTheStarksNoBiggerArmy() {
            ThronesState.Room room = room();
            assertEquals(castle(room, "Casterly Rock").units + 2, castle(room, "Winterfell").units);
            assertEquals(house(room, "lannister").units, house(room, "stark").units);
            // Other seats muster past their start; Winterfell is full from the first day.
            for (int turn = 0; turn < 12; turn++) {
                turnOf(room, "stark");
                turnOf(room, "lannister");
            }
            assertEquals(6, castle(room, "Winterfell").units);
            assertEquals(5, castle(room, "Casterly Rock").units);
            // With no Starks in the game it is still the strongest of the empty seats.
            ThronesState.Room empty = room("lannister", "targaryen");
            assertEquals(castle(empty, "Highgarden").units + 2, castle(empty, "Winterfell").units);
        }

        @Test
        void anArmyRegroupsAtItsOwnOrAnAllysCastle() {
            ThronesState.Room room = room();
            House stark = house(room, "stark");
            House lannister = house(room, "lannister");
            stark.units = 1;
            stark.hidden = false;
            assertEquals(2, game.regrouping(room, stark));
            game.endTurn(room, stark);
            assertEquals(3, stark.units);
            assertTrue(room.events.stream().anyMatch(event -> event.equals("Ned Stark regrouped at Winterfell and won back 2 units.")));

            at(stark, "Casterly Rock");
            assertEquals(0, game.regrouping(room, stark));
            room.coalitions.add(new Coalition("pact", 1));
            room.coalitions.get(0).members.addAll(List.of("stark", "lannister"));
            assertEquals(2, game.regrouping(room, stark));

            // Gold can raise an army past its starting size, and regrouping never takes that away.
            lannister.units = 9;
            assertEquals(0, game.regrouping(room, lannister));
        }

        @Test
        void anAttackOrAnEnemyInSightPreventsItAndTheDeadNeverRegroup() {
            ThronesState.Room room = room();
            House stark = house(room, "stark");
            House lannister = house(room, "lannister");
            stark.units = 1;
            stark.attacked = true;
            assertEquals(0, game.regrouping(room, stark));
            stark.attacked = false;
            at(lannister, "Winterfell");
            assertEquals(0, game.regrouping(room, stark));
            lannister.hidden = true;
            assertEquals(2, game.regrouping(room, stark));
            House dead = house(room, "dead");
            dead.units = 1;
            assertEquals(0, game.regrouping(room, dead));
        }

        @Test
        void aCaptorChoosesHowManyUnitsStay() {
            ThronesState.Room room = room();
            House stark = house(room, "stark");
            Castle twins = castle(room, "The Twins");
            twins.units = 0;
            at(stark, "The Twins");
            game.d6 = dice(6, 6, 6, 1);
            game.attack(room, stark, twins.id);
            assertEquals("stark", twins.owner);
            assertEquals(6, game.holdView(room, stark).units());
            assertNull(game.holdView(room, house(room, "lannister")));
            assertThrows(RuleException.class, () -> game.hold(room, stark, 7));
            assertThrows(RuleException.class, () -> game.hold(room, stark, -1));
            assertThrows(RuleException.class, () -> game.hold(room, house(room, "lannister"), 1));
            game.hold(room, stark, 2);
            assertEquals(4, stark.units);
            assertEquals(2, twins.units);
            assertThrows(RuleException.class, () -> game.hold(room, stark, 1));
        }

        @Test
        void theChoiceLapsesWithTheTurnAndTheDeadLeaveNobody() {
            ThronesState.Room room = room();
            House stark = house(room, "stark");
            Castle twins = castle(room, "The Twins");
            twins.units = 0;
            at(stark, "The Twins");
            game.d6 = dice(6, 6, 6, 1);
            game.attack(room, stark, twins.id);
            assertNotNull(room.hold);
            game.endTurn(room, stark);
            assertNull(room.hold);
            assertEquals(6, stark.units);

            room.winterRound = 1;
            House dead = house(room, "deadfrost");
            Castle wall = castle(room, "Castle Black");
            wall.units = 0;
            at(dead, "Castle Black");
            turnOf(room, "deadfrost");
            game.d6 = dice(6, 6, 6, 1);
            game.attack(room, dead, wall.id);
            assertEquals("deadfrost", wall.owner);
            assertNull(room.hold);
        }

        @Test
        void theIronbornReaveCastlesOfTwoAndMayHoldThem() {
            ThronesState.Room room = room("greyjoy", "lannister");
            House greyjoy = house(room, "greyjoy");
            Castle harlaw = room.castles.stream().filter(castle -> castle.port && "neutral".equals(castle.owner) && castle.units == 2)
                .findFirst().orElseThrow();
            at(greyjoy, harlaw.name);
            game.usePower(room, greyjoy, null);
            assertEquals("greyjoy", harlaw.owner);
            game.hold(room, greyjoy, 1);
            assertEquals(3, harlaw.units);
        }

        @Test
        void heirsRiseWithTwoAndTheDeadGrowTwiceAsFar() {
            ThronesState.Room room = room();
            House lannister = house(room, "lannister");
            game.succession(room, lannister, false);
            assertEquals(2, lannister.units);

            room.rulesVersion = WesterosRoutes.VERSION;
            room.winterRound = 1;
            House dead = house(room, "dead");
            dead.units = 15;
            for (int round = 0; round < 4; round++) game.startRound(room);
            assertEquals(16, dead.units);
        }

        @Test
        void aWornBotFallsBackToRegroup() {
            ThronesState.Room room = room();
            House stark = house(room, "stark");
            stark.bot = "hard";
            stark.units = 2;
            stark.gold = 0;
            ThronesBot.playTurn(game, map, room, stark, new Random(1));
            assertEquals(4, stark.units);
            assertEquals(map.place("Winterfell").x(), stark.x);
        }

        @Test
        void wholeGamesOfBotsPlayOnWithoutStalling() {
            for (long seed = 1; seed <= 2; seed++) {
                game = new ThronesGame(map, new Random(seed));
                game.inlineAi = false;
                ThronesState.Room room = game.create("BOTS03", "Host", "hash", 2500, 0, true, "now");
                room.rulesVersion = seed == 1 ? WesterosRoutes.VERSION : WesterosRoutes.CLASSIC;
                room.riskBattles = true;
                game.useReplenishing(room);
                String[] houses = {"stark", "lannister", "targaryen", "baratheon", "greyjoy"};
                for (int index = 0; index < houses.length; index++) {
                    House house = house(room, houses[index]);
                    house.claimed = true;
                    house.bot = index % 2 == 0 ? "hard" : "easy";
                    house.playerName = "Bot";
                }
                game.start(room);
                Random random = new Random(seed);
                for (int turns = 0; turns < 300 && "campaign".equals(room.status); turns++) {
                    House active = game.current(room);
                    int round = room.round;
                    int index = room.turnIndex;
                    ThronesBot.playTurn(game, map, room, active, random);
                    assertNull(room.attack);
                    assertNull(room.hold, "no capture is left hanging after a turn");
                    assertTrue(room.houses.stream().allMatch(house -> house.units >= 0));
                    assertTrue(!"campaign".equals(room.status) || room.round != round || room.turnIndex != index
                        || game.current(room) != active, "A bot's turn did not end");
                }
                for (String told : List.of("captured", " to hold ", "regrouped at")) {
                    assertTrue(room.events.stream().anyMatch(event -> event.contains(told)), told);
                }
            }
        }
    }
}
