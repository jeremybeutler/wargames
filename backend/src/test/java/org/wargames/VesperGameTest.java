package org.wargames;

import static org.junit.jupiter.api.Assertions.*;
import static org.wargames.VesperRules.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;
import org.wargames.VesperGame.RuleException;
import org.wargames.VesperState.Fleet;
import org.wargames.VesperState.War;

class VesperGameTest {
    private final VesperGame game = new VesperGame(new Random(7));

    /** Plays a whole war between two AIs. */
    static War campaign(long seed, int unlit, int vigil) {
        Random random = new Random(seed);
        VesperGame game = new VesperGame(random);
        VesperAi ai = new VesperAi(game, random);
        War war = game.start();
        while (war.winner < 0) {
            int side = war.side, level = side == UNLIT ? unlit : vigil;
            ai.play(war, side, ai.plan(war, side, level), level);
            for (Fleet l : war.fleets) {
                assertTrue(l.units >= 0 && l.units <= l.max);
                if (l.units > 0) assertEquals(l.side, war.owner[l.world], VesperGame.name(l) + " must stand on its own side's world");
            }
            assertTrue(war.supply[0] >= 0 && war.supply[1] >= 0 && war.hush <= HUSH_MAX && war.lamps >= 0);
            if (war.winner < 0) game.endPhase(war);
            assertTrue(war.round <= ROUNDS);
        }
        return war;
    }

    @Test void oddsAndLanes() {
        assertEquals(44, VesperGame.odds(0));
        assertEquals(100, VesperGame.odds(11));
        assertEquals(42, VesperGame.oddsAfterVolley(0));
        for (int w = 0; w < 24; w++) for (int n : NEAR.get(w)) assertTrue(NEAR.get(n).contains(w));
        for (int w = 0; w < 24; w++) assertTrue(VesperGame.distance(VESPER, w) < 99);
    }

    @Test void vesperNeedsTwoGates() {
        War war = game.start();
        Fleet morrow = war.fleets.get(MORROW);
        morrow.world = HOLLOWMERE;
        war.owner[HOLLOWMERE] = UNLIT;
        assertFalse(VesperGame.reachable(war, morrow).contains(VESPER));
        war.owner[ANVIL] = UNLIT;
        war.round = VEIL_ROUND;
        assertFalse(VesperGame.reachable(war, morrow).contains(VESPER), "nothing passes the Veil");
        assertThrows(RuleException.class, () -> game.attack(war, morrow, VESPER, -1, false, true));
        war.round = VEIL_ROUND + 1;
        assertTrue(VesperGame.reachable(war, morrow).contains(VESPER));
        int empty = VesperGame.matchup(war, morrow, VESPER, -1, false, false).defence();
        war.fleets.get(PLOUGHS).world = VESPER;
        assertTrue(VesperGame.matchup(war, morrow, VESPER, -1, false, false).defence() > empty, "guarding Vesper helps");
        war.fleets.get(PLOUGHS).world = 6;
        game.attack(war, morrow, VESPER, -1, false, true);
        assertThrows(RuleException.class, () -> game.endPhase(war));
        war.pending.attack = 40;
        game.resolve(war, "steady");
        assertEquals(5, war.lamps);
        assertEquals(HOLLOWMERE, morrow.world, "a broken lamp does not take the keep");
        assertTrue(war.commandUsed);
    }

    @Test void supplyFollowsFriendlyLanes() {
        War war = game.start();
        war.owner[ANVIL] = UNLIT;
        assertTrue(VesperGame.supplied(war, UNLIT)[ANVIL]);
        war.owner[10] = VIGIL;
        assertFalse(VesperGame.supplied(war, UNLIT)[ANVIL]);
    }

    @Test void forecastsMatchActualLosses() {
        for (int id : List.of(QUARRY, CHOIR)) for (int card : List.of(-1, BOARDING, SCREEN))
            for (String choice : List.of("withdraw", "steady", "press")) for (boolean win : List.of(true, false)) {
                War war = game.start();
                Fleet f = war.fleets.get(id);
                if (card >= 0) war.hand.get(UNLIT).add(card);
                int target = VesperGame.reachable(war, f).stream().filter(i -> war.owner[i] != UNLIT).findFirst().orElseThrow();
                game.attack(war, f, target, card, false, false);
                war.pending.attack = win ? 40 : -40;
                int before = f.units;
                int loss = VesperGame.attackLoss(f, war.pending, choice, win && !choice.equals("withdraw"));
                assertEquals(before, f.units);
                assertFalse(f.saved);
                game.resolve(war, choice);
                assertEquals(loss, before - f.units);
                if (id == QUARRY) {
                    int expected = card == BOARDING ? 1 : 0;
                    if (!win && !choice.equals("withdraw") && card != SCREEN) expected += choice.equals("press") ? 2 : 1;
                    assertEquals(expected, loss);
                }
            }
        War war = game.start();
        var p = new VesperState.Pending();
        p.world = VESPER;
        Fleet f = war.fleets.get(QUARRY);
        assertEquals(0, VesperGame.attackLoss(f, p, "steady", true), "a win at Vesper costs no ships");
        f.units = 1;
        p.card = BOARDING;
        assertEquals(1, VesperGame.attackLoss(f, p, "press", false));
    }

    @Test void pressingAndWithdrawing() {
        War war = game.start();
        Fleet harrow = war.fleets.get(HARROW), iron = war.fleets.get(QUARRY);
        game.attack(war, harrow, 18, -1, false, false);
        assertThrows(RuleException.class, () -> game.resolve(war, "withdraw"));
        war.pending.attack = -40;
        game.resolve(war, "press");
        assertEquals(3, harrow.units, "a failed press costs two ships");
        game.attack(war, iron, 12, -1, false, false);
        game.resolve(war, "withdraw");
        assertEquals(5, iron.units);
        assertTrue(iron.done);
        assertThrows(RuleException.class, () -> game.dig(war, iron));
    }

    @Test void standingOrdersAndRouts() {
        War war = game.start();
        Fleet fists = war.fleets.get(WRIGHTS), morrow = war.fleets.get(MORROW);
        war.owner[HOLLOWMERE] = VIGIL;
        fists.world = HOLLOWMERE;
        fists.stance = "elastic";
        game.attack(war, morrow, HOLLOWMERE, -1, false, false);
        war.pending.attack = 40;
        game.resolve(war, "steady");
        assertEquals(5, fists.units);
        assertTrue(fists.shaken);
        assertEquals(HOLLOWMERE, morrow.world);
        game.endPhase(war);
        assertTrue(VesperGame.reachable(war, fists).stream().allMatch(w -> war.owner[w] == VIGIL));
        game.endPhase(war);
        assertFalse(fists.shaken);
    }

    @Test void theChoirShrugOffTheFirstLoss() {
        War war = game.start();
        Fleet guard = war.fleets.get(CHOIR);
        game.attack(war, guard, 12, -1, false, false);
        war.pending.attack = -40;
        game.resolve(war, "press");
        assertEquals(5, guard.units);
    }

    @Test void theLampsTurnOnlyOnceTheVeilIsDown() {
        War war = game.start();
        war.side = VIGIL;
        war.round = VEIL_ROUND;
        war.fleets.get(MORROW).world = ANVIL;
        war.fleets.get(WRIGHTS).world = VESPER;
        assertFalse(VesperGame.canDuel(war), "the Veil still stands");
        war.round = VEIL_ROUND + 1;
        assertTrue(VesperGame.canDuel(war));
        war.fleets.get(WRIGHTS).done = true;
        assertFalse(VesperGame.canDuel(war), "no rested fleet to aim the lamps");
        war.fleets.get(WRIGHTS).done = false;
        war.lamps = 6;
        assertEquals(4, VesperGame.lanceDice(war));
        war.lamps = 2;
        assertEquals(2, VesperGame.lanceDice(war), "lost lamps weaken the beam");
        game.duel(war);
        assertEquals(2, war.duel.lance.size());
        assertTrue(war.winner == UNLIT || war.winner == VIGIL, "either way the war is over");
    }
    @Test void hushTakesItsPrice() {
        War war = game.start();
        war.hush = 4;
        game.attack(war, war.fleets.get(MORROW), HOLLOWMERE, -1, true, false);
        assertEquals(6, war.hush);
        assertEquals(4, war.fleets.get(QUARRY).units);
    }

    @Test void sensorsAndSaves() throws Exception {
        War war = game.start();
        assertFalse(VesperGame.seesFleet(war, VIGIL, war.fleets.get(QUARRY)));
        assertTrue(VesperGame.seesFleet(war, VIGIL, war.fleets.get(HARROW)), "the Harrow never hide");
        var room = new VesperState.Room();
        room.war = war;
        game.attack(war, war.fleets.get(MORROW), HOLLOWMERE, -1, false, false);
        var mapper = new ObjectMapper();
        War saved = mapper.readValue(mapper.writeValueAsString(room), VesperState.Room.class).war;
        assertEquals(war.pending.attackDie, saved.pending.attackDie);
        game.resolve(saved, "steady");
        assertEquals("battle", saved.reports.get(saved.reports.size() - 1).kind);
    }

    @Test void campaignsFinishAndAreFair() {
        // The easiest enemy plays no tactics, which suits the defenders, so fairness is measured one level up.
        for (int i = 0; i < 60; i++) assertTrue(campaign(i, 0, 0).winner >= 0);
        long games = 120, unlit = LongStream.range(0, games).parallel().filter(i -> campaign(i, 1, 1).winner == UNLIT).count();
        System.out.println("Veteran v veteran, the Unlit won " + unlit + " of " + games);
        assertTrue(unlit > games * 0.35 && unlit < games * 0.65, "the Unlit won " + unlit + " of " + games);
    }

    /** Plays a whole war as a newcomer who takes every suggestion, against the easiest enemy. */
    private static War followed(long seed, int side) {
        Random random = new Random(seed);
        VesperGame game = new VesperGame(random);
        VesperAi ai = new VesperAi(game, random);
        War war = game.start();
        while (war.winner < 0) {
            if (war.side != side) ai.play(war, war.side, ai.plan(war, war.side, 0), 0);
            else {
                if (!war.choices.get(side).isEmpty()) game.adopt(war, side, war.choices.get(side).get(0));
                if (war.dilemma[side] != 0) game.decide(war, side, VesperGame.dilemma(war, side).options().get(0).allowed() ? 0 : 1);
                for (var hints = ai.advise(war, side, true); !hints.isEmpty(); hints = ai.advise(war, side, true)) {
                    var hint = hints.get(0);
                    Fleet fleet = war.fleets.get(hint.fleet);
                    assertFalse(fleet.done, "only fleets still waiting get a suggestion");
                    switch (hint.kind) {
                        case "attack" -> {
                            game.attack(war, fleet, hint.world, hint.card, false, false);
                            game.resolve(war, VesperAi.decision(war, war.pending));
                        }
                        case "move" -> game.move(war, fleet, hint.world);
                        case "muster" -> game.muster(war, fleet);
                        default -> game.dig(war, fleet);
                    }
                }
            }
            if (war.winner < 0) game.endPhase(war);
        }
        return war;
    }

    @Test void suggestedOrdersAreLegalAndGoodEnoughToWin() {
        for (int side = 0; side < 2; side++) {
            int me = side;
            long won = LongStream.range(0, 16).parallel().filter(seed -> followed(seed, me).winner == me).count();
            assertTrue(won >= 10, SIDES.get(side) + " won only " + won + " of 16 by following every suggestion");
        }
    }

    @Test void suggestionsGiveAwayNothingHidden() {
        List<String> told = new ArrayList<>();
        // The same war twice. Only things the Vigil cannot see are different.
        for (int secret = 0; secret < 2; secret++) {
            War war = game.start();
            war.side = VIGIL;
            war.round = 2;
            for (Fleet l : war.fleets) l.done = l.side != VIGIL;
            Fleet choir = war.fleets.get(CHOIR);
            assertFalse(VesperGame.seesFleet(war, VIGIL, choir));
            choir.seenWorld = choir.world;
            choir.seenUnits = 5;
            war.hand.get(UNLIT).clear();
            if (secret == 1) {
                choir.units = 1;
                choir.stance = "counter";
                war.fleets.get(MORROW).stance = "elastic";
                war.supply[UNLIT] = 11;
                war.hand.get(UNLIT).addAll(List.of(1, 3, 5));
                war.deck.get(VIGIL).addAll(List.of(2, 2, 2));
            }
            told.add(new VesperAi(game, new Random(3)).advise(war, VIGIL, false).stream().map(h -> h.fleet + h.kind + h.world + "/" + h.card).toList().toString());
        }
        assertEquals(told.get(0), told.get(1));
    }
}
