package org.wargames;

import java.util.*;
import java.util.stream.*;

/** Not a test: mvn -o -q test-compile, then run main to see how wars end. Arguments: games, Unlit AI, Vigil AI. */
class VesperBalance {
    public static void main(String[] args) {
        int games = Integer.parseInt(args[0]);
        for (int i = 1; i + 1 < args.length; i += 2) {
            int t = Integer.parseInt(args[i]), l = Integer.parseInt(args[i + 1]);
            long start = System.nanoTime();
            var wars = IntStream.range(0, games).parallel().mapToObj(s -> VesperGameTest.campaign(s, t, l)).toList();
            var ends = new TreeMap<String, Long>(wars.stream().collect(Collectors.groupingBy(w -> w.ending, Collectors.counting())));
            System.out.printf("AI %d v %d: Unlit %d%%, average round %.1f, lamps left %.1f, hush %.1f, broken U %.1f V %.1f, %d ms each %s%n", t, l,
                Math.round(100.0 * wars.stream().filter(w -> w.winner == 0).count() / games),
                wars.stream().mapToInt(w -> w.round).average().orElse(0), wars.stream().mapToInt(w -> w.lamps).average().orElse(0),
                wars.stream().mapToInt(w -> w.hush).average().orElse(0),
                wars.stream().mapToLong(w -> w.fleets.stream().filter(x -> x.units == 0 && x.side == 0).count()).average().orElse(0),
                wars.stream().mapToLong(w -> w.fleets.stream().filter(x -> x.units == 0 && x.side == 1).count()).average().orElse(0),
                (System.nanoTime() - start) / 1_000_000 / games, ends);
        }
    }
}
