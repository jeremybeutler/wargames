package org.wargames;

import static org.wargames.VesperRules.*;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.wargames.VesperGame.RuleException;
import org.wargames.VesperState.Fleet;
import org.wargames.VesperState.Room;
import org.wargames.VesperState.Seat;
import org.wargames.VesperState.War;
import org.wargames.model.GameSession;
import org.wargames.repository.GameSessionRepository;

/**
 * The Vesper War, solo or online. A seat is a fleet (see SeatSessions). Each side acts in one phase: players
 * command their own fleet and share the unclaimed ones on their side. The AI plays a side nobody commands.
 */
@RestController
@RequestMapping("/api/vesper")
public class VesperGameController implements PartyTable {
    static final String API_PATH = "/api/vesper/";
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    static final int ONLINE_MINUTES = 5;

    private final GameSessionRepository games;
    private final ObjectMapper json;
    private final BotScheduler scheduler;
    private final TransactionTemplate transactions;
    private final ChatService chat;
    private final GamePush push;
    private final VesperGame game = new VesperGame(RANDOM);
    private final VesperAi ai = new VesperAi(game, RANDOM);

    public VesperGameController(GameSessionRepository games, ObjectMapper json, BotScheduler scheduler,
                                PlatformTransactionManager transactionManager, ChatService chat, GamePush push) {
        this.games = games;
        this.json = json;
        this.scheduler = scheduler;
        this.transactions = new TransactionTemplate(transactionManager);
        this.chat = chat;
        this.push = push;
    }

    // ------------------------------------------------------------------ the lobby

    record CreateRequest(String playerName, String fleet, Integer difficulty, Boolean solo, String chatMode, Integer minutes) {}

    // The party's next game: see PartyController.

    @Override public String kind() { return "vesper"; }

    @Override
    public Table table(String code, HttpServletRequest http) {
        Room room = load(code);
        Map<String, String> players = new LinkedHashMap<>();
        for (Seat seat : room.seats) if (!room.clock.left.contains(seat.id)) players.put(seat.id, seat.playerName);
        return new Table(room.code, room.access, room.status, authenticate(room, http), isHost(room, http), room.hostName,
            players, room.chatMode, room.clock.minutes, () -> save(room));
    }

    /** A party's host picks a fleet in the lobby, like everyone else. */
    @Override
    public Table openFor(String hostName, Table from, boolean revised, int players, HttpServletRequest http, HttpServletResponse response) {
        String code = create(new CreateRequest(hostName, null, 1, false, from.chatMode(), from.minutes()), http, response).code();
        Room room = load(code);
        return new Table(code, room.access, LOBBY, null, true, hostName, Map.of(), room.chatMode, room.clock.minutes, () -> save(room));
    }

    /** Opens a war with the creator already seated, unless they are still to choose a fleet. A solo war starts at once. */
    @PostMapping
    @Transactional
    public VesperView create(@RequestBody CreateRequest request, HttpServletRequest http, HttpServletResponse response) {
        String name = cleanName(request.playerName());
        int level = request.difficulty() == null ? 1 : request.difficulty();
        if (level < 0 || level > 2) throw badRequest("Difficulty must be 0, 1 or 2.");
        boolean solo = Boolean.TRUE.equals(request.solo()), seated = request.fleet() != null;
        if (seated ? VesperRules.fleet(request.fleet()) < 0 : solo) throw badRequest("Choose a fleet.");
        String hostSecret = SeatSessions.newSecret(), secret = SeatSessions.newSecret();
        Room room = new Room();
        room.code = generateCode();
        room.hostName = name;
        room.hostTokenHash = SeatSessions.hash(hostSecret);
        room.createdAt = Instant.now().toString();
        room.difficulty = level;
        room.chatMode = solo ? "off" : ChatService.mode(request.chatMode());
        room.clock.minutes = 0;
        room.clock.joining = !solo;
        if (!solo) room.clock.minutes = request.minutes() == null ? ONLINE_MINUTES : request.minutes();
        if (!List.of(0, 1, 3, 5, 10).contains(room.clock.minutes)) throw badRequest("Choose a listed turn clock.");
        if (seated) seat(room, request.fleet(), name, secret);
        if (solo) begin(room);
        save(room);
        SeatSessions.issue(http, response, API_PATH, room.code, SeatSessions.HOST_SEAT, hostSecret);
        if (seated) SeatSessions.issue(http, response, API_PATH, room.code, request.fleet(), secret);
        return view(room, request.fleet(), true);
    }

    record JoinRequest(String playerName, String fleet) {}

    @PostMapping("/{code}/join")
    @Transactional
    public VesperView join(@PathVariable String code, @RequestBody JoinRequest request, HttpServletRequest http,
                           HttpServletResponse response) {
        Room room = load(code);
        if (!"lobby".equals(room.status)) throw conflict("The war has begun. Look for free fleets with Rejoin.");
        if (VesperRules.fleet(String.valueOf(request.fleet())) < 0) throw badRequest("Choose a fleet.");
        if (find(room, request.fleet()) != null) throw conflict("That fleet is taken.");
        requireNoSeat(room, http);
        String secret = SeatSessions.newSecret();
        seat(room, request.fleet(), cleanName(request.playerName()), secret);
        save(room);
        SeatSessions.issue(http, response, API_PATH, room.code, request.fleet(), secret);
        return view(room, request.fleet(), isHost(room, http));
    }

    @PostMapping("/{code}/start")
    @Transactional
    public VesperView start(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        requireHost(room, http);
        if (!"lobby".equals(room.status)) throw conflict("The war has already begun.");
        if (room.seats.isEmpty()) throw conflict("Choose a fleet first.");
        begin(room);
        save(room);
        return view(room, seat, isHost(room, http));
    }

    private void begin(Room room) {
        room.status = "campaign";
        room.war = game.start();
        advance(room);
    }

    private static void seat(Room room, String fleet, String name, String secret) {
        Seat seat = new Seat();
        seat.id = fleet;
        seat.playerName = name;
        seat.playerTokenHash = SeatSessions.hash(secret);
        room.seats.add(seat);
    }

    // ------------------------------------------------------------------ orders

    /** Everything a player can order. One endpoint keeps validation in one place. */
    record OrderRequest(String kind, String fleet, Integer world, Integer card, Boolean gift, Boolean command,
                        String choice, Integer option) {}

    @PostMapping("/{code}/order")
    @Transactional
    public VesperView order(@PathVariable String code, @RequestBody OrderRequest request, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        if (!"campaign".equals(room.status)) throw conflict("over".equals(room.status) ? "The war is over." : "The war has not begun.");
        int side = side(seat);
        requireControl(room, seat);
        War war = room.war;
        if (war.side != side) throw conflict("Wait for your side's turn.");
        String kind = String.valueOf(request.kind());
        try {
            switch (kind) {
                case "doctrine" -> game.adopt(war, side, request.option() == null ? -1 : request.option());
                case "decide" -> game.decide(war, side, request.option() == null ? -1 : request.option());
                case "resolve" -> {
                    if (war.pending == null) throw conflict("That battle is already over.");
                    commanded(room, seat, FLEETS.get(war.pending.fleet).id());
                    game.resolve(war, String.valueOf(request.choice()));
                }
                case "duel" -> game.duel(war);
                default -> {
                    Fleet fleet = commanded(room, seat, request.fleet());
                    int world = request.world() == null ? -1 : request.world();
                    switch (kind) {
                        case "move" -> game.move(war, fleet, world);
                        case "attack" -> game.attack(war, fleet, world, request.card() == null ? -1 : request.card(),
                            Boolean.TRUE.equals(request.gift()), Boolean.TRUE.equals(request.command()));
                        case "muster" -> game.muster(war, fleet);
                        case "dig" -> game.dig(war, fleet);
                        case "stance" -> game.stance(war, fleet, String.valueOf(request.choice()));
                        default -> throw badRequest("Unknown order.");
                    }
                }
            }
        } catch (RuleException refused) {
            throw conflict(refused.getMessage());
        }
        if (war.winner >= 0) room.status = "over";
        advise(room);
        save(room);
        return view(room, seat, isHost(room, http));
    }

    /** This player has finished. The phase ends once every player on the side has. */
    @PostMapping("/{code}/end-turn")
    @Transactional
    public VesperView endTurn(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        if (!"campaign".equals(room.status)) throw conflict("The war is not under way.");
        requireControl(room, seat);
        if (room.war.side != side(seat)) throw conflict("Wait for your side's turn.");
        if (room.war.pending != null) throw conflict("Finish the battle in progress first.");
        room.ready.add(seat);
        if (room.ready.containsAll(players(room, room.war.side))) {
            endPhase(room);
            advance(room);
        }
        save(room);
        return view(room, seat, isHost(room, http));
    }

    private void endPhase(Room room) {
        var shown = new ArrayList<>(room.war.plans);
        game.endPhase(room.war);
        room.war.forecast = shown;
        room.ready.clear();
        if (room.war.winner >= 0) room.status = "over";
    }

    /** Works out the suggested orders once per change, rather than each time a player looks. */
    private void advise(Room room) {
        War war = room.war;
        war.hints = !"campaign".equals(room.status) || players(room, war.side).isEmpty() ? new ArrayList<>()
            : ai.advise(war, war.side, players(room, 1 - war.side).isEmpty());
    }

    private void advance(Room room) {
        playOn(room);
        advise(room);
    }

    /** Plays every AI phase up to the next one a person commands. */
    private void playOn(Room room) {
        War war = room.war;
        for (int guard = 0; guard < ROUNDS * 2 && war.winner < 0; guard++) {
            if (!players(room, war.side).isEmpty()) {
                // The other side's plans are intercepted only when no person is making them.
                if (players(room, 1 - war.side).isEmpty() && war.plans.isEmpty()) {
                    war.plans = new ArrayList<>(ai.plan(war, 1 - war.side, room.difficulty));
                }
                return;
            }
            if (players(room, 1 - war.side).isEmpty()) return;   // nobody is left to play
            playAi(room, war.side);
        }
        if (war.winner >= 0) room.status = "over";
    }

    private void playAi(Room room, int side) {
        War war = room.war;
        List<VesperState.Order> plans = war.forecast.isEmpty() ? ai.plan(war, side, room.difficulty) : new ArrayList<>(war.forecast);
        war.forecast.clear();
        ai.play(war, side, plans, room.difficulty);
        if (war.winner < 0) endPhase(room);
    }

    /** The people now commanding a side. A player who left, or missed too many phases, is not counted. */
    static List<String> players(Room room, int side) {
        return room.seats.stream().filter(s -> s.playerTokenHash != null && side(s.id) == side
            && !room.clock.covered.contains(s.id)).map(s -> s.id).toList();
    }

    static int side(String seat) {
        int fleet = VesperRules.fleet(seat);
        if (fleet < 0) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This device does not hold a fleet in this war.");
        return FLEETS.get(fleet).side();
    }

    /** A player's own Fleet, or one on their side that no other active player commands. */
    private static Fleet commanded(Room room, String seat, String id) {
        int fleet = VesperRules.fleet(String.valueOf(id));
        if (fleet < 0) throw badRequest("Choose a fleet.");
        if (FLEETS.get(fleet).side() != side(seat)) throw conflict("That fleet is not on your side.");
        if (!id.equals(seat) && players(room, side(seat)).contains(id)) {
            throw conflict(FLEETS.get(fleet).name() + " answer to another commander.");
        }
        return room.war.fleets.get(fleet);
    }

    private static void requireControl(Room room, String seat) {
        side(seat);
        if (room.clock.paused) throw conflict("The war is paused.");
        if (room.clock.covered.contains(seat)) throw conflict("A stand-in commands your fleet. Use Seat to take it back.");
        if (room.ready.contains(seat)) throw conflict("You have finished this turn.");
    }

    // ------------------------------------------------------------------ the clock

    private boolean syncClock(Room room) {
        if (!"campaign".equals(room.status)) return false;
        room.clock.team = new HashSet<>(players(room, room.war.side));
        return room.clock.sync(room.war.round, SIDES.get(room.war.side).toLowerCase(Locale.ROOT), System.currentTimeMillis());
    }

    private void schedule(Room room) {
        if (!"campaign".equals(room.status) || room.clock.paused || room.clock.deadline == 0) {
            scheduler.deadline(room.code, 0, null);
            return;
        }
        int round = room.clock.round;
        String side = room.clock.active;
        long due = room.clock.deadline;
        scheduler.deadline(room.code, due, code -> timeout(code, round, side, due));
    }

    /** Time is up: the AI gives the orders still missing. Three misses in a row hand a seat to it until the player returns. */
    void timeout(String code, int round, String side, long due) {
        transactions.executeWithoutResult(status -> {
            Room room = load(code);
            if (!"campaign".equals(room.status) || !room.clock.expired(round, side, due, System.currentTimeMillis())) return;
            War war = room.war;
            for (String seat : players(room, war.side)) {
                if (room.ready.contains(seat)) {
                    room.clock.misses.remove(seat);
                    continue;
                }
                room.events.add(fleetName(seat) + " ran out of time.");
                if (room.clock.misses.merge(seat, 1, Integer::sum) >= TurnClock.MISSES) {
                    room.clock.covered.add(seat);
                    room.access.alert(seat, "cover");
                }
            }
            if (war.pending != null) game.resolve(war, VesperAi.decision(war, war.pending));
            if (war.winner < 0) {
                ai.play(war, war.side, ai.plan(war, war.side, room.difficulty), room.difficulty);
                if (war.winner < 0) endPhase(room);
            }
            if (war.winner >= 0) room.status = "over";
            else advance(room);
            save(room);
        });
    }

    @PostMapping("/{code}/clock")
    @Transactional
    public TurnClock.View configure(@PathVariable String code, @RequestBody TurnClock.Settings settings, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        // The creator plays a Fleet, so their own seat may change the host's settings.
        String as = settings.action() == null && isHost(room, http) ? SeatSessions.HOST_SEAT : seat;
        room.clock.configure(room.status, as, settings, room.events);
        if ("campaign".equals(room.status)) {
            room.ready.retainAll(players(room, room.war.side));
            List<String> left = players(room, room.war.side);
            if ("leave".equals(settings.action()) && room.war.pending == null && !left.isEmpty() && room.ready.containsAll(left)) endPhase(room);
            if (room.war.pending != null && players(room, room.war.side).isEmpty()) {
                game.resolve(room.war, VesperAi.decision(room.war, room.war.pending));
                if (room.war.winner >= 0) room.status = "over";
            }
            if ("campaign".equals(room.status)) advance(room);
        }
        save(room);
        return room.clock.view(seat);
    }

    // ------------------------------------------------------------------ seats

    record Recovery(String recovery, String seat, String name) {}

    @PostMapping("/{code}/recovery")
    @Transactional
    public Map<String, String> issueCode(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        String recovery = room.access.issue(authenticate(room, http));
        save(room);
        return Map.of("recovery", recovery);
    }

    @PostMapping("/{code}/recover")
    @Transactional
    public Map<String, String> recover(@PathVariable String code, @RequestBody Recovery body, HttpServletRequest http,
                                       HttpServletResponse response) {
        Room room = load(code);
        String seat = room.access.recover(body.recovery());
        room.access.subscriptions.remove(seat);
        String secret = SeatSessions.newSecret();
        if (SeatSessions.HOST_SEAT.equals(seat)) room.hostTokenHash = SeatSessions.hash(secret);
        else {
            Seat own = find(room, seat);
            if (own == null || own.playerTokenHash == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Check your recovery code.");
            own.playerTokenHash = SeatSessions.hash(secret);
        }
        save(room);
        SeatSessions.issue(http, response, API_PATH, room.code, seat, secret);
        return Map.of("seat", seat);
    }

    @GetMapping("/{code}/open")
    @Transactional(readOnly = true)
    public List<String> openSeats(@PathVariable String code) {
        Room room = load(code);
        if (!room.clock.joining || !"campaign".equals(room.status)) return List.of();
        return FLEETS.stream().filter(def -> room.war.fleets.get(VesperRules.fleet(def.id())).units > 0
            && (find(room, def.id()) == null || room.clock.left.contains(def.id()))).map(FleetDef::id).toList();
    }

    @PostMapping("/{code}/claim")
    @Transactional
    public Map<String, String> claim(@PathVariable String code, @RequestBody Recovery body, HttpServletRequest http,
                                     HttpServletResponse response) {
        Room room = load(code);
        requireNoSeat(room, http);
        if (!openSeats(code).contains(body.seat())) throw conflict("That seat is unavailable.");
        String name = cleanName(body.name()), secret = SeatSessions.newSecret();
        room.seats.removeIf(s -> s.id.equals(body.seat()));
        seat(room, body.seat(), name, secret);
        room.clock.left.remove(body.seat());
        room.clock.covered.remove(body.seat());
        room.clock.misses.remove(body.seat());
        room.access.subscriptions.remove(body.seat());
        // A person now makes these plans, so the intercepted ones no longer hold.
        if (side(body.seat()) != room.war.side) {
            room.war.plans.clear();
            room.war.forecast.clear();
        }
        String fresh = room.access.issue(body.seat());
        room.events.add(name + " took command: " + fleetName(body.seat()) + ".");
        save(room);
        SeatSessions.issue(http, response, API_PATH, room.code, body.seat(), secret);
        return Map.of("seat", body.seat(), "recovery", fresh);
    }

    @PostMapping("/{code}/release")
    @Transactional
    public void release(@PathVariable String code, @RequestBody Recovery body, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        requireHost(room, http);
        if (body.seat() == null || body.seat().equals(seat)) throw conflict("Choose another player.");
        if (!room.seats.removeIf(s -> s.id.equals(body.seat()))) throw conflict("Choose a human player.");
        room.clock.covered.remove(body.seat());
        room.clock.left.remove(body.seat());
        room.access.hashes.remove(body.seat());
        room.access.subscriptions.remove(body.seat());
        room.ready.remove(body.seat());
        if ("campaign".equals(room.status)) {
            room.events.add("The host released a fleet: " + fleetName(body.seat()) + ".");
            if (room.war.pending == null || !players(room, room.war.side).isEmpty()) advance(room);
        }
        save(room);
    }

    @DeleteMapping("/{code}/session")
    public void leave(@PathVariable String code, HttpServletRequest http, HttpServletResponse response) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null || seat.isEmpty()) throw badRequest("Name the seat to forget.");
        SeatSessions.clear(http, response, API_PATH, code.toUpperCase(Locale.ROOT), seat);
    }

    private static Seat find(Room room, String id) {
        return room.seats.stream().filter(s -> s.id.equals(id)).findFirst().orElse(null);
    }

    private static void requireNoSeat(Room room, HttpServletRequest http) {
        // One browser, one side: a second seat on the enemy side would show both hands.
        if (room.seats.stream().anyMatch(s -> SeatSessions.matches(SeatSessions.cookieSecret(http, s.id), s.playerTokenHash))) {
            throw conflict("This browser already holds a seat.");
        }
    }

    static String authenticate(Room room, HttpServletRequest http) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null) return null;
        Seat own = find(room, seat);
        String expected = SeatSessions.HOST_SEAT.equals(seat) ? room.hostTokenHash : own == null ? null : own.playerTokenHash;
        if (!SeatSessions.matches(SeatSessions.cookieSecret(http, seat), expected)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This device does not hold that seat. Rejoin from the device you joined with.");
        }
        return seat;
    }

    private static boolean isHost(Room room, HttpServletRequest http) {
        return SeatSessions.matches(SeatSessions.cookieSecret(http, SeatSessions.HOST_SEAT), room.hostTokenHash);
    }

    private static void requireHost(Room room, HttpServletRequest http) {
        if (authenticate(room, http) == null || !isHost(room, http)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can do that.");
        }
    }

    private static String fleetName(String seat) { return FLEETS.get(VesperRules.fleet(seat)).name(); }

    // ------------------------------------------------------------------ alerts

    @GetMapping("/{code}/push")
    public Map<String, Object> pushInfo(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var sub = room.access.subscriptions.get(seat);
        return Map.of("key", push.key(), "types", sub == null ? List.of() : sub.types());
    }

    @PostMapping("/{code}/push")
    @Transactional
    public void subscribe(@PathVariable String code, HttpServletRequest http, @RequestBody GamePush.Subscription sub) {
        Room room = load(code);
        String seat = authenticate(room, http);
        if (seat == null || push.key().isBlank()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (sub.types() != null && sub.types().isEmpty()) room.access.subscriptions.remove(seat);
        else if (GamePush.valid(sub)) room.access.subscriptions.put(seat, sub);
        else throw badRequest("Invalid subscription.");
        save(room);
    }

    private static GamePush.State pushState(Room room) {
        if ("campaign".equals(room.status)) room.clock.team = new HashSet<>(players(room, room.war.side));
        return new GamePush.State(room.access, room.clock, "over".equals(room.status));
    }

    // ------------------------------------------------------------------ reading and saving

    @GetMapping("/{code}")
    @Transactional
    public VesperView get(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        String seat = authenticate(room, http);
        if (seat == null && !"lobby".equals(room.status)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A seat on this device is required.");
        push.presence(room.code, seat, http.getHeader("X-Visible"));
        if (syncClock(room)) save(room);
        else schedule(room);
        return view(room, seat, isHost(room, http));
    }

    private Room load(String code) {
        GameSession session = games.findById(code.toUpperCase(Locale.ROOT))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Game code not found."));
        if (!GameSession.VESPER_WAR.equals(session.getGameType())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That code is for a game of " + session.campaignName() + ".");
        }
        try {
            return json.readValue(session.getState(), Room.class);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not read the saved game.", error);
        }
    }

    private void save(Room room) {
        boolean changed = syncClock(room);
        push.saved(room.code, "vesper", pushState(room), changed, () -> pushState(load(room.code)),
            (id, sub) -> transactions.executeWithoutResult(tx -> {
                Room fresh = load(room.code);
                if (fresh.access.subscriptions.remove(id, sub)) save(fresh);
            }));
        if (room.events.size() > 200) room.events = new ArrayList<>(room.events.subList(room.events.size() - 100, room.events.size()));
        try {
            games.save(new GameSession(room.code, json.writeValueAsString(room), GameSession.VESPER_WAR));
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save the game.", error);
        }
        schedule(room);
    }

    VesperView view(Room room, String seat, boolean host) {
        int fleet = seat == null ? -1 : VesperRules.fleet(seat);
        return VesperView.of(room, fleet < 0 ? null : seat, fleet < 0 ? -1 : FLEETS.get(fleet).side(), host);
    }

    private String generateCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder code = new StringBuilder();
            for (int i = 0; i < 6; i++) code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            if (!games.existsById(code.toString())) return code.toString();
        }
        throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not generate a game code.");
    }

    private static String cleanName(String name) {
        if (name == null || name.isBlank()) throw badRequest("Enter a player name.");
        String clean = name.trim();
        if (clean.length() > 30) throw badRequest("Player names must be 30 characters or fewer.");
        return clean;
    }

    private static ResponseStatusException badRequest(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }

    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }

    // ------------------------------------------------------------------ table talk

    record ChatRequest(String text) {}
    record VoiceJoinRequest(Boolean muted) {}
    record VoiceSignalRequest(String to, String kind, String data) {}

    @GetMapping("/{code}/chat")
    public List<ChatService.MessageView> chatMessages(@PathVariable String code, HttpServletRequest http, @RequestParam(required = false) Long since) {
        Room room = load(code);
        speaker(room, http);
        return chat.messages(room.code, room.chatMode, since);
    }

    @PostMapping("/{code}/chat")
    public ChatService.MessageView sendChat(@PathVariable String code, HttpServletRequest http, @RequestBody ChatRequest request) {
        Room room = load(code);
        return chat.send(room.code, room.chatMode, speaker(room, http), request.text());
    }

    @PostMapping("/{code}/voice/join")
    public ChatService.VoiceView joinVoice(@PathVariable String code, HttpServletRequest http, @RequestBody VoiceJoinRequest request) {
        Room room = load(code);
        return chat.joinVoice(room.code, room.chatMode, speaker(room, http), Boolean.TRUE.equals(request.muted()));
    }

    @PostMapping("/{code}/voice/leave")
    public void leaveVoice(@PathVariable String code, HttpServletRequest http) {
        Room room = load(code);
        chat.leaveVoice(room.code, speaker(room, http).seat());
    }

    @PostMapping("/{code}/voice/signal")
    public void voiceSignal(@PathVariable String code, HttpServletRequest http, @RequestBody VoiceSignalRequest request) {
        Room room = load(code);
        chat.signal(room.code, room.chatMode, speaker(room, http).seat(), request.to(), request.kind(), request.data());
    }

    @GetMapping("/{code}/voice")
    public ChatService.VoiceView pollVoice(@PathVariable String code, HttpServletRequest http, @RequestParam(defaultValue = "0") long since) {
        Room room = load(code);
        return chat.pollVoice(room.code, room.chatMode, speaker(room, http).seat(), since);
    }

    private ChatService.Speaker speaker(Room room, HttpServletRequest http) {
        String seat = authenticate(room, http);
        Seat own = seat == null ? null : find(room, seat);
        if (own == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Take a seat to join the conversation.");
        return new ChatService.Speaker(seat, own.playerName + " · " + fleetName(seat), seat);
    }
}
