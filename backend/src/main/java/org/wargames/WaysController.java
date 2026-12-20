package org.wargames;

import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** The roads and rivers of a map, for the page to draw. */
@RestController
class WaysController {
    record WayView(String name, String kind, List<double[]> points) {}

    private static final Set<String> MAPS = Set.of("middle-earth", "westeros");

    @GetMapping("/api/ways/{mapKey}")
    List<WayView> ways(@PathVariable String mapKey) {
        if (!MAPS.contains(mapKey)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No such map.");
        return TravelNetwork.load(mapKey).ways().stream()
            .map(way -> new WayView(way.name(), way.kind().key(), way.points())).toList();
    }
}
