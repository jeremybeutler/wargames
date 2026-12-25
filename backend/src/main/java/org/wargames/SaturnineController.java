package org.wargames;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.SaturnineRoom.Person;
import org.wargames.model.GameSession;
import org.wargames.model.SaturnineOrder;
import org.wargames.repository.GameSessionRepository;
import org.wargames.repository.SaturnineOrderRepository;

/**
 * Saturnine for several players. The rules engine runs in the browser, the same on every device, so the server
 * does the three things a shared table needs: it knows who holds which seat, it puts orders in one order, and it
 * rolls the dice. Each order gets a random value only after it is accepted, so nobody can see a roll coming.
 * Every device then checks the order against the rules, and ignores one its sender had no right to give.
 */
@RestController
@RequestMapping("/api/saturnine")
public class SaturnineController {
    static final String API_PATH = "/api/saturnine/";
    static final int MOST_PEOPLE = 8;
    static final int MOST_A_SIDE = 3;
    /** Anyone may hand over the squads of somebody who has been gone this long. */
    static final long ABSENT_MS = 45_000;
    /** Anyone may take over from a host who has been gone this long. */
    static final long HOST_ABSENT_MS = 120_000;
    static final int MOST_ORDERS = 6000;
    private static final int ORDER_CHARS = 40_000;
    private static final int DOCUMENT_CHARS = 400_000;
    /** Orders only the server may write. */
    private static final Set<String> RESERVED = Set.of("seat", "divide");
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long BOOT = System.currentTimeMillis();

    private final GameSessionRepository games;
    private final SaturnineOrderRepository orders;
    private final ObjectMapper json;
    private final ChatService chat;
    private final GamePush push;
    private final TransactionTemplate transactions;
    /** When each seat last asked for news. Memory only: after a restart everyone counts from now. */
    private final Map<String, Long> seen = new ConcurrentHashMap<>();

    public SaturnineController(GameSessionRepository games, SaturnineOrderRepository orders, ObjectMapper json,
                               ChatService chat, GamePush push, PlatformTransactionManager transactionManager) {
        this.games = games;
        this.orders = orders;
        this.json = json;
        this.chat = chat;
        this.push = push;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    // ------------------------------------------------------------------ the table

    @PostMapping
    @Transactional
    public View create(@RequestBody Create request, HttpServletRequest http, HttpServletResponse response) {
        if (!Set.of("campaign", "battle").contains(String.valueOf(request.kind()))) {
            throw badRequest("Choose the campaign or a single battle.");
        }
        SaturnineRoom room = new SaturnineRoom();
        room.code = generateCode();
        room.kind = request.kind();
        room.chatMode = ChatService.mode(request.chatMode());
        room.createdAt = Instant.now().toString();
        room.plan = document(request.plan());
        Person host = seat(room, request.name(), 0, http, response);
        room.host = host.id;
        save(room);
        return view(room, host.id, -1, 0, 0);
    }

    /** The whole table, less whatever the caller already has: `rev` for the documents, `battle` and `since` for orders. */
    @GetMapping("/{code}")
    @Transactional(readOnly = true)
    public View get(@PathVariable String code, @RequestParam(defaultValue = "-1") int rev,
                    @RequestParam(defaultValue = "0") int battle, @RequestParam(defaultValue = "0") int since,
                    HttpServletRequest http) {
        SaturnineRoom room = load(code);
        String seat = authenticate(room, http);
        if (seat != null) {
            seen.put(room.code + seat, System.currentTimeMillis());
            push.presence(room.code, seat, http.getHeader("X-Visible"));
        }
        return view(room, seat, rev, battle, since);
    }

    @PostMapping("/{code}/join")
    @Transactional
    public View join(@PathVariable String code, @RequestBody Join request, HttpServletRequest http,
                     HttpServletResponse response) {
        SaturnineRoom room = load(code);
        if (!room.open) throw conflict("The host has closed this table to new players.");
        Person person = seat(room, request.name(), request.side() == null ? SaturnineRoom.WATCHING : request.side(), http, response);
        if ("battle".equals(room.stage) && person.side >= 0) seated(room, person);
        save(room);
        return view(room, person.id, -1, 0, 0);
    }

    /** Change sides. In a battle, only someone who is watching may step in. */
    @PostMapping("/{code}/side")
    @Transactional
    public View side(@PathVariable String code, @RequestBody Side request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person person = member(room, http);
        if (person.side != request.side()) {
            boolean fighting = "battle".equals(room.stage);
            if (fighting && person.side >= 0) throw conflict("You cannot change sides during a battle.");
            checkSide(room, request.side());
            person.side = request.side();
            person.away = false;
            if (fighting) seated(room, person);
            save(room);
        }
        return view(room, person.id, -1, 0, 0);
    }

    /** Step away or come back. Anyone may cover for a player whose device has gone quiet. */
    @PostMapping("/{code}/away")
    @Transactional
    public void away(@PathVariable String code, @RequestBody Away request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person caller = member(room, http);
        Person person = request.seat() == null ? caller : someone(room, request.seat());
        if (person != caller && (!request.on() || gone(room, person.id) < ABSENT_MS)) {
            throw conflict(person.name + " is still at the table.");
        }
        if (person.away == request.on()) return;
        person.away = request.on();
        if ("battle".equals(room.stage) && person.side >= 0) seated(room, person);
        save(room);
    }

    // ------------------------------------------------------------------ the host

    @PostMapping("/{code}/open")
    @Transactional
    public void open(@PathVariable String code, @RequestBody Open request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        requireHost(room, http);
        room.open = request.open();
        save(room);
    }

    @PostMapping("/{code}/remove")
    @Transactional
    public void remove(@PathVariable String code, @RequestBody Seat request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        requireHost(room, http);
        Person person = someone(room, request.seat());
        if (person.id.equals(room.host)) throw conflict("Hand the table to someone else first.");
        room.people.remove(person);
        room.access.hashes.remove(person.id);
        room.access.subscriptions.remove(person.id);
        int side = person.side;
        person.side = SaturnineRoom.WATCHING;
        if ("battle".equals(room.stage) && side >= 0) seated(room, person);
        save(room);
    }

    /** The host names a successor, or somebody takes over because the host has gone. */
    @PostMapping("/{code}/host")
    @Transactional
    public void host(@PathVariable String code, @RequestBody Seat request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person caller = member(room, http), next = someone(room, request.seat());
        if (!caller.id.equals(room.host) && !(caller == next && gone(room, room.host) >= HOST_ABSENT_MS)) {
            throw forbidden("Only the host can do that.");
        }
        room.host = next.id;
        save(room);
    }

    /** What the host is preparing, and where everyone should be looking. */
    @PostMapping("/{code}/table")
    @Transactional
    public View prepare(@PathVariable String code, @RequestBody Prepare request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person host = requireHost(room, http);
        if (request.stage() != null) {
            if (!Set.of("lobby", "command", "after").contains(request.stage())) throw badRequest("Unknown stage.");
            room.stage = request.stage();
        }
        if (request.plan() != null) room.plan = document(request.plan());
        if (request.campaign() != null) room.campaign = document(request.campaign());
        room.revision++;
        save(room);
        return view(room, host.id, -1, room.battle, room.orders);
    }

    /** A side's own commanders choose what they bring; the host may choose for either side. */
    @PostMapping("/{code}/force")
    @Transactional
    public View force(@PathVariable String code, @RequestBody Force request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person person = member(room, http);
        if (request.side() < 0 || request.side() > 1) throw badRequest("Choose a side.");
        if (person.side != request.side() && !person.id.equals(room.host)) throw forbidden("That is for the other side to choose.");
        if ("battle".equals(room.stage)) throw conflict("The battle has begun.");
        room.forces[request.side()] = document(request.force());
        room.revision++;
        save(room);
        return view(room, person.id, room.revision - 1, room.battle, room.orders);
    }

    @PostMapping("/{code}/battle")
    @Transactional
    public View battle(@PathVariable String code, @RequestBody Prepare request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person host = requireHost(room, http);
        if (request.setup() == null || !request.setup().isObject()) throw badRequest("There is no battle to fight.");
        if (room.people.stream().allMatch(p -> p.side < 0)) throw conflict("Somebody has to take command first.");
        room.setup = document(request.setup());
        if (request.campaign() != null) room.campaign = document(request.campaign());
        room.stage = "battle";
        room.revision++;
        room.battle++;
        room.orders = 0;
        room.waiting = new ArrayList<>();
        orders.clear(room.code);
        for (Person person : room.people) {
            if (person.side < 0) continue;
            person.away = !person.id.equals(host.id) && gone(room, person.id) >= ABSENT_MS;
            seated(room, person);
        }
        append(room, "", json.createObjectNode().put("type", "divide"));
        save(room);
        return view(room, host.id, -1, 0, 0);
    }

    // ------------------------------------------------------------------ orders

    /**
     * Adds an order to the battle. `at` says how many orders the sender had seen; when it is given and another
     * order came first, nothing is added and the sender gets the news instead.
     */
    @PostMapping("/{code}/orders")
    @Transactional
    public Accepted order(@PathVariable String code, @RequestBody Order request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        Person person = member(room, http);
        if (!"battle".equals(room.stage) || request.battle() != room.battle) throw conflict("That battle is over.");
        JsonNode body = request.order();
        String type = body == null ? "" : body.path("type").asText("");
        if (type.isEmpty() || type.length() > 20 || RESERVED.contains(type)) throw badRequest("Unknown order.");
        if (!body.path("ai").asBoolean(false) && (person.side < 0 || person.away)) {
            throw conflict(person.away ? "You have stepped away. Take back command first." : "You are watching this battle.");
        }
        if (request.at() != null && request.at() != room.orders) return new Accepted(false, since(room, request.since()));
        if (room.orders >= MOST_ORDERS) throw conflict("This battle has run too long to continue.");
        append(room, person.id, body);
        save(room);
        return new Accepted(true, since(room, request.since()));
    }

    /** Whose move it is, reported by the device that gave the last order. Used only to send alerts. */
    @PostMapping("/{code}/waiting")
    @Transactional
    public void waiting(@PathVariable String code, @RequestBody Waiting request, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        member(room, http);
        if (!"battle".equals(room.stage) || request.battle() != room.battle || request.at() != room.orders) return;
        List<String> before = room.waiting;
        room.waiting = room.people.stream().map(p -> p.id).filter(id -> request.seats() != null && request.seats().contains(id)).toList();
        if (before.equals(room.waiting)) return;
        for (String seat : room.waiting) if (!before.contains(seat)) alert(room, seat);
        save(room);
    }

    private void alert(SaturnineRoom room, String seat) {
        String code = room.code;
        push.saved(code, "saturnine", pushState(room, seat), true, () -> pushState(load(code), seat),
            (id, sub) -> transactions.executeWithoutResult(tx -> {
                SaturnineRoom fresh = load(code);
                if (fresh.access.subscriptions.remove(id, sub)) save(fresh);
            }));
    }

    /** Alerts are built round one active player at a time, so each waiting seat is described on its own. */
    private static GamePush.State pushState(SaturnineRoom room, String seat) {
        TurnClock clock = new TurnClock();
        clock.active = "battle".equals(room.stage) && room.waiting.contains(seat) ? seat : null;
        clock.round = room.battle;
        return new GamePush.State(room.access, clock, false);
    }

    private void append(SaturnineRoom room, String seat, JsonNode body) {
        String text = write(body);
        if (text.length() > ORDER_CHARS) throw badRequest("That order is too large.");
        room.orders++;
        orders.save(new SaturnineOrder(room.code, room.orders, seat, SeatSessions.newSecret().substring(0, 16), text));
    }

    /** Tells every device, in turn with the orders, who commands on which side. */
    private void seated(SaturnineRoom room, Person person) {
        ObjectNode body = json.createObjectNode();
        body.put("type", "seat").put("id", person.id).put("name", person.name).put("side", person.side).put("away", person.away);
        append(room, "", body);
    }

    private List<Entry> since(SaturnineRoom room, int number) {
        return orders.findByGameCodeAndOrderNumberGreaterThanOrderByOrderNumberAsc(room.code, number).stream()
            .map(o -> new Entry(o.getOrderNumber(), o.getSeat(), o.getRoll(), read(o.getBody()))).toList();
    }

    // ------------------------------------------------------------------ seats

    private Person seat(SaturnineRoom room, String name, int side, HttpServletRequest http, HttpServletResponse response) {
        String clean = cleanName(name);
        if (room.people.size() >= MOST_PEOPLE) throw conflict("This table is full.");
        if (room.people.stream().anyMatch(p -> p.name.equalsIgnoreCase(clean))) throw conflict("Someone here is already called " + clean + ".");
        checkSide(room, side);
        Person person = new Person();
        for (char id = 'a'; person.id == null; id++) if (room.person(String.valueOf(id)) == null) person.id = String.valueOf(id);
        String secret = SeatSessions.newSecret();
        person.name = clean;
        person.side = side;
        person.tokenHash = SeatSessions.hash(secret);
        room.people.add(person);
        seen.put(room.code + person.id, System.currentTimeMillis());
        SeatSessions.issue(http, response, API_PATH, room.code, person.id, secret);
        return person;
    }

    private static void checkSide(SaturnineRoom room, int side) {
        if (side < SaturnineRoom.WATCHING || side > 1) throw badRequest("Choose a side, or watch.");
        if (side >= 0 && room.commanders(side) >= MOST_A_SIDE) throw conflict("That side already has " + MOST_A_SIDE + " commanders.");
    }

    @DeleteMapping("/{code}/session")
    public void leave(@PathVariable String code, HttpServletRequest http, HttpServletResponse response) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null || seat.isEmpty()) throw badRequest("Name the seat to forget.");
        SeatSessions.clear(http, response, API_PATH, code.toUpperCase(Locale.ROOT), seat);
    }

    @PostMapping("/{code}/recovery")
    @Transactional
    public Map<String, String> issueCode(@PathVariable String code, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        String recovery = room.access.issue(member(room, http).id);
        save(room);
        return Map.of("recovery", recovery);
    }

    @PostMapping("/{code}/recover")
    @Transactional
    public Map<String, String> recover(@PathVariable String code, @RequestBody Recovery body, HttpServletRequest http,
                                       HttpServletResponse response) {
        SaturnineRoom room = load(code);
        Person person = someone(room, room.access.recover(body.recovery()));
        room.access.subscriptions.remove(person.id);
        String secret = SeatSessions.newSecret();
        person.tokenHash = SeatSessions.hash(secret);
        save(room);
        SeatSessions.issue(http, response, API_PATH, room.code, person.id, secret);
        return Map.of("seat", person.id);
    }

    @GetMapping("/{code}/push")
    @Transactional(readOnly = true)
    public Map<String, Object> pushInfo(@PathVariable String code, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        var sub = room.access.subscriptions.get(member(room, http).id);
        return Map.of("key", push.key(), "types", sub == null ? List.of() : sub.types());
    }

    @PostMapping("/{code}/push")
    @Transactional
    public void subscribe(@PathVariable String code, HttpServletRequest http, @RequestBody GamePush.Subscription sub) {
        SaturnineRoom room = load(code);
        Person person = member(room, http);
        if (push.key().isBlank()) throw forbidden("Alerts are not set up on this server.");
        if (sub.types() != null && sub.types().isEmpty()) room.access.subscriptions.remove(person.id);
        else if (GamePush.valid(sub)) room.access.subscriptions.put(person.id, sub);
        else throw badRequest("Invalid subscription.");
        save(room);
    }

    // ------------------------------------------------------------------ table talk (ChatService)

    @GetMapping("/{code}/chat")
    public List<ChatService.MessageView> messages(@PathVariable String code, HttpServletRequest http,
                                                  @RequestParam(required = false) Long since) {
        SaturnineRoom room = load(code);
        member(room, http);
        return chat.messages(room.code, room.chatMode, since);
    }

    @PostMapping("/{code}/chat")
    public ChatService.MessageView say(@PathVariable String code, HttpServletRequest http, @RequestBody Chat request) {
        SaturnineRoom room = load(code);
        return chat.send(room.code, room.chatMode, speaker(room, http), request.text());
    }

    @PostMapping("/{code}/voice/join")
    public ChatService.VoiceView joinVoice(@PathVariable String code, HttpServletRequest http, @RequestBody VoiceJoin request) {
        SaturnineRoom room = load(code);
        return chat.joinVoice(room.code, room.chatMode, speaker(room, http), Boolean.TRUE.equals(request.muted()));
    }

    @PostMapping("/{code}/voice/leave")
    public void leaveVoice(@PathVariable String code, HttpServletRequest http) {
        SaturnineRoom room = load(code);
        chat.leaveVoice(room.code, member(room, http).id);
    }

    @PostMapping("/{code}/voice/signal")
    public void signal(@PathVariable String code, HttpServletRequest http, @RequestBody VoiceSignal request) {
        SaturnineRoom room = load(code);
        chat.signal(room.code, room.chatMode, member(room, http).id, request.to(), request.kind(), request.data());
    }

    @GetMapping("/{code}/voice")
    public ChatService.VoiceView voice(@PathVariable String code, HttpServletRequest http,
                                       @RequestParam(defaultValue = "0") long since) {
        SaturnineRoom room = load(code);
        return chat.pollVoice(room.code, room.chatMode, member(room, http).id, since);
    }

    private ChatService.Speaker speaker(SaturnineRoom room, HttpServletRequest http) {
        Person person = member(room, http);
        return new ChatService.Speaker(person.id, person.name, person.side < 0 ? null : String.valueOf(person.side));
    }

    // ------------------------------------------------------------------ helpers

    /** The seat this request holds, or null when it claims none. */
    private static String authenticate(SaturnineRoom room, HttpServletRequest http) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null) return null;
        Person person = room.person(seat);
        if (person == null || !SeatSessions.matches(SeatSessions.cookieSecret(http, seat), person.tokenHash)) {
            throw forbidden("This device does not hold that seat.");
        }
        return seat;
    }

    private static Person member(SaturnineRoom room, HttpServletRequest http) {
        String seat = authenticate(room, http);
        if (seat == null) throw forbidden("Take a seat at the table first.");
        return room.person(seat);
    }

    private static Person requireHost(SaturnineRoom room, HttpServletRequest http) {
        Person person = member(room, http);
        if (!person.id.equals(room.host)) throw forbidden("Only the host can do that.");
        return person;
    }

    private static Person someone(SaturnineRoom room, String id) {
        Person person = room.person(id);
        if (person == null) throw conflict("They are no longer at the table.");
        return person;
    }

    private long gone(SaturnineRoom room, String seat) {
        return System.currentTimeMillis() - seen.getOrDefault(room.code + seat, BOOT);
    }

    private View view(SaturnineRoom room, String you, int rev, int battle, int since) {
        // The orders stay readable after the battle, so a slower device can still watch the last of them.
        boolean fresh = rev != room.revision, fighting = Set.of("battle", "after").contains(room.stage) && you != null;
        List<PersonView> people = room.people.stream().map(p -> new PersonView(p.id, p.name, p.side, p.away,
            Math.max(0, gone(room, p.id) / 1000))).toList();
        return new View(room.code, room.kind, room.stage, you, room.host, room.open, room.chatMode, room.revision, people,
            fresh ? room.plan : null, fresh ? room.forces : null, fresh && you != null ? room.campaign : null, fresh && fighting ? room.setup : null,
            room.battle, room.orders, fighting ? since(room, battle == room.battle ? since : 0) : List.of(),
            !room.access.subscriptions.isEmpty());
    }

    private SaturnineRoom load(String code) {
        GameSession session = games.findById(code.toUpperCase(Locale.ROOT))
            .filter(found -> GameSession.SATURNINE.equals(found.getGameType()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Game code not found."));
        try {
            return json.readValue(session.getState(), SaturnineRoom.class);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not read the saved game.", error);
        }
    }

    private void save(SaturnineRoom room) {
        games.save(new GameSession(room.code, write(room), GameSession.SATURNINE));
        if (seen.size() > 5000) seen.values().removeIf(last -> System.currentTimeMillis() - last > 86_400_000);
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save the game.", error);
        }
    }

    private JsonNode read(String text) {
        try {
            return json.readTree(text);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not read the saved game.", error);
        }
    }

    private JsonNode document(JsonNode value) {
        if (value != null && write(value).length() > DOCUMENT_CHARS) throw badRequest("That is too large to save.");
        return value;
    }

    private String generateCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder code = new StringBuilder();
            for (int index = 0; index < 6; index++) code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            if (!games.existsById(code.toString())) return code.toString();
        }
        throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not generate a game code.");
    }

    private static String cleanName(String name) {
        if (name == null || name.isBlank()) throw badRequest("Enter your name.");
        String clean = name.strip().replaceAll("\\s+", " ");
        if (clean.length() > 24) throw badRequest("Names must be 24 characters or fewer.");
        return clean;
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private static ResponseStatusException forbidden(String message) {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, message);
    }

    record Create(String name, String kind, String chatMode, JsonNode plan) {}
    record Join(String name, Integer side) {}
    record Side(int side) {}
    record Away(String seat, boolean on) {}
    record Open(boolean open) {}
    record Seat(String seat) {}
    record Prepare(String stage, JsonNode plan, JsonNode campaign, JsonNode setup) {}
    record Force(int side, JsonNode force) {}
    record Order(int battle, int since, Integer at, JsonNode order) {}
    record Waiting(int battle, int at, List<String> seats) {}
    record Recovery(String recovery) {}
    record Chat(String text) {}
    record VoiceJoin(Boolean muted) {}
    record VoiceSignal(String to, String kind, String data) {}
    record Entry(int n, String by, String roll, JsonNode order) {}
    record Accepted(boolean accepted, List<Entry> entries) {}
    /** gone: seconds since this person's device last asked for news. */
    record PersonView(String id, String name, int side, boolean away, long gone) {}
    record View(String code, String kind, String stage, String you, String host, boolean open, String chatMode, int revision,
                List<PersonView> people, JsonNode plan, JsonNode[] forces, JsonNode campaign, JsonNode setup, int battle, int total,
                List<Entry> entries, boolean alerts) {}
}
