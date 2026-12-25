package org.wargames;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.PartyTable.Table;

/**
 * Keeps a group together from one game to the next, in any campaign. There is no separate party record: a finished
 * game knows who played, the host opens the next game from it, and it then points everyone there. The next lobby
 * remembers who is expected. These paths sit under each game's own, so seat cookies and the game lock apply.
 */
@RestController
@RequestMapping("/api/{kind:games|thrones|vesper}/{code}/party")
class PartyController {
    private final Map<String, PartyTable> campaigns;

    PartyController(List<PartyTable> campaigns) {
        this.campaigns = campaigns.stream().collect(Collectors.toMap(PartyTable::kind, Function.identity()));
    }

    record Member(String name, boolean host, boolean left, boolean you, boolean waiting) {}
    /** {@code lead}: this seat picks the next game. {@code left}: this seat has left the party. */
    record View(String stage, List<Member> members, String leader, boolean lead, boolean left, GameAccess.Next next) {}
    record NextRequest(String kind, boolean revised, Integer players) {}
    record LeaveRequest(boolean back) {}

    @GetMapping
    @Transactional(readOnly = true)
    public View look(@PathVariable String kind, @PathVariable String code, HttpServletRequest http) {
        return view(open(kind, code, http));
    }

    /** The host picks the party's next game, or changes it while everyone is still in its lobby. */
    @PostMapping("/next")
    @Transactional
    public View next(@PathVariable String kind, @PathVariable String code, @RequestBody NextRequest request,
                     HttpServletRequest http, HttpServletResponse response) {
        Table table = open(kind, code, http);
        GameAccess access = table.access();
        if (!leads(table)) throw refuse(HttpStatus.FORBIDDEN, "Only the party's host can choose the next game.");
        if (access.next != null) return view(table);
        boolean over = PartyTable.OVER.equals(table.stage());
        if (!over && (!PartyTable.LOBBY.equals(table.stage()) || access.party.isEmpty())) {
            throw refuse(HttpStatus.CONFLICT, "Finish this game first.");
        }
        PartyTable campaign = campaigns.get(String.valueOf(request.kind()));
        if (campaign == null) throw refuse(HttpStatus.BAD_REQUEST, "Choose a campaign.");
        String leader = leader(table), name = GameAccess.HOST.equals(leader) ? table.hostName() : table.players().get(leader);
        // Everyone expected in the next lobby. A host who only showed the shared map isn't, unless the game needs them to play.
        Map<String, String> expected = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        if (over) table.players().forEach((seat, player) -> { if (!access.quit.contains(seat)) expected.putIfAbsent(player, player); });
        else access.party.forEach(player -> expected.put(player, player));
        if ("vesper".equals(campaign.kind())) expected.putIfAbsent(name, name);
        int players = expected.size() > 6 || Integer.valueOf(8).equals(request.players()) ? 8 : 6;
        Table fresh = campaign.openFor(name, table, request.revised(), players, http, response);
        fresh.access().party = new ArrayList<>(expected.values());
        fresh.save().run();
        access.next = new GameAccess.Next(campaign.kind(), fresh.code());
        for (String seat : access.subscriptions.keySet()) {
            boolean own = seat.equals(table.seat()) || GameAccess.HOST.equals(seat) && table.host();
            if (!own && !access.quit.contains(seat)) access.alert(seat, "party");
        }
        table.save().run();
        return view(table);
    }

    /** Leaves the party, or (back) returns to it. If its host leaves, the next player leads it. */
    @PostMapping("/leave")
    @Transactional
    public View leave(@PathVariable String kind, @PathVariable String code, @RequestBody LeaveRequest request, HttpServletRequest http) {
        Table table = open(kind, code, http);
        if (table.seat() == null || !PartyTable.OVER.equals(table.stage())) throw refuse(HttpStatus.CONFLICT, "This game isn't over.");
        List<String> own = table.host() ? List.of(table.seat(), GameAccess.HOST) : List.of(table.seat());
        if (request.back()) own.forEach(table.access().quit::remove);
        else table.access().quit.addAll(own);
        table.save().run();
        return view(table);
    }

    private Table open(String kind, String code, HttpServletRequest http) {
        Table table = campaigns.get(kind).table(code, http);
        if (table.seat() == null && !PartyTable.LOBBY.equals(table.stage())) {
            throw refuse(HttpStatus.FORBIDDEN, "A seat on this device is required.");
        }
        return table;
    }

    /** The seat that leads: the host, or once they leave, the same person's other seat or the next player. */
    private static String leader(Table table) {
        var quit = table.access().quit;
        if (!quit.contains(GameAccess.HOST)) return GameAccess.HOST;
        List<String> staying = table.players().keySet().stream().filter(seat -> !quit.contains(seat)).toList();
        return staying.stream().filter(seat -> table.players().get(seat).equalsIgnoreCase(table.hostName())).findFirst()
            .orElse(staying.isEmpty() ? null : staying.get(0));
    }

    private static boolean leads(Table table) {
        String leader = leader(table);
        return GameAccess.HOST.equals(leader) ? table.host() : leader != null && leader.equals(table.seat());
    }

    private static View view(Table table) {
        GameAccess access = table.access();
        boolean over = PartyTable.OVER.equals(table.stage());
        String lead = leader(table);
        String leadName = lead == null ? null : GameAccess.HOST.equals(lead) ? table.hostName() : table.players().get(lead);
        String own = table.seat() == null ? null : GameAccess.HOST.equals(table.seat()) ? table.hostName() : table.players().get(table.seat());
        // One line per person: the same name in two seats is the host's own character.
        Map<String, Boolean> people = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        List<String> names = new ArrayList<>();
        if (over) {
            add(people, names, table.hostName(), access.quit.contains(GameAccess.HOST));
            table.players().forEach((seat, name) -> add(people, names, name, access.quit.contains(seat)));
        } else access.party.forEach(name -> add(people, names, name, false));
        List<Member> members = names.stream().map(name -> new Member(name, name.equalsIgnoreCase(leadName), people.get(name),
            name.equalsIgnoreCase(own), !over && table.players().values().stream().noneMatch(name::equalsIgnoreCase))).toList();
        boolean left = table.seat() != null && access.quit.contains(table.seat());
        return new View(table.stage(), members, leadName, leads(table), left, left ? null : access.next);
    }

    private static void add(Map<String, Boolean> people, List<String> names, String name, boolean left) {
        if (name == null) return;
        if (!people.containsKey(name)) names.add(name);
        people.merge(name, left, Boolean::logicalAnd);
    }

    private static ResponseStatusException refuse(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
