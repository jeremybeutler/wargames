package org.wargames;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.wargames.ThronesGame.MovePlan;
import org.wargames.ThronesGame.RuleException;
import org.wargames.ThronesState.Castle;
import org.wargames.ThronesState.House;
import org.wargames.ThronesState.Room;

/**
 * Plays one of the Dead's three armies. Before Winter they wait beyond the Wall. In Winter each
 * calls the Long Night, marches on the nearest castle or army it can reach by land (a castle on
 * the Wall until it is breached) and attacks whatever stands there. A target that another of the
 * Dead's armies is closer to is left to that army, so the three spread out across the realm.
 */
final class ThronesDeadAi {
    private final ThronesGame game;
    private final ThronesMap map;

    ThronesDeadAi(ThronesGame game, ThronesMap map) {
        this.game = game;
        this.map = map;
    }

    void play(Room room, House dead) {
        if (!dead.alive) return;
        if (!game.winter(room)) {
            if (ThronesRules.DEAD.equals(dead.id)) room.events.add("The Dead wait beyond the Wall.");
            return;
        }
        try {
            if (!dead.powerUsed) game.usePower(room, dead, null);
            if (attackHere(room, dead)) return;
            double[] target = target(room, dead);
            if (target == null) return;
            march(room, dead, target[0], target[1]);
            attackHere(room, dead);
        } catch (RuleException ignored) {
            // A move the rules refuse just ends the Dead's turn.
        }
    }

    private boolean attackHere(Room room, House dead) {
        List<House> enemies = game.enemiesAt(room, dead);
        if (!enemies.isEmpty()) {
            game.attack(room, dead, enemies.get(0).id);
            pressOn(room, dead);
            return true;
        }
        Castle castle = ThronesGame.castleAt(room, dead.x, dead.y);
        if (castle != null && !castle.owner.equals(dead.id)
            && (!WesterosRoutes.enabled(room) || !ThronesRules.isDead(castle.owner))) {
            game.attack(room, dead, castle.id);
            pressOn(room, dead);
            return true;
        }
        return false;
    }

    /** The Dead feel no fear: they press a Risk-style attack unless it is plainly lost. */
    private void pressOn(Room room, House dead) {
        while (dead.alive && dead.units > 0 && game.pressable(room, dead)) {
            House enemy = ThronesGame.livingHouse(room, room.attack.targetId);
            Castle castle = enemy != null ? null : ThronesGame.castleAt(room, dead.x, dead.y);
            if (ThronesBot.worth(game, room, dead, enemy, castle) < 0.4) return;
            game.press(room, dead);
        }
    }

    /** The nearest castle or visible army the Dead can reach over land. */
    double[] target(Room room, House dead) {
        List<double[]> candidates = new ArrayList<>();
        for (Castle castle : room.castles) {
            if (ThronesRules.isDead(castle.owner)) continue;
            if (!room.wallBreached && !ThronesRules.WALL_CASTLES.contains(castle.name)) continue;
            candidates.add(new double[] {castle.x, castle.y});
        }
        for (House house : room.houses) {
            if (!house.alive || ThronesRules.isDead(house.id) || house.hidden) continue;
            if (!room.wallBreached && map.wallSide(house.x, house.y) >= 0) continue;
            candidates.add(new double[] {house.x, house.y});
        }
        List<House> others = room.houses.stream()
            .filter(other -> other != dead && other.alive && ThronesRules.isDead(other.id)).toList();
        List<double[]> reachable = candidates.stream()
            .filter(point -> WesterosRoutes.enabled(room)
                ? game.routes.next(game,room,dead,point[0],point[1]) != null
                : map.waterFraction(dead.x, dead.y, point[0], point[1]) == 0).toList();
        Comparator<double[]> nearest = Comparator.comparingDouble(point -> ThronesMap.distance(dead.x, dead.y, point[0], point[1]));
        // Leave a target to a fellow army that is closer to it, so the Dead spread out.
        return reachable.stream()
            .filter(point -> others.stream().noneMatch(other -> ThronesMap.distance(other.x, other.y, point[0], point[1])
                < ThronesMap.distance(dead.x, dead.y, point[0], point[1])))
            .min(nearest)
            .orElseGet(() -> reachable.stream().min(nearest).orElse(null));
    }

    /** Moves as far along the straight line to the target as this turn's movement allows. */
    private void march(Room room, House dead, double x, double y) {
        if (WesterosRoutes.enabled(room)) {
            var step = game.routes.next(game,room,dead,x,y);
            if (step != null) game.move(room,dead,step.x(),step.y());
            return;
        }
        MovePlan best = affordable(room, dead, x, y);
        if (best == null) {
            double low = 0;
            double high = 1;
            for (int step = 0; step < 18; step++) {
                double t = (low + high) / 2;
                MovePlan plan = affordable(room, dead, dead.x + (x - dead.x) * t, dead.y + (y - dead.y) * t);
                if (plan != null) {
                    best = plan;
                    low = t;
                } else {
                    high = t;
                }
            }
        }
        if (best != null && ThronesMap.distance(dead.x, dead.y, best.x(), best.y()) > 0.05) {
            game.move(room, dead, best.x(), best.y());
        }
    }

    private MovePlan affordable(Room room, House dead, double x, double y) {
        try {
            MovePlan plan = game.plan(room, dead, x, y);
            return plan.movementPoints() <= dead.movementRemaining + 0.0001 ? plan : null;
        } catch (RuleException refused) {
            return null;
        }
    }
}
