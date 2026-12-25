package org.wargames;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonProcessingException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.function.BooleanSupplier;
import java.util.function.IntSupplier;
import org.wargames.model.Campaign;
import org.wargames.model.GameSession;
import org.wargames.model.Place;
import org.wargames.model.TerrainRegion;
import org.wargames.repository.CampaignRepository;
import org.wargames.repository.GameSessionRepository;
import org.wargames.repository.PlaceRepository;
import org.wargames.repository.TerrainRegionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/games")
public class GameSessionController implements PartyTable {
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 6;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final List<Party> ROSTER = List.of(
        new Party("frodo", "Frodo", "Free Peoples", "Hobbits", 2, "Hobbiton", true, 14),
        new Party("theoden", "Théoden", "Free Peoples", "Riders of Rohan", 3, "Edoras", false, 12),
        new Party("aragorn", "Aragorn", "Free Peoples", "Fellowship", 4, "Rivendell", false, 12),
        new Party("khamul", "Khamûl", "Sauron's Forces", "Easterlings", 2, "Rhûn", false, 12),
        new Party("saruman", "Saruman", "Sauron's Forces", "Uruk-hai", 3, "Isengard", false, 12),
        new Party("sauron", "Sauron", "Sauron's Forces", "Orcs", 4, "Barad-dûr", false, 12)
    );
    /** The optional 8-player expansion: one more party, and its home stronghold, per side. */
    private static final List<Party> EXPANSION_ROSTER = List.of(
        new Party("elves", "Galadriel", "Free Peoples", "Elves", 3, "Lothlórien", false, 12),
        new Party("witchking", "Witch-king", "Sauron's Forces", "Ringwraiths", 3, "Minas Morgul", false, 12)
    );
    private static final List<Objective> OBJECTIVES = List.of(
        new Objective("shire", "The Shire", "Hobbiton", "Free Peoples", 1),
        new Objective("rohan", "Rohan", "Edoras", "Free Peoples", 2),
        new Objective("gondor", "Gondor", "Minas Tirith", "Free Peoples", 3),
        new Objective("rhun", "Rhûn", "Rhûn", "Sauron's Forces", 1),
        new Objective("mordor", "Mordor", "Barad-dûr", "Sauron's Forces", 3),
        new Objective("isengard", "Isengard", "Isengard", "Sauron's Forces", 2)
    );
    private static final List<Objective> EXPANSION_OBJECTIVES = List.of(
        new Objective("lorien", "Lothlórien", "Lothlórien", "Free Peoples", 2),
        new Objective("morgul", "Minas Morgul", "Minas Morgul", "Sauron's Forces", 2)
    );
    /** Leaders a player may choose to represent their party; the first is the default. */
    private static final Map<String, List<String>> REPRESENTATIVES = Map.of(
        "frodo", List.of("Frodo", "Sam", "Merry", "Pippin"),
        "theoden", List.of("Théoden", "Éowyn", "Éomer"),
        "aragorn", List.of("Aragorn", "Gandalf", "Gimli"),
        "elves", List.of("Galadriel", "Legolas", "Arwen")
    );
    private final GameSessionRepository games;
    private final CampaignRepository campaigns;
    private final PlaceRepository places;
    private final TerrainRegionRepository terrainRegions;
    private final ObjectMapper objectMapper;
    private final ChatService chat;
    private final BotScheduler bots;
    private final TransactionTemplate transactions;
    private final ChronicleAi chronicleAi;
    private final WarAi warAi;

    /** The Ring's burden: the track tops out here, and the Eye wakes at these marks. */
    static final int BURDEN_MAX = 12;
    static final int EYE_GLANCES = 6;
    static final int EYE_STIRS = 9;

    public GameSessionController(GameSessionRepository games, CampaignRepository campaigns,
                                 PlaceRepository places, TerrainRegionRepository terrainRegions,
                                 ObjectMapper objectMapper, ChatService chat, BotScheduler bots,
                                 PlatformTransactionManager transactionManager, ChronicleAi chronicleAi,
                                 WarAi warAi) {
        this.games = games;
        this.campaigns = campaigns;
        this.places = places;
        this.terrainRegions = terrainRegions;
        this.objectMapper = objectMapper;
        this.chat = chat;
        this.bots = bots;
        this.transactions = new TransactionTemplate(transactionManager);
        this.chronicleAi = chronicleAi;
        this.warAi = warAi;
    }

    // ------------------------------------------------------------------ the party's next game (PartyController)

    @Override public String kind() { return "games"; }

    @Override
    public Table table(String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        Map<String, String> players = new java.util.LinkedHashMap<>();
        for (Party party : room.parties) {
            if (party.playerTokenHash != null && party.bot == null && !room.clock.left.contains(party.id)) players.put(party.id, party.playerName);
        }
        return new Table(room.code, room.access, room.winner != null ? OVER : room.status, authenticate(room, http),
            SeatSessions.matches(SeatSessions.cookieSecret(http, SeatSessions.HOST_SEAT), room.hostTokenHash), room.hostName,
            players, room.chatMode, room.clock.minutes, () -> save(room));
    }

    @Override
    public Table openFor(String hostName, Table from, boolean revised, int players, HttpServletRequest http, HttpServletResponse response) {
        String code = createGame(new CreateGameRequest(hostName, null, players, from.chatMode(), revised), http, response).code();
        Room room = loadRoom(code);
        room.clock.minutes = from.minutes();
        return new Table(code, room.access, LOBBY, null, true, hostName, Map.of(), room.chatMode, room.clock.minutes, () -> save(room));
    }

    @PostMapping
    @Transactional
    public GameView createGame(@RequestBody CreateGameRequest request, HttpServletRequest http,
                               HttpServletResponse response) {
        String playerName = cleanName(request.playerName());
        double mapWidthMiles = request.mapWidthMiles() == null ? 1200 : request.mapWidthMiles();
        int players = request.players() == null ? 6 : request.players();
        if (players != 6 && players != 8) throw badRequest("Choose 6 or 8 players.");
        if (mapWidthMiles < 300 || mapWidthMiles > 3000) {
            throw badRequest("Map width must be between 300 and 3,000 miles.");
        }

        Campaign campaign = campaigns.findBySlug("middle-earth")
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                "The Middle-earth map is not available."));
        List<Place> mapPlaces = places.findByCampaign_Id(campaign.getId()).stream()
            .filter(place -> "middle-earth".equals(place.getMapLayer()))
            .toList();

        String code = generateCode();
        Room room = new Room();
        room.code = code;
        room.status = "lobby";
        room.rulesVersion = request.signals() ? 2 : 1;
        room.riskBattles = true;
        room.clock.minutes = TurnClock.DEFAULT_MINUTES;
        String hostSecret = SeatSessions.newSecret();
        room.hostTokenHash = SeatSessions.hash(hostSecret);
        room.hostName = playerName;
        room.mapWidthMiles = mapWidthMiles;
        room.chatMode = ChatService.mode(request.chatMode());
        room.ringHolder = "frodo";
        room.createdAt = Instant.now().toString();
        for (Party template : roster(players)) {
            Place place = findPlace(mapPlaces, template.startingPlace);
            Party party = template.copyAt(place.getX(), place.getY());
            room.parties.add(party);
        }
        for (Objective template : objectives(players)) {
            Place place = findPlace(mapPlaces, template.placeName);
            room.objectives.add(template.copyAt(place.getX(), place.getY()));
        }
        useReplenishing(room);
        room.armyGrowth = true;
        // Only new lobbies get the adjusted escort and pace. Never rewrite a saved company.
        Party bearer = party(room, "frodo");
        if (!request.signals()) bearer.units = bearer.initialUnits = 3;
        bearer.movementMax = !request.signals() && players == 6 ? 11 : 13;
        bearer.movementRemaining = bearer.movementMax;
        Place mountDoom = findPlace(mapPlaces, "Mount Doom");
        room.mountDoomX = mountDoom.getX();
        room.mountDoomY = mountDoom.getY();
        for (Place place : mapPlaces) {
            if (place.getX() == null || place.getY() == null) continue;
            room.landmarks.add(new Landmark(place.getName(), place.getX(), place.getY(),
                place.getTier() == null ? 1 : place.getTier()));
        }
        room.events.add("The lobby is open. " + players + " parties await their commanders.");
        save(room);
        SeatSessions.issue(http, response, room.code, SeatSessions.HOST_SEAT, hostSecret);
        return view(room, SeatSessions.HOST_SEAT);
    }

    @org.springframework.beans.factory.annotation.Autowired
    private GamePush push;

    @GetMapping("/{code}/push")
    public java.util.Map<String,Object> pushInfo(@PathVariable String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        String seat = authenticate(room,http);
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var sub = room.access.subscriptions.get(seat);
        return java.util.Map.of("key",push.key(),"types",sub == null ? List.of() : sub.types());
    }

    @PostMapping("/{code}/push")
    @Transactional
    public void subscribe(@PathVariable String code, HttpServletRequest http, @RequestBody GamePush.Subscription sub) {
        Room room = loadRoom(code);
        String seat = authenticate(room,http);
        if (seat == null || push.key().isBlank()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (sub.types() != null && sub.types().isEmpty()) room.access.subscriptions.remove(seat);
        else if (GamePush.valid(sub)) room.access.subscriptions.put(seat,sub);
        else throw badRequest("Invalid subscription.");
        save(room);
    }

    private GamePush.State pushState(Room room) {
        return new GamePush.State(room.access,room.clock,room.winner != null);
    }

    @PostMapping("/{code}/clock")
    @Transactional
    public TurnClock.View configure(@PathVariable String code, @RequestBody TurnClock.Settings settings,
                                    HttpServletRequest http) {
        Room room = loadRoom(code);
        String seat = authenticate(room, http);
        room.clock.configure(room.status, seat, settings, room.events);
        save(room);
        return room.clock.view(seat);
    }

    @PostMapping("/{code}/recovery")
    @Transactional
    public java.util.Map<String,String> issueCode(@PathVariable String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        String recovery = room.access.issue(authenticate(room, http));
        save(room);
        return java.util.Map.of("recovery", recovery);
    }

    record Recovery(String recovery, String seat, String name) {}

    @PostMapping("/{code}/recover")
    @Transactional
    public java.util.Map<String,String> recover(@PathVariable String code, @RequestBody Recovery body,
            HttpServletRequest http, HttpServletResponse response) {
        Room room = loadRoom(code);
        String seat = room.access.recover(body.recovery());
        room.access.subscriptions.remove(seat);
        String secret = SeatSessions.newSecret();
        if ("host".equals(seat)) room.hostTokenHash = SeatSessions.hash(secret);
        else {
            Party player = room.parties.stream().filter(h -> h.id.equals(seat)).findFirst().orElseThrow();
            player.playerTokenHash = SeatSessions.hash(secret);
        }
        save(room);
        SeatSessions.issue(http, response, room.code, seat, secret);
        return java.util.Map.of("seat", seat);
    }

    @GetMapping("/{code}/open")
    @Transactional(readOnly = true)
    public List<String> openSeats(@PathVariable String code) {
        Room room = loadRoom(code);
        if (!room.clock.joining || !("campaign".equals(room.status) && room.winner == null)) return List.of();
        return room.parties.stream().filter(h -> h.alive && (h.bot != null || room.clock.left.contains(h.id)))
            .map(h -> h.id).toList();
    }

    @PostMapping("/{code}/claim")
    @Transactional
    public java.util.Map<String,String> claim(@PathVariable String code, @RequestBody Recovery body,
            HttpServletRequest http, HttpServletResponse response) {
        Room room = loadRoom(code);
        if (SeatSessions.matches(SeatSessions.cookieSecret(http, "host"), room.hostTokenHash)
            || room.parties.stream().anyMatch(h -> SeatSessions.matches(SeatSessions.cookieSecret(http,h.id), h.playerTokenHash)))
            throw conflict("This browser already holds a seat.");
        if (!openSeats(code).contains(body.seat())) throw conflict("That seat is unavailable.");
        Party player = room.parties.stream().filter(h -> h.id.equals(body.seat())).findFirst().orElseThrow();
        String secret = SeatSessions.newSecret();
        player.playerTokenHash = SeatSessions.hash(secret);
        player.playerName = cleanName(body.name());
        player.bot = null;
        room.clock.claim(player.id);
        room.access.subscriptions.remove(player.id);
        room.access.stops.remove(player.id);
        String fresh = room.access.issue(player.id);
        room.events.add(player.playerName + " took over " + player.name + ".");
        save(room);
        SeatSessions.issue(http, response, room.code, player.id, secret);
        return java.util.Map.of("seat", player.id, "recovery", fresh);
    }

    @PostMapping("/{code}/release")
    @Transactional
    public void release(@PathVariable String code, @RequestBody Recovery body, HttpServletRequest http) {
        Room room = loadRoom(code);
        if (!"host".equals(authenticate(room, http))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        Party player = room.parties.stream().filter(h -> h.id.equals(body.seat()) && h.playerTokenHash != null)
            .findFirst().orElseThrow(() -> conflict("Choose a human player."));
        player.playerTokenHash = null;
        player.playerName = null;
        if ("campaign".equals(room.status)) {
            player.bot = TurnClock.HARD;
            room.clock.claim(player.id);
            room.events.add("The host released " + player.name + " to a bot.");
        }
        room.access.hashes.remove(player.id);
        room.access.subscriptions.remove(player.id);
        save(room);
    }

    @GetMapping("/{code}")
    @Transactional
    public GameView getGame(@PathVariable String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        String seat = authenticate(room, http);
        if (seat == null && !"lobby".equals(room.status)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A seat on this device is required.");
        }
        push.presence(room.code,seat,http.getHeader("X-Visible"));
        if (syncClock(room)) save(room);
        else scheduleBots(room);
        return view(room, seat);
    }

    /**
     * Converts a seat code saved by an older client (in localStorage) into this device's
     * HttpOnly cookie. The client deletes its stored copy afterwards.
     */
    @PostMapping("/{code}/session")
    @Transactional
    public GameView claimLegacySession(@PathVariable String code,
                                       @RequestHeader(name = "X-Game-Token", required = false) String legacyToken,
                                       HttpServletRequest http, HttpServletResponse response) {
        Room room = loadRoom(code);
        String seat = null;
        if (SeatSessions.matches(legacyToken, room.hostTokenHash)) seat = SeatSessions.HOST_SEAT;
        for (Party party : room.parties) {
            if (SeatSessions.matches(legacyToken, party.playerTokenHash)) seat = party.id;
        }
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "That saved seat is no longer valid.");
        save(room);
        SeatSessions.issue(http, response, room.code, seat, legacyToken);
        return view(room, seat);
    }

    /** Forgets this device's seat cookie. The seat itself stays assigned in the game. */
    @DeleteMapping("/{code}/session")
    public void leaveSession(@PathVariable String code, HttpServletRequest http, HttpServletResponse response) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null || seat.isEmpty()) throw badRequest("Name the seat to forget.");
        SeatSessions.clear(http, response, code.toUpperCase(Locale.ROOT), seat);
    }

    @PostMapping("/{code}/join")
    @Transactional
    public GameView joinGame(@PathVariable String code, @RequestBody JoinGameRequest request,
                             HttpServletRequest http, HttpServletResponse response) {
        Room room = loadRoom(code);
        if (!"lobby".equals(room.status)) throw conflict("This campaign has already started.");
        Party party = party(room, request.characterId());
        if (seatTaken(party)) throw conflict("That character's seat is already taken.");
        String playerName = cleanName(request.playerName());
        chooseRepresentative(party, request.representative());
        party.playerName = playerName;
        String secret = SeatSessions.newSecret();
        party.playerTokenHash = SeatSessions.hash(secret);
        room.events.add(party.playerName + " joined as " + party.name + ".");
        save(room);
        SeatSessions.issue(http, response, room.code, party.id, secret);
        return view(room, party.id);
    }

    /**
     * Host only, in the lobby: a bot takes a seat ({@code characterId}), or every open seat when
     * none is named. {@code difficulty} is "easy", "hard" or "ai".
     */
    @PostMapping("/{code}/bots")
    @Transactional
    public GameView addBots(@PathVariable String code, HttpServletRequest http, @RequestBody BotRequest request) {
        Room room = loadRoom(code);
        String seat = authenticate(room, http);
        if (!SeatSessions.HOST_SEAT.equals(seat)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can add bots.");
        }
        if (!"lobby".equals(room.status)) throw conflict("Bots can only join before the campaign starts.");
        String level = botLevel(request.difficulty());
        if (WarBot.AI.equals(level) && !warAi.enabled()) throw conflict("AI bots need a GEMINI_API_KEY on the server.");
        List<Party> targets = request.characterId() == null || request.characterId().isBlank()
            ? room.parties.stream().filter(party -> !seatTaken(party)).toList()
            : List.of(party(room, request.characterId()));
        if (targets.isEmpty()) throw conflict("Every seat is already taken.");
        for (Party party : targets) {
            if (seatTaken(party)) throw conflict(party.name + "'s seat is already taken.");
            if (targets.size() == 1) chooseRepresentative(party, request.representative());
            party.bot = level;
            party.playerName = WarBot.AI.equals(level) ? "Bot (AI)" : WarBot.HARD.equals(level) ? "Bot (hard)" : "Bot (easy)";
            room.events.add((WarBot.EASY.equals(level) ? "An easy" : WarBot.AI.equals(level) ? "An AI" : "A hard") + " bot joined as " + party.name + ".");
        }
        save(room);
        return view(room, seat);
    }

    /** Host only, in the lobby: frees a bot's seat for a player. */
    @DeleteMapping("/{code}/bots/{characterId}")
    @Transactional
    public GameView removeBot(@PathVariable String code, @PathVariable String characterId, HttpServletRequest http) {
        Room room = loadRoom(code);
        String seat = authenticate(room, http);
        if (!SeatSessions.HOST_SEAT.equals(seat)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can remove bots.");
        }
        if (!"lobby".equals(room.status)) throw conflict("Bots can only leave before the campaign starts.");
        Party party = party(room, characterId);
        if (party.bot == null) throw conflict(party.name + " is not a bot.");
        party.bot = null;
        party.playerName = null;
        room.events.add(party.name + "'s bot left; the seat is open.");
        save(room);
        return view(room, seat);
    }

    static boolean seatTaken(Party party) {
        return party.playerTokenHash != null || party.bot != null;
    }

    private static String botLevel(String difficulty) {
        if (difficulty == null || WarBot.EASY.equalsIgnoreCase(difficulty)) return WarBot.EASY;
        if (WarBot.HARD.equalsIgnoreCase(difficulty)) return WarBot.HARD;
        if (WarBot.AI.equalsIgnoreCase(difficulty)) return WarBot.AI;
        throw badRequest("Bot difficulty must be easy, hard or ai.");
    }

    @PostMapping("/{code}/start")
    @Transactional
    public GameView startGame(@PathVariable String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        String seat = authenticate(room, http);
        requireHost(seat);
        if (!"lobby".equals(room.status)) throw conflict("The campaign has already started.");
        if (room.parties.stream().anyMatch(party -> !seatTaken(party))) {
            throw conflict("Every character seat must be filled before starting.");
        }
        room.status = "campaign";
        room.round = 1;
        room.freePeoplesFirst = true;
        room.chronicledThrough = 0;
        for (Party party : room.parties) {
            party.movementMax += Heroes.movementBonus(party);
            party.movementRemaining = party.movementMax;
        }
        room.turnOrderIds = room.parties.stream().map(party -> party.id).collect(
            java.util.stream.Collectors.toCollection(ArrayList::new));
        Collections.shuffle(room.turnOrderIds, RANDOM);
        room.turnIndex = 0;
        room.events.add("Turn order: " + String.join(", ", room.turnOrderIds.stream()
            .map(id -> party(room, id).name).toList()) + ".");
        room.events.add("Campaign begins — all " + room.parties.size()
            + " parties and armies are at their starting locations.");
        onTurnStart(room);
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/movement-preview")
    @Transactional(readOnly = true)
    public MovementPreviewView movementPreview(@PathVariable String code,
                                               HttpServletRequest http,
                                               @RequestBody MoveRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        Party mover = activeParty(room, seat, request.characterId());
        validateDestination(request.x(), request.y());
        double[] target = snap(room, mover, request.x(), request.y());
        List<TerrainRegion> regions = regions();
        double[] end = wildLeg(room,mover,target,regions);
        MovementPathCalculator.Result result = calculateMove(room, mover, end[0], end[1], regions);
        List<WayOptionView> ways = new ArrayList<>();
        ways.add(new WayOptionView(WILDS, "Wilds", end[0], end[1], result.miles(), result.movementPoints(),
            mover.movementRemaining - result.movementPoints(), result.riverCrossings(), Arrays.equals(end,target),
            segmentViews(result.segments()), List.of(new double[] {mover.x, mover.y}, end),
            List.of(new double[] {mover.x, mover.y}, target)));
        for (TravelNetwork.Kind kind : TravelNetwork.Kind.values()) {
            TravelNetwork.Journey journey = journey(room, mover, target, kind, regions);
            if (journey != null) ways.add(new WayOptionView(kind.key(), journey.name(), journey.end()[0], journey.end()[1],
                journey.miles(), journey.movementPoints(), mover.movementRemaining - journey.movementPoints(), 0,
                journey.complete(), segmentViews(journey.segments()), journey.path(), journey.wholePath()));
        }
        return new MovementPreviewView(target[0], target[1], result.miles(), result.movementPoints(),
            mover.movementRemaining - result.movementPoints(), result.riverCrossings(),
            result.destinationTerrain(), segmentViews(result.segments()), ways);
    }

    // Only the party's movement budget and terrain determine where the march stops.
    // Never snap an intermediate point toward another party.
    static double[] wildLeg(Room room, Party mover, double[] target, List<TerrainRegion> regions) {
        if (room.rulesVersion < 2 || calculateMove(room,mover,target[0],target[1],regions).movementPoints()
            <= mover.movementRemaining + 0.0001) return target;
        double lo = 0, hi = 1;
        double[] end = {mover.x,mover.y};
        for (int i = 0; i < 14; i++) {
            double t = (lo + hi) / 2;
            double x = mover.x + t * (target[0]-mover.x);
            double y = mover.y + t * (target[1]-mover.y);
            if (calculateMove(room,mover,x,y,regions).movementPoints() <= mover.movementRemaining) {
                end = new double[]{x,y};
                lo = t;
            } else hi = t;
        }
        return end;
    }

    private static List<MovementSegmentView> segmentViews(List<MovementPathCalculator.Segment> segments) {
        return segments.stream().map(segment -> new MovementSegmentView(segment.terrain(), segment.miles(),
            segment.movementPoints())).toList();
    }

    @PostMapping("/{code}/move")
    @Transactional
    public GameView move(@PathVariable String code, HttpServletRequest http,
                         @RequestBody MoveRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        Party mover = activeParty(room, seat, request.characterId());
        validateDestination(request.x(), request.y());
        applyMove(room, mover, request.x(), request.y(), request.way());
        save(room);
        return view(room, seat);
    }

    /** Moves the active party (a player's or a bot's) straight through the wilds. */
    private void applyMove(Room room, Party mover, double x, double y) {
        applyMove(room, mover, x, y, WILDS);
    }

    /** Moves the active party by the wilds, a road or a river, checking the rules. */
    private void applyMove(Room room, Party mover, double x, double y, String way) {
        if (mover.moved) throw conflict("This party has already moved this turn.");
        if (mover.attacked) throw conflict("A party cannot move after attacking.");
        double[] target = snap(room, mover, x, y);
        List<TerrainRegion> regions = regions();
        if (way != null && !WILDS.equals(way)) {
            TravelNetwork.Kind kind = Arrays.stream(TravelNetwork.Kind.values())
                .filter(item -> item.key().equals(way)).findFirst()
                .orElseThrow(() -> badRequest("Choose the wilds, a road or a river."));
            TravelNetwork.Journey journey = journey(room, mover, target, kind, regions);
            if (journey == null) throw conflict("No " + kind.key() + " helps on that journey.");
            takeWay(room, mover, journey, (px, py) -> terrainAt(room, px, py, regions), GameSessionController::rollDie);
            return;
        }
        double[] end = wildLeg(room,mover,target,regions);
        MovementPathCalculator.Result movement = calculateMove(room, mover, end[0], end[1], regions);
        if (movement.movementPoints() > mover.movementRemaining + 0.0001) {
            throw conflict(String.format(Locale.ROOT,
                "That move costs %.1f movement points; only %.1f remain.",
                movement.movementPoints(), mover.movementRemaining));
        }
        mover.x = end[0];
        mover.y = end[1];
        mover.march = null;
        room.access.stops.remove(mover.id);
        if (!Arrays.equals(end,target)) room.access.stops.put(mover.id,new GameAccess.Stop(target[0],target[1],false));
        mover.onWay = false;
        mover.moved = true;
        mover.movementRemaining = Math.max(0, mover.movementRemaining - movement.movementPoints());
        mover.terrain = movement.destinationTerrain();
        mover.hidden = concealed(room, mover, mover.terrain);
        if (!makeContact(room, mover) && !mover.hidden) {
            room.events.add(String.format(Locale.ROOT,
                "%s moved %.1f map miles, spending %.1f movement points%s.",
                mover.name, movement.miles(), movement.movementPoints(),
                movement.riverCrossings() == 0 ? "" : " including " + movement.riverCrossings()
                    + (movement.riverCrossings() == 1 ? " river crossing" : " river crossings")));
        }
        advanceIfNoActions(room);
    }

    /** What the ground is at a spot, for the rules that need it without the database. */
    interface Ground {
        String at(double x, double y);
    }

    private static String terrainAt(Room room, double x, double y, List<TerrainRegion> regions) {
        return calculateMove(room, x, y, x, y, regions).destinationTerrain();
    }

    /** Sets out on a road or river: one die, and on a 1 the party's own trouble stops it partway. */
    static void takeWay(Room room, Party mover, TravelNetwork.Journey journey, Ground ground, IntSupplier d6) {
        if (d6.getAsInt() > 1) {
            room.access.march(mover.id, journey, false);
            travelled(room, mover, journey, ground.at(journey.end()[0], journey.end()[1]));
            makeContact(room, mover);
            advanceIfNoActions(room);
            return;
        }
        Travel.Interrupted interrupted = Travel.interrupt(TravelNetwork.load("middle-earth"), journey, mover.name,
            mover.units, isRingBearer(room, mover), RANDOM);
        TravelNetwork.Journey made = interrupted.made();
        travelled(room, mover, made, ground.at(made.end()[0], made.end()[1]));
        mover.trouble = interrupted.trouble();
        room.access.march(mover.id, journey, true);
        if (!mover.hidden) room.events.add("Trouble on the " + made.name() + " for " + mover.name + ": " + mover.trouble.title + ".");
    }

    /** The player's answer to trouble: pay its price and finish the march, or leave the route and stop here. */
    static void settleTrouble(Room room, Party party, boolean pressOn, Ground ground) {
        Travel.Trouble trouble = party.trouble;
        if (trouble == null) throw conflict("No trouble is waiting for an answer.");
        party.trouble = null;
        if (pressOn) {
            double[] end = trouble.end();
            room.access.pressed(party.id, end[0], end[1]);
            party.x = end[0];
            party.y = end[1];
            party.terrain = ground.at(end[0], end[1]);
            party.movementRemaining = Math.max(0, party.movementRemaining - trouble.points);
            Travel.March march = trouble.rest(room.round);
            march.secret = party.hidden;
            party.march = march;
            switch (trouble.cost) {
                case RoadTroubles.DIE -> party.shaken = true;
                case RoadTroubles.UNIT -> party.units = Math.max(1, party.units - 1);
                case RoadTroubles.BURDEN -> addBurden(room, 1);
                default -> party.weary += RoadTroubles.WEARY_POINTS;
            }
        }
        if (!party.hidden) {
            room.events.add(pressOn ? party.name + " pressed on along the " + trouble.name + ". "
                + RoadTroubles.costText(trouble.cost, room.riskBattles) + "." : party.name + " left the " + trouble.name + " and stopped for the day.");
            Chronicle.record(room, "trouble", party.name, trouble.title, placeName(room, party.x, party.y), trouble.name);
        }
        makeContact(room, party);
        advanceIfNoActions(room);
    }

    @PostMapping("/{code}/trouble")
    @Transactional
    public GameView trouble(@PathVariable String code, HttpServletRequest http,
                            @RequestBody TroubleRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        Party party = turnParty(room, seat, request.characterId());
        List<TerrainRegion> regions = regions();
        settleTrouble(room, party, request.pressOn(), (x, y) -> terrainAt(room, x, y, regions));
        save(room);
        return view(room, seat);
    }

    /**
     * Puts a party at the end of a road or river march. Everyone sees it until its next turn, whatever
     * ground it stops on; only a Ring-bearer wearing the Ring goes unseen.
     */
    static void travelled(Room room, Party mover, TravelNetwork.Journey journey, String terrain) {
        Travel.March march = Travel.March.of(journey, room.round, mover.hidden);
        mover.x = journey.end()[0];
        mover.y = journey.end()[1];
        mover.moved = true;
        mover.movementRemaining = Math.max(0, mover.movementRemaining - journey.movementPoints());
        mover.terrain = terrain;
        mover.onWay = true;
        mover.hidden = isRingBearer(room, mover) && mover.ringWorn && room.corruption < BURDEN_MAX;
        march.secret = mover.hidden;
        mover.march = march;
        if (!mover.hidden) {
            room.events.add(String.format(Locale.ROOT, "%s took the %s for %.0f miles.",
                mover.name, journey.name(), journey.miles()));
        }
    }

    /** Reveals the mover and any enemy standing where it stopped. */
    private static boolean makeContact(Room room, Party mover) {
        Party encounter = room.parties.stream()
            .filter(party -> party.alive && !party.id.equals(mover.id) && !party.team.equals(mover.team)
                && sameLocation(mover.x, mover.y, party.x, party.y))
            .findFirst().orElse(null);
        if (encounter == null) return false;
        mover.hidden = false;
        mover.visibleUntilRound = room.round;
        encounter.hidden = false;
        encounter.visibleUntilRound = room.round;
        room.events.add(mover.name + " and " + encounter.name + " made contact.");
        return true;
    }

    @PostMapping("/{code}/attack")
    @Transactional
    public GameView attack(@PathVariable String code, HttpServletRequest http,
                           @RequestBody AttackRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        Party attacker = activeParty(room, seat, request.characterId());
        Battle.Tactic tactic;
        try {
            tactic = Battle.Tactic.of(request.tactic());
        } catch (IllegalArgumentException unknown) {
            throw badRequest(unknown.getMessage());
        }
        applyAttack(room, attacker, request.targetId(), tactic);
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/ability")
    @Transactional
    public GameView useAbility(@PathVariable String code, HttpServletRequest http,
                               @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyAbility(room, activeParty(room, seat, request.characterId()));
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/ring/wear")
    @Transactional
    public GameView wearRing(@PathVariable String code, HttpServletRequest http,
                             @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyWearRing(room, activeParty(room, seat, request.characterId()));
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/ring/rest")
    @Transactional
    public GameView rest(@PathVariable String code, HttpServletRequest http,
                         @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyRest(room, activeParty(room, seat, request.characterId()));
        save(room);
        return view(room, seat);
    }

    // ------------------------------------------------------------------ heroes and the Ring's burden

    /** Uses the party's once-per-game ability. */
    static void applyAbility(Room room, Party party) {
        Heroes.Ability ability = Heroes.of(party);
        if (ability == null || !ability.active()) throw conflict(party.name + " has no ability to use.");
        if (party.abilityUsed) throw conflict(ability.title() + " has already been used.");
        switch (ability.key()) {
            case Heroes.RALLY -> {
                if (party.units >= party.initialUnits) throw conflict(party.name + " has no lost units to win back.");
                party.units += 1;
                room.events.add(party.name + " sounded the Horn-call of Buckland and won back 1 unit.");
            }
            case Heroes.CHARGE, Heroes.DEAD, Heroes.VOICE -> {
                if (party.attacked) throw conflict("Use " + ability.title() + " before attacking.");
                party.charge = ability.key();
                room.events.add(party.name + " readies " + ability.title() + " for the next attack.");
            }
            case Heroes.MIRROR -> {
                List<Party> found = room.parties.stream()
                    .filter(enemy -> enemy.alive && enemy.hidden && !enemy.team.equals(party.team)).toList();
                found.forEach(enemy -> reveal(room, enemy));
                room.events.add(party.name + " looked into the Mirror" + (found.isEmpty()
                    ? ", but no enemy was hiding." : ": " + String.join(", ", found.stream().map(enemy -> enemy.name).toList())
                    + (found.size() == 1 ? " is" : " are") + " revealed."));
            }
            case Heroes.EYE -> {
                Party bearer = ringBearer(room);
                if (bearer == null) throw conflict("The Ring is no longer in play.");
                reveal(room, bearer);
                bearer.ringWorn = false;
                room.events.add("The Lidless Eye turned on " + bearer.name + ", who is revealed.");
                Chronicle.record(room, "ability", party.name, ability.title(), null, ability.key());
                party.abilityUsed = true;
                addBurden(room, 1);
                return;
            }
            default -> throw conflict(party.name + " has no ability to use.");
        }
        party.abilityUsed = true;
        Chronicle.record(room, "ability", party.name, ability.title(), null, ability.key());
    }

    /** The living party that carries the Ring, or null once it is destroyed or taken. */
    static Party ringBearer(Room room) {
        if (!"frodo".equals(room.ringHolder)) return null;
        return room.parties.stream().filter(party -> "frodo".equals(party.id) && party.alive).findFirst().orElse(null);
    }

    static boolean isRingBearer(Room room, Party party) {
        return party != null && party == ringBearer(room);
    }

    /** Whether a party ends up hidden on this terrain: the Ring and the Eye overrule the land for the Ring-bearer. */
    static boolean concealed(Room room, Party party, String terrain) {
        if (party.forced) return false;
        if (isRingBearer(room, party)) {
            if (room.corruption >= BURDEN_MAX) return false;
            if (party.ringWorn) return true;
            if (room.corruption >= EYE_STIRS) return false;
        }
        return concealedIn(terrain, RANDOM::nextBoolean);
    }

    /** Putting on the Ring hides the Ring-bearer until the round ends, at a cost to the burden. */
    static void applyWearRing(Room room, Party party) {
        if (!isRingBearer(room, party)) throw conflict("Only the Ring-bearer can put on the Ring.");
        if (party.forced) throw conflict("You broke cover to march.");
        if (party.ringWorn) throw conflict(party.name + " already wears the Ring this round.");
        if (room.corruption >= BURDEN_MAX) throw conflict("The Eye has found " + party.name + "; the Ring can't hide him now.");
        if (party.attacked) throw conflict("Put on the Ring before attacking.");
        party.ringWorn = true;
        party.hidden = true;
        party.visibleUntilRound = -1;
        room.events.add(party.name + " put on the Ring and vanished.");
        Chronicle.record(room, "ring-worn", party.name, null, null, null);
        addBurden(room, Heroes.has(party, Heroes.FAITHFUL) ? 1 : 2);
    }

    /** Resting a whole turn on a friendly stronghold eases the burden by 2. */
    static void applyRest(Room room, Party party) {
        if (!isRingBearer(room, party)) throw conflict("Only the Ring-bearer rests to ease the Ring's burden.");
        if (party.moved || party.attacked) throw conflict("Resting takes the whole turn: rest instead of moving or attacking.");
        boolean safe = room.objectives.stream().anyMatch(city -> city.owner.equals(party.team)
            && sameLocation(party.x, party.y, city.x, city.y));
        if (!safe) throw conflict(party.name + " can only rest on a stronghold the Free Peoples hold.");
        if (room.corruption <= 0) throw conflict("The Ring's burden is already light.");
        room.corruption = Math.max(0, room.corruption - 2);
        room.events.add(party.name + " rested, and the Ring's burden eased.");
        Chronicle.record(room, "ring-rest", party.name, null, null, null);
        advanceTurn(room);
    }

    /** Changes the Ring's burden; crossing 6, 9 or 12 wakes the Eye. */
    static void addBurden(Room room, int amount) {
        Party bearer = ringBearer(room);
        if (bearer == null) return;
        int before = room.corruption;
        room.corruption = Math.max(0, Math.min(BURDEN_MAX, before + amount));
        for (int level : new int[] {EYE_GLANCES, EYE_STIRS, BURDEN_MAX}) {
            if (before < level && room.corruption >= level) wakeTheEye(room, bearer, level);
        }
    }

    private static void wakeTheEye(Room room, Party bearer, int level) {
        String title;
        String text;
        if (level == EYE_GLANCES) {
            reveal(room, bearer);
            title = "The Eye glances";
            text = "Sauron's gaze sweeps the land. " + bearer.name + " is revealed.";
        } else if (level == EYE_STIRS) {
            if (!bearer.ringWorn) reveal(room, bearer);
            title = "The Eye stirs";
            text = bearer.name + " can no longer hide in mountains or forest.";
        } else {
            reveal(room, bearer);
            bearer.ringWorn = false;
            title = "The Eye finds him";
            text = bearer.name + " is revealed to all and fights at −1 on " + (room.riskBattles ? "the highest" : "every") + " die until he rests.";
        }
        room.eyeAlert = new EyeAlert(++room.alertCount, level, title, text, room.round);
        room.events.add(title + ": " + text);
        Chronicle.record(room, "eye", bearer.name, null, null, String.valueOf(level));
    }

    /** Abilities that act when a party's turn begins. */
    static void onTurnStart(Room room) {
        if (room.winner != null || !"campaign".equals(room.status)) return;
        List<Party> order = turnOrder(room);
        if (room.turnIndex >= order.size()) return;
        Party party = order.get(room.turnIndex);
        if (party.onWay) {
            // Seen on the road until now; from here the land hides the party again.
            party.onWay = false;
            if (party.visibleUntilRound < room.round) party.hidden = concealed(room, party, party.terrain);
        }
        if (Heroes.has(party, Heroes.STING)) {
            double reach = 120 / room.mapWidthMiles * 100;
            List<Party> found = room.parties.stream()
                .filter(enemy -> enemy.alive && enemy.hidden && !enemy.team.equals(party.team)
                    && mapDistance(party.x, party.y, enemy.x, enemy.y) <= reach).toList();
            if (!found.isEmpty()) {
                found.forEach(enemy -> reveal(room, enemy));
                room.events.add("Sting glows blue: " + String.join(", ", found.stream().map(enemy -> enemy.name).toList())
                    + (found.size() == 1 ? " is" : " are") + " revealed near " + party.name + ".");
                Chronicle.record(room, "ability", party.name, "Sting", null, Heroes.STING);
            }
        }
    }

    /**
     * Dice and modifiers for one battle, after heroes' abilities and the Eye. In a Risk-style battle
     * the modifiers go on the highest die, and only {@code extraDice} is used of the dice counts.
     */
    record Matchup(int attackDice, int attackModifier, int defenseDice, int defenseModifier, int extraDice, List<String> notes) {}

    /** Both sides of a Risk-style battle, and what shaped them. */
    record Sides(Battle.Side attack, Battle.Side defense, List<String> notes) {}

    static Sides sides(Room room, Party attacker, Party defender, Objective city, Battle.Tactic tactic) {
        Matchup matchup = matchup(room, attacker, defender, city, tactic);
        return new Sides(
            new Battle.Side(matchup.attackModifier(), matchup.extraDice(), tactic.riskLimit(), 0, 0, tactic.safeOnFail(),
                hasWard(attacker), isRingBearer(room, attacker)),
            new Battle.Side(matchup.defenseModifier(), 0, Battle.MAX_DEFENSE, tactic.extraLossOnFail(), 0, false,
                hasWard(defender), isRingBearer(room, defender)),
            matchup.notes());
    }

    static Matchup matchup(Room room, Party attacker, Party defender, Objective city) {
        return matchup(room, attacker, defender, city, Battle.Tactic.ASSAULT);
    }

    static Matchup matchup(Room room, Party attacker, Party defender, Objective city, Battle.Tactic tactic) {
        List<String> notes = new ArrayList<>();
        boolean risk = room.riskBattles;
        String each = risk ? " on the highest die" : " a die";
        int extraDice = tactic.riskExtra();
        int attackDice = Battle.dice(attacker);
        int attackModifier = attacker.attackBoost + (risk ? tactic.riskBonus() : tactic.attackBonus());
        int defenseDice = defender != null ? Battle.dice(defender) : Battle.dice(city);
        if (tactic != Battle.Tactic.ASSAULT) notes.add(tactic.label + ": " + (risk ? tactic.riskText : tactic.text));
        int unflanked = defenseDice;
        defenseDice = tactic.defenseDice(defenseDice);
        if (defenseDice < unflanked && !risk) notes.add("Flanked: the defender rolls 1 die fewer");
        int defenseModifier = defender != null ? defenseModifier(defender) : 0;
        if (attacker.shaken && risk) {
            attackModifier -= 1;
            notes.add("Trouble on the road: " + attacker.name + " −1" + each);
        } else if (attacker.shaken && attackDice > 1) {
            attackDice -= 1;
            notes.add("Trouble on the road: " + attacker.name + " −1 die");
        }
        if (defender != null && defender.shaken && risk) {
            defenseModifier -= 1;
            notes.add("Trouble on the road: " + defender.name + " −1" + each);
        } else if (defender != null && defender.shaken && defenseDice > 1) {
            defenseDice -= 1;
            notes.add("Trouble on the road: " + defender.name + " −1 die");
        }
        if (Heroes.DEAD.equals(attacker.charge)) {
            attackDice += 3;
            extraDice += 3;
            notes.add(risk ? "Army of the Dead: 3 extra dice, keep the best three" : "Army of the Dead: +3 dice");
        }
        if (Heroes.CHARGE.equals(attacker.charge)) {
            attackModifier += 2;
            notes.add("Forth Eorlingas!: +2" + each);
        }
        if (Heroes.VOICE.equals(attacker.charge) && risk) {
            defenseModifier -= 2;
            notes.add("The Voice of Saruman: defenders −2" + each);
        } else if (Heroes.VOICE.equals(attacker.charge)) {
            int before = defenseDice;
            defenseDice = Math.max(1, defenseDice - 2);
            if (defenseDice < before) notes.add("The Voice of Saruman: " + (before - defenseDice) + " fewer defense "
                + (before - defenseDice == 1 ? "die" : "dice"));
        }
        if (defender != null && Heroes.has(attacker, Heroes.NAZGUL_BANE)
            && ("khamul".equals(defender.id) || "witchking".equals(defender.id))) {
            attackModifier += 2;
            notes.add("No living man: +2" + each);
        }
        if (Heroes.has(attacker, Heroes.RIDERS) && attacker.moved) {
            attackModifier += 1;
            notes.add("Riders of the Mark: +1" + each);
        }
        if (city != null && Heroes.has(attacker, Heroes.AXE)) {
            attackModifier += 1;
            notes.add("Axe of Durin: +1" + each);
        }
        if (Heroes.has(attacker, Heroes.BOW)) {
            attackModifier += 1;
            notes.add("Elven bow: +1" + each);
        }
        if (defender != null && Heroes.has(attacker, Heroes.HUNT) && isRingBearer(room, defender)) {
            attackModifier += 2;
            notes.add("Hunter of the Ring: +2" + each);
        }
        if (defender != null && Heroes.has(attacker, Heroes.TERROR)) {
            defenseModifier -= 1;
            notes.add("Terror of the Nazgûl: " + defender.name + " −1" + each);
        }
        if (defender != null && Heroes.has(defender, Heroes.TERROR)) {
            attackModifier -= 1;
            notes.add("Terror of the Nazgûl: " + attacker.name + " −1" + each);
        }
        if (defender != null && Heroes.has(defender, Heroes.CITADEL) && room.objectives.stream().anyMatch(stronghold ->
            stronghold.owner.equals(defender.team) && sameLocation(defender.x, defender.y, stronghold.x, stronghold.y))) {
            defenseModifier += 2;
            notes.add("Guard of the Citadel: +2" + each);
        }
        if (isRingBearer(room, attacker) && room.corruption >= BURDEN_MAX) {
            attackModifier -= 1;
            notes.add("The Eye is upon " + attacker.name + ": −1" + each);
        }
        if (defender != null && isRingBearer(room, defender) && room.corruption >= BURDEN_MAX) {
            defenseModifier -= 1;
            notes.add("The Eye is upon " + defender.name + ": −1" + each);
        }
        return new Matchup(attackDice, attackModifier, defenseDice, defenseModifier, extraDice, notes);
    }

    /** Gandalf's first lost battle costs nothing. */
    private static boolean warded(Party loser) {
        if (!hasWard(loser)) return false;
        loser.abilityUsed = true;
        return true;
    }

    private static boolean hasWard(Party party) {
        return Heroes.has(party, Heroes.PASS) && !party.abilityUsed;
    }

    /** Where something happened, for the chronicle: "on Mount Doom", "near Edoras", "in Rohan". */
    static String placeName(Room room, double x, double y) {
        if (mapDistance(x, y, room.mountDoomX, room.mountDoomY) <= MOUNT_DOOM_REACH) return "on Mount Doom";
        List<Landmark> landmarks = room.landmarks.isEmpty()
            ? room.objectives.stream().map(city -> new Landmark(city.name, city.x, city.y, 1)).toList()
            : room.landmarks;
        Landmark near = landmarks.stream().filter(mark -> mark.tier >= 1)
            .min(java.util.Comparator.comparingDouble(mark -> mapDistance(x, y, mark.x, mark.y))).orElse(null);
        if (near != null && mapDistance(x, y, near.x, near.y) <= 7) return "near " + near.name;
        Landmark region = landmarks.stream().filter(mark -> mark.tier == 0)
            .min(java.util.Comparator.comparingDouble(mark -> mapDistance(x, y, mark.x, mark.y))).orElse(null);
        if (region != null && mapDistance(x, y, region.x, region.y) <= 14) return "in " + region.name;
        return "in the wilds";
    }

    /** The active party (a player's or a bot's) attacks a party or stronghold it stands on. */
    static void applyAttack(Room room, Party attacker, String targetId) {
        applyAttack(room, attacker, targetId, Battle.Tactic.ASSAULT);
    }

    /** Whether a teammate's party stands within reach to fall on the enemy's flank. */
    static boolean flankSupport(Room room, Party attacker) {
        return room.parties.stream().anyMatch(other -> other.alive && other != attacker && other.team.equals(attacker.team)
            && mapDistance(other.x, other.y, attacker.x, attacker.y) <= Battle.FLANK_REACH);
    }

    static void applyAttack(Room room, Party attacker, String targetId, Battle.Tactic tactic) {
        if (attacker.attacked) throw conflict("This party has already attacked this turn.");
        // Without this, a sprint from out of reach catches the Ring-bearer before the Free Peoples can answer.
        if (attacker.forced) throw conflict("A forced march leaves no strength to attack this turn.");
        List<Party> here = room.parties.stream()
            .filter(party -> party.alive && !party.team.equals(attacker.team)
                && sameLocation(attacker.x, attacker.y, party.x, party.y))
            .toList();
        // Only a party the attacker can see stands in the way of the stronghold; a hidden one
        // can't be seen to defend it (and refusing would give its position away).
        Party defender = here.stream().filter(party -> party.id.equals(targetId)).findFirst()
            .orElseGet(() -> here.stream().filter(party -> !party.hidden).findFirst().orElse(null));
        if (defender != null) {
            if (!defender.id.equals(targetId)) {
                throw conflict("Defeat the defending party before attacking a stronghold.");
            }
            requireTactic(room, attacker, tactic, false);
            attacker.attacked = true;
            if (room.riskBattles) startAttack(room, attacker, defender, null, tactic, GameSessionController::rollDie);
            else fight(room, attacker, defender, GameSessionController::rollDie, tactic);
            finishAction(room, attacker);
            return;
        }

        Objective objective = room.objectives.stream()
            .filter(city -> sameLocation(attacker.x, attacker.y, city.x, city.y))
            .findFirst().orElse(null);
        if (objective == null || !objective.id.equals(targetId)) {
            throw conflict("Attack requires direct contact with an enemy party or stronghold.");
        }
        if (objective.owner.equals(attacker.team)) throw conflict("Your team already controls this stronghold.");
        requireTactic(room, attacker, tactic, true);
        attacker.attacked = true;
        if (room.riskBattles) startAttack(room, attacker, null, objective, tactic, GameSessionController::rollDie);
        else siege(room, attacker, objective, GameSessionController::rollDie, tactic);
        finishAction(room, attacker);
    }

    private static void requireTactic(Room room, Party attacker, Battle.Tactic tactic, boolean againstWalls) {
        String refusal = tactic.refusal(againstWalls, flankSupport(room, attacker));
        if (refusal != null) throw conflict(refusal);
    }

    /** After a failed attack: a probe pulls back unharmed; a charge loses one more unit if it can spare one. */
    private static void repelled(Room room, Party attacker, Battle.Tactic tactic) {
        if (tactic.safeOnFail()) return;
        applyLoss(room, attacker);
        if (tactic.extraLossOnFail() > 0 && attacker.alive && attacker.units > 0) applyLoss(room, attacker);
    }

    private static int repelledLosses(int unitsBefore, Battle.Tactic tactic) {
        if (tactic.safeOnFail()) return 0;
        return tactic.extraLossOnFail() > 0 && unitsBefore > 1 ? 2 : 1;
    }

    // ------------------------------------------------------------------ Risk-style battles

    /**
     * Opens an attack with its first clash. Until a clash goes against the attacker, they may press
     * it (see {@link #applyPress}); anything else they do ends it.
     */
    static void startAttack(Room room, Party attacker, Party defender, Objective city, Battle.Tactic tactic, IntSupplier d6) {
        finishAttack(room);
        room.attack = new Battle.Attack(attacker.id, defender != null ? defender.id : city.id, tactic);
        room.lastBattle = BattleLog.start(room, attacker, defender, city, tactic);
        for (Party struck : room.parties) {
            if (defender != null ? struck == defender : struck.team.equals(city.owner)) room.access.alert(struck.id, "attack");
        }
        clash(room, d6);
    }

    /** The attacker throws in another clash. */
    static void applyPress(Room room, Party attacker, IntSupplier d6) {
        if (room.attack == null || !room.attack.attackerId.equals(attacker.id)) throw conflict("There is no attack to press.");
        clash(room, d6);
        finishAction(room, attacker);
    }

    private static Party partyById(Room room, String id) {
        return room.parties.stream().filter(party -> party.id.equals(id)).findFirst().orElse(null);
    }

    private static Objective objectiveById(Room room, String id) {
        return room.objectives.stream().filter(city -> city.id.equals(id)).findFirst().orElse(null);
    }

    private static void clash(Room room, IntSupplier d6) {
        Battle.Attack attack = room.attack;
        Party attacker = partyById(room, attack.attackerId);
        Party defender = partyById(room, attack.targetId);
        Objective city = defender != null ? null : objectiveById(room, attack.targetId);
        Sides sides = sides(room, attacker, defender, city, attack.tactic);
        Battle.Clash clash = Battle.clash(attacker.units, defender != null ? defender.units : city.units,
            sides.attack(), sides.defense(), d6);
        BattleLog log = room.lastBattle;
        String target = defender != null ? defender.name : city.name;
        reveal(room, attacker);
        if (defender != null) reveal(room, defender);
        room.events.add(attacker.name + (log.clashes.isEmpty() ? " attacked " : " pressed the attack on ") + target + ": "
            + clash.text() + ". " + outcome(attacker, target, city != null, clash));

        attack.count(clash);
        log.add(clash);
        room.freshClashes++;
        attacker.units = clash.attackerUnits();
        if (defender != null) defender.units = clash.defenderUnits();
        else city.units = clash.defenderUnits();
        if (log.clashes.size() == 1) log.notes = new ArrayList<>(sides.notes());
        if (clash.warded() != null) {
            Party guarded = Battle.ATTACKER.equals(clash.warded()) ? attacker : defender;
            guarded.abilityUsed = true;
            log.notes.add("You shall not pass: " + guarded.name + " lost nothing");
            Chronicle.record(room, "ward", guarded.name, guarded == attacker ? target : attacker.name,
                placeName(room, attacker.x, attacker.y), null);
        }
        log.open = attack.tactic.pressable() && !Battle.ends(clash, sides.attack(), sides.defense());
        if (!log.open) finishAttack(room);
        if (clash.defenderFell()) {
            if (city != null) {
                city.owner = attacker.team;
                if (room.replenish && attacker.units > 0) room.hold = new Reinforcements.Hold(attacker.id, city.id);
            } else {
                applyLoss(room, defender);
            }
        }
        if (clash.attackerFell()) applyLoss(room, attacker);
        checkVictory(room);
    }

    private static String outcome(Party attacker, String target, boolean stronghold, Battle.Clash clash) {
        if (clash.defenderFell()) return stronghold ? attacker.name + " captured " + target + "." : target + " was defeated.";
        if (clash.attackerFell()) return attacker.name + " was defeated.";
        if (clash.warded() != null) {
            return "You shall not pass: " + (Battle.ATTACKER.equals(clash.warded()) ? attacker.name : target) + " lost nothing.";
        }
        String losses = losses(attacker.name, clash.attackerLosses(), target, clash.defenderLosses());
        return losses.isEmpty() ? attacker.name + " pulled back without loss." : losses + ".";
    }

    /** "Saruman lost 2 units and Edoras lost 1", "each side lost 1 unit", or "" when nobody lost any. */
    private static String losses(String attacker, int attackerLost, String defender, int defenderLost) {
        if (attackerLost == defenderLost && attackerLost > 0) return "Each side lost " + units(attackerLost);
        if (attackerLost == 0 && defenderLost == 0) return "";
        if (attackerLost == 0) return defender + " lost " + units(defenderLost);
        if (defenderLost == 0) return attacker + " lost " + units(attackerLost);
        return attacker + " lost " + units(attackerLost) + " and " + defender + " lost " + units(defenderLost);
    }

    private static String units(int count) {
        return count + (count == 1 ? " unit" : " units");
    }

    /** Ends the attack in progress, if any: the chronicle tells it, and what was readied for it is spent. */
    static void finishAttack(Room room) {
        Battle.Attack attack = room.attack;
        if (attack == null) return;
        room.attack = null;
        BattleLog log = room.lastBattle;
        log.open = false;
        Party attacker = partyById(room, attack.attackerId);
        Party defender = partyById(room, attack.targetId);
        attacker.charge = null;
        attacker.shaken = false;
        if (defender != null) defender.shaken = false;
        boolean fell = defender != null ? log.defenderFell : Boolean.TRUE.equals(log.captured);
        String kind;
        if (log.attackerFell) kind = "battle-perished";
        else if (defender == null) kind = fell ? "siege-captured" : attack.defenderLost > 0 ? "siege-damaged" : "siege-held";
        else if (fell) kind = "battle-slew";
        else kind = attack.defenderLost > attack.attackerLost ? "battle-won"
            : attack.defenderLost < attack.attackerLost || attack.attackerLost == 0 ? "battle-repelled" : "battle-even";
        // When Gandalf's ward was all that happened, the ward itself has told it.
        if (attack.attackerLost + attack.defenderLost == 0 && log.clashes.stream().anyMatch(clash -> clash.warded() != null)) return;
        Chronicle.record(room, kind, log.attacker, log.defender, defender == null && !log.attackerFell
            ? "at " + log.defender : placeName(room, attacker.x, attacker.y),
            losses(log.attacker, attack.attackerLost, log.defender, attack.defenderLost));
    }

    /** The attacker calls it off. */
    static void applyStop(Room room, Party attacker) {
        if (room.attack == null || !room.attack.attackerId.equals(attacker.id)) throw conflict("There is no attack to end.");
        finishAttack(room);
        finishAction(room, attacker);
    }

    @PostMapping("/{code}/press")
    @Transactional
    public GameView press(@PathVariable String code, HttpServletRequest http, @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyPress(room, turnParty(room, seat, request.characterId()), GameSessionController::rollDie);
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/stop")
    @Transactional
    public GameView stop(@PathVariable String code, HttpServletRequest http, @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyStop(room, turnParty(room, seat, request.characterId()));
        save(room);
        return view(room, seat);
    }

    /** What the attacker can do about one enemy here: each tactic's dice and chances, or why it can't be used. */
    record AttackOption(String targetId, String goal, java.util.Map<String, Battle.Forecast> tactics) {}

    /** "capture" a stronghold, "defeat" a party, or "scatter" the Ring-bearer's last units. */
    private static String goalOf(Room room, Party defender) {
        return defender == null ? "capture" : isRingBearer(room, defender) && defender.units > 0 ? "scatter" : "defeat";
    }

    /** The enemies this party can attack where it stands, as far as its team can see. */
    static List<AttackOption> attackOptions(Room room, Party attacker) {
        if (!room.riskBattles || attacker.attacked || attacker.forced) return List.of();
        List<Party> seen = room.parties.stream().filter(party -> party.alive && !party.hidden && !party.team.equals(attacker.team)
            && sameLocation(attacker.x, attacker.y, party.x, party.y)).toList();
        if (!seen.isEmpty()) return seen.stream().map(party -> option(room, attacker, party, null)).toList();
        return room.objectives.stream().filter(city -> !city.owner.equals(attacker.team)
            && sameLocation(attacker.x, attacker.y, city.x, city.y)).map(city -> option(room, attacker, null, city)).toList();
    }

    private static AttackOption option(Room room, Party attacker, Party defender, Objective city) {
        java.util.Map<String, Battle.Forecast> tactics = new java.util.LinkedHashMap<>();
        for (Battle.Tactic tactic : Battle.Tactic.values()) {
            if (tactic.refusal(defender == null, flankSupport(room, attacker)) != null) continue;
            tactics.put(tactic.key(), forecast(room, attacker, defender, city, tactic));
        }
        return new AttackOption(defender != null ? defender.id : city.id, goalOf(room, defender), tactics);
    }

    private static Battle.Forecast forecast(Room room, Party attacker, Party defender, Objective city, Battle.Tactic tactic) {
        Sides sides = sides(room, attacker, defender, city, tactic);
        return Battle.forecast(attacker.units, defender != null ? defender.units : city.units, sides.attack(), sides.defense(), tactic);
    }

    /** The attack a player may press, and how the next clash looks. */
    record PressView(String targetId, String target, String goal, int units, int targetUnits, Battle.Forecast odds) {}

    static PressView pressView(Room room, Party attacker) {
        if (attacker == null || room.attack == null || !room.attack.attackerId.equals(attacker.id)) return null;
        Party defender = partyById(room, room.attack.targetId);
        Objective city = defender != null ? null : objectiveById(room, room.attack.targetId);
        return new PressView(room.attack.targetId, defender != null ? defender.name : city.name, goalOf(room, defender),
            attacker.units, defender != null ? defender.units : city.units, forecast(room, attacker, defender, city, room.attack.tactic));
    }

    // ------------------------------------------------------------------ bots

    /**
     * Plays one bot turn (called by the BotScheduler, under this game's lock) in its own
     * transaction, which commits before the lock is released.
     */
    void playBotTurn(String code) {
        transactions.executeWithoutResult(status -> playBotTurnNow(code));
    }

    private void playBotTurnNow(String code) {
        Room room;
        try {
            room = loadRoom(code);
        } catch (ResponseStatusException gone) {
            return;
        }
        if (!"campaign".equals(room.status) || room.winner != null) return;
        Party bot = currentTurnParty(room);
        if (room.clock.paused || room.clock.effectiveBot(bot.id,bot.bot) == null || !bot.alive) return;
        finishBot(room, bot);
    }

    private void finishBot(Room room, Party bot) {
        int round = room.round;
        finishAttack(room);
        if (bot.trouble != null) {
            var terrain = regions();
            settleTrouble(room,bot,false,(x,y) -> terrainAt(room,x,y,terrain));
            if (!("campaign".equals(room.status) && room.winner == null) || room.round != round || currentTurnParty(room) != bot) {
                save(room);
                return;
            }
        }
        WarBot.Choice choice = WarBot.AI.equals(bot.bot) ? warAi.take(room.code, turnKey(room, bot)) : null;
        if (choice != null) WarBot.playChoice(room, bot, botActions(), RANDOM, choice);
        else WarBot.playTurn(room, bot, botActions(), RANDOM);
        save(room);
    }

    private static String turnKey(Room room, Party bot) {
        return room.round + ":" + bot.id;
    }

    /** The real rules, for a bot to act through. */
    private WarBot.Actions botActions() {
        List<TerrainRegion> regions = terrainRegions.findByMapKeyAndMapLayerOrderByIdAsc("middle-earth", "middle-earth");
        return new WarBot.Actions() {
            @Override
            public double cost(Room r, Party party, double x, double y) {
                double[] target = snap(r, party, x, y);
                return MovementPathCalculator.calculate(party.x, party.y, target[0], target[1], r.mapWidthMiles,
                    r.mountDoomX, r.mountDoomY, regions).movementPoints();
            }

            @Override
            public String terrain(Room r, double x, double y) {
                return MovementPathCalculator.calculate(x, y, x, y, r.mapWidthMiles, r.mountDoomX, r.mountDoomY, regions)
                    .destinationTerrain();
            }

            @Override
            public void move(Room r, Party party, double x, double y) {
                applyMove(r, party, Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y)));
            }

            @Override
            public void attack(Room r, Party party, String targetId) {
                applyAttack(r, party, targetId);
            }

            @Override
            public void destroyRing(Room r, Party ringBearer) {
                resolveRingDestruction(r, ringBearer, GameSessionController::rollDie);
            }

            @Override
            public void endTurn(Room r) {
                advanceTurn(r);
            }
        };
    }

    /** Queues the next bot turn if a bot is to act. */
    private void scheduleBots(Room room) {
        if (room.clock.paused || !("campaign".equals(room.status) && room.winner == null)) {
            bots.deadline(room.code,0,null);
            return;
        }
        var clock = room.clock;
        int round = room.round;
        String seat = currentTurnParty(room).id;
        long due = clock.deadline;
        bots.deadline(room.code,due,code -> timeout(code,round,seat,due));
        if (!"campaign".equals(room.status) || room.winner != null) return;
        List<Party> order = turnOrder(room);
        if (order.isEmpty() || room.turnIndex >= order.size()) return;
        Party next = order.get(room.turnIndex);
        // An AI bot starts thinking now, so its answer is usually ready when the pause ends.
        if (WarBot.AI.equals(next.bot)) warAi.think(room.code, turnKey(room, next), () ->
            WarBot.brief(room, next, botActions(), warAi.memory(room.code, next.id)));
        if (clock.effectiveBot(seat,currentTurnParty(room).bot) != null) bots.schedule(room.code, this::playBotTurn, room.lastBattle == null ? null : room.lastBattle.id,
            room.riskBattles ? room.freshClashes : 1);
    }

    /** One battle between two parties: one die per unit, the higher total wins, the loser loses one unit. */
    static Battle.Result fight(Room room, Party attacker, Party defender, IntSupplier d6) {
        return fight(room, attacker, defender, d6, Battle.Tactic.ASSAULT);
    }

    static Battle.Result fight(Room room, Party attacker, Party defender, IntSupplier d6, Battle.Tactic tactic) {
        Matchup matchup = matchup(room, attacker, defender, null, tactic);
        int unitsBefore = attacker.units;
        attacker.charge = null;
        attacker.shaken = false;
        defender.shaken = false;
        Battle.Result result = Battle.roll(matchup.attackDice(), matchup.attackModifier(),
            matchup.defenseDice(), matchup.defenseModifier(), d6);
        reveal(room, attacker);
        reveal(room, defender);
        Party loser = result.attackerWon() ? defender : attacker;
        Party winner = result.attackerWon() ? attacker : defender;
        boolean warded = warded(loser);
        boolean probed = loser == attacker && tactic.safeOnFail();
        String place = placeName(room, defender.x, defender.y);
        room.events.add(String.format(Locale.ROOT, "%s%s attacked %s: %s vs. %s. %s",
            tactic == Battle.Tactic.ASSAULT ? "" : tactic.label + "! ",
            attacker.name, defender.name, dice(result.attackerDice(), result.attackerTotal()),
            dice(result.defenderDice(), result.defenderTotal()),
            warded ? "You shall not pass: " + loser.name + " lost nothing."
                : probed ? attacker.name + " pulled back without loss."
                : loser.units > 0 ? loser.name + " lost 1 unit." : loser.name + " was defeated."));
        if (warded) {
            Chronicle.record(room, "ward", loser.name, winner.name, place, null);
        } else {
            boolean dies = loser.units == 0;
            String kind = result.attackerWon() ? (dies ? "battle-slew" : "battle-won") : (dies ? "battle-perished" : "battle-repelled");
            Chronicle.record(room, kind, attacker.name, defender.name, place, null);
            if (loser == attacker) repelled(room, attacker, tactic);
            else applyLoss(room, loser);
        }
        room.access.alert(defender.id,"attack");
        room.lastBattle = BattleLog.of(room, attacker, defender.id, defender.name, defender.units,
            defender.initialUnits, !defender.alive, result, null);
        room.lastBattle.notes = new ArrayList<>(matchup.notes());
        if (warded) {
            room.lastBattle.attackerLosses = 0;
            room.lastBattle.defenderLosses = 0;
            room.lastBattle.notes.add("You shall not pass: " + loser.name + " lost nothing");
        } else if (loser == attacker) {
            room.lastBattle.attackerLosses = repelledLosses(unitsBefore, tactic);
        }
        checkVictory(room);
        return result;
    }

    /**
     * Attacking a stronghold works like attacking a party: its garrison rolls one die per unit
     * (bare walls roll one), the higher total wins and the loser loses one unit. Beating a
     * stronghold with no garrison left captures it.
     */
    static Battle.Result siege(Room room, Party attacker, Objective objective, IntSupplier d6) {
        return siege(room, attacker, objective, d6, Battle.Tactic.ASSAULT);
    }

    static Battle.Result siege(Room room, Party attacker, Objective objective, IntSupplier d6, Battle.Tactic tactic) {
        Matchup matchup = matchup(room, attacker, null, objective, tactic);
        int unitsBefore = attacker.units;
        attacker.charge = null;
        attacker.shaken = false;
        Battle.Result result = Battle.roll(matchup.attackDice(), matchup.attackModifier(),
            matchup.defenseDice(), matchup.defenseModifier(), d6);
        for (Party guard : room.parties) {
            if (guard.team.equals(objective.owner)) room.access.alert(guard.id,"attack");
        }
        boolean captured = result.attackerWon() && objective.units == 0;
        reveal(room, attacker);
        String outcome;
        boolean warded = false;
        if (!result.attackerWon()) {
            warded = warded(attacker);
            if (warded) {
                outcome = objective.name + " held; you shall not pass: " + attacker.name + " lost nothing.";
                Chronicle.record(room, "ward", attacker.name, objective.name, null, null);
            } else if (tactic.safeOnFail()) {
                outcome = objective.name + " held; " + attacker.name + " pulled back without loss.";
                Chronicle.record(room, "siege-held", attacker.name, objective.name, "at " + objective.name, null);
            } else {
                outcome = objective.name + " held; " + (attacker.units > 0
                    ? attacker.name + " lost 1 unit." : attacker.name + " was defeated.");
                Chronicle.record(room, attacker.units > 0 ? "siege-held" : "battle-perished", attacker.name,
                    objective.name, "at " + objective.name, null);
                repelled(room, attacker, tactic);
            }
        } else if (captured) {
            outcome = attacker.name + " captured " + objective.name + ".";
            objective.owner = attacker.team;
            Chronicle.record(room, "siege-captured", attacker.name, objective.name, null, null);
        } else {
            objective.units -= 1;
            outcome = objective.name + "'s garrison lost 1 unit.";
            Chronicle.record(room, "siege-damaged", attacker.name, objective.name, null, null);
        }
        room.events.add(String.format(Locale.ROOT, "%s attacked %s: %s vs. %s. %s",
            attacker.name, objective.name, dice(result.attackerDice(), result.attackerTotal()),
            dice(result.defenderDice(), result.defenderTotal()), outcome));
        room.lastBattle = BattleLog.of(room, attacker, objective.id, objective.name, objective.units,
            objective.initialUnits, false, result, captured);
        room.lastBattle.notes = new ArrayList<>(matchup.notes());
        if (warded) {
            room.lastBattle.attackerLosses = 0;
            room.lastBattle.notes.add("You shall not pass: " + attacker.name + " lost nothing");
        } else if (!result.attackerWon()) {
            room.lastBattle.attackerLosses = repelledLosses(unitsBefore, tactic);
        }
        checkVictory(room);
        return result;
    }

    /** After an attack: keep the turn valid if the attacker fell, else end it when nothing is left to do. */
    static void finishAction(Room room, Party attacker) {
        if (room.winner != null || room.attack != null || room.hold != null) return;
        if (room.turnIndex >= turnOrder(room).size()) {
            // The turn that ended was the fallen attacker's, not that of the party now last in order.
            room.turnIndex = turnOrder(room).size() - 1;
            nextTurn(room);
            return;
        }
        // A fallen attacker's turn is over: the next in line now starts theirs.
        if (!attacker.alive) {
            onTurnStart(room);
            return;
        }
        advanceIfNoActions(room);
    }

    private static String dice(List<Integer> dice, int total) {
        return dice.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining("-"))
            + (dice.size() > 1 ? " (" + total + ")" : "");
    }

    record Beacon(String name, double x, double y, String owner) {}
    record SignalRequest(String characterId, String name, String reward) {}

    static List<Beacon> beacons(Room room) {
        if (room.rulesVersion < 2) return List.of();
        return room.landmarks.stream()
            .filter(p -> "Weathertop".equals(p.name) || "Amon Hen".equals(p.name) || "Black Gate".equals(p.name))
            .map(p -> new Beacon(p.name,p.x,p.y,room.signals.get(p.name))).toList();
    }

    static Beacon available(Room room, Party party) {
        if (party.attacked || party.trouble != null || !party.alive) return null;
        return beacons(room).stream().filter(b -> b.owner == null && sameLocation(party.x,party.y,b.x,b.y))
            .findFirst().orElse(null);
    }

    static void signal(Room room, Party party, String name, String reward) {
        Beacon site = available(room,party);
        if (site == null || !site.name.equals(name)) throw conflict("No unlit beacon here.");
        boolean rally = "rally".equals(reward);
        if (!rally && !"burden".equals(reward)) throw badRequest("Choose troops or burden.");
        int recruits = room.armyGrowth ? Math.min(2, capacity(room, party) - party.units) : 2;
        if (rally && recruits <= 0) throw conflict("Your army is already at full strength.");
        room.signals.put(name,party.team);
        party.ringWorn = false;
        reveal(room,party);
        int before = room.corruption;
        if (rally) party.units += recruits;
        else addBurden(room,"Free Peoples".equals(party.team) ? -3 : 3);
        room.events.add(party.name + " lit the beacon at " + name + (rally
            ? " and rallied " + units(recruits) + "." : ". Ring burden " + before + " → " + room.corruption + "."));
    }

    @PostMapping("/{code}/beacon")
    @Transactional
    public GameView lightBeacon(@PathVariable String code, HttpServletRequest http, @RequestBody SignalRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room,http);
        Party party = activeParty(room,seat,request.characterId());
        signal(room,party,request.name(),request.reward());
        advanceTurn(room);
        save(room);
        return view(room,seat);
    }

    static void forceMarch(Room room, Party party) {
        if (room.rulesVersion < 2 || party.forced || party.moved || party.attacked || party.ringWorn || party.trouble != null)
            throw conflict("Choose a forced march before moving or wearing the Ring.");
        party.forced = true;
        party.movementRemaining += 5;
        party.weary += 3;
        reveal(room,party);
        room.events.add(party.name + " broke cover for a forced march.");
    }

    @PostMapping("/{code}/force-march")
    @Transactional
    public GameView forceMarch(@PathVariable String code, HttpServletRequest http, @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room,http);
        forceMarch(room,activeParty(room,seat,request.characterId()));
        save(room);
        return view(room,seat);
    }

    @PostMapping("/{code}/end-turn")
    @Transactional
    public GameView endTurn(@PathVariable String code, HttpServletRequest http,
                            @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        activeParty(room, seat, request.characterId());
        advanceTurn(room);
        save(room);
        return view(room, seat);
    }

    @PostMapping("/{code}/destroy-ring")
    @Transactional
    public GameView destroyRing(@PathVariable String code, HttpServletRequest http,
                                @RequestBody CharacterRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        Party frodo = activeParty(room, seat, request.characterId());
        if (!"frodo".equals(frodo.id) || !"frodo".equals(room.ringHolder)) {
            throw conflict("Only the Ring-bearer can destroy the Ring.");
        }
        if (!atMountDoom(room, frodo)) {
            throw conflict("The Ring can only be destroyed at Mount Doom.");
        }
        resolveRingDestruction(room, frodo, GameSessionController::rollDie);
        save(room);
        return view(room, seat);
    }

    /**
     * Every living opposing party at Mount Doom fights Frodo once, in turn order, before the
     * Ring can be destroyed. If Frodo falls the Ring is captured; if he survives them all, the
     * Ring is destroyed.
     */
    static void resolveRingDestruction(Room room, Party frodo, IntSupplier d6) {
        List<Party> interceptors = turnOrder(room).stream()
            .filter(party -> party.alive && !party.team.equals(frodo.team) && atMountDoom(room, party))
            .toList();
        if (!interceptors.isEmpty()) {
            reveal(room, frodo);
            interceptors.forEach(party -> reveal(room, party));
            room.events.add(String.join(", ", interceptors.stream().map(party -> party.name).toList())
                + (interceptors.size() == 1 ? " intercepts" : " intercept")
                + " " + frodo.name + " at Mount Doom.");
        }
        for (Party attacker : interceptors) {
            if (!attacker.alive) continue;
            if (room.riskBattles) {
                startAttack(room, attacker, frodo, null, Battle.Tactic.ASSAULT, d6);
                finishAttack(room);
            } else {
                fight(room, attacker, frodo, d6);
            }
            if (!"frodo".equals(room.ringHolder)) return;
        }
        room.ringHolder = "destroyed";
        room.winner = "Free Peoples";
        Chronicle.record(room, "ring-destroyed", frodo.name, null, "on Mount Doom", null);
        room.events.add("The Ring is destroyed in Mount Doom. The Free Peoples win!");
    }

    private static void reveal(Room room, Party party) {
        party.hidden = false;
        party.visibleUntilRound = room.round;
    }

    /** Defending on volcanic ground (Mordor, Mount Doom) costs one pip on every defense die. */
    private static int defenseModifier(Party defender) {
        return "volcanic".equals(defender.terrain) || "mount-doom".equals(defender.terrain) ? -1 : 0;
    }

    /**
     * One lost battle: remove an army unit, or defeat the character once its army is gone.
     * Frodo falling hands the Ring to Sauron.
     */
    static void applyLoss(Room room, Party party) {
        if (!party.alive) return;
        if (party.units > 0) {
            party.units -= 1;
            return;
        }
        int index = turnOrder(room).indexOf(party);
        party.alive = false;
        if (index >= 0 && index < room.turnIndex) room.turnIndex -= 1;
        room.events.add(party.name + " has fallen.");
        if ("frodo".equals(party.id) && "frodo".equals(room.ringHolder)) {
            room.ringHolder = "sauron";
            room.events.add("Sauron's Forces seized the Ring.");
            Chronicle.record(room, "ring-seized", party.name, null, null, null);
        }
    }

    /**
     * Mount Doom is a small area, not a single point: anywhere within this distance counts.
     * Measured in % of map width (2.5 = 25 miles on a 1,000-mile map), in both directions.
     */
    static final double MOUNT_DOOM_REACH = 2.5;

    static final String WILDS = Travel.WILDS;

    /** Distance in % of map width; y is % of height, and the map is half as tall as wide. */
    static double mapDistance(double x1, double y1, double x2, double y2) {
        return Math.hypot(x1 - x2, (y1 - y2) * 0.5);
    }

    static boolean atMountDoom(Room room, Party party) {
        return mapDistance(party.x, party.y, room.mountDoomX, room.mountDoomY) <= MOUNT_DOOM_REACH;
    }

    static final double SNAP_REACH = 0.9;

    static double[] snap(Room room, Party mover, double x, double y) {
        if (room.rulesVersion == 0 || mapDistance(x, y, room.mountDoomX, room.mountDoomY) <= MOUNT_DOOM_REACH)
            return snapToMountDoom(room, x, y);
        double best = SNAP_REACH + 1e-10;
        double[] result = null;
        for (Objective city : room.objectives) {
            double d = mapDistance(x, y, city.x, city.y);
            if (d <= best) {
                result = new double[]{city.x, city.y};
                best = d;
            }
        }
        if (result != null) return result;
        for (Beacon b : beacons(room)) {
            if (b.owner == null && mapDistance(x,y,b.x,b.y) <= best) return new double[]{b.x,b.y};
        }
        for (Party party : room.parties) {
            if (party == mover || !party.alive || (party.hidden && !party.team.equals(mover.team))) continue;
            double d = mapDistance(x, y, party.x, party.y);
            if (d <= best) {
                result = new double[]{party.x, party.y};
                best = d;
            }
        }
        return result == null ? new double[]{x,y} : result;
    }

    /** Destinations on Mount Doom's slopes land on the summit itself, so parties meet there. */
    static double[] snapToMountDoom(Room room, double x, double y) {
        return mapDistance(x, y, room.mountDoomX, room.mountDoomY) <= MOUNT_DOOM_REACH
            ? new double[] {room.mountDoomX, room.mountDoomY} : new double[] {x, y};
    }

    private List<TerrainRegion> regions() {
        return terrainRegions.findByMapKeyAndMapLayerOrderByIdAsc("middle-earth", "middle-earth");
    }

    private static MovementPathCalculator.Result calculateMove(Room room, Party mover, double x, double y,
                                                               List<TerrainRegion> regions) {
        return calculateMove(room, mover.x, mover.y, x, y, regions);
    }

    private static MovementPathCalculator.Result calculateMove(Room room, double fromX, double fromY,
                                                               double x, double y, List<TerrainRegion> regions) {
        return MovementPathCalculator.calculate(fromX, fromY, x, y, room.mapWidthMiles,
            room.mountDoomX, room.mountDoomY, regions);
    }

    /** The road or river march this party can make towards a spot this turn, or null if none helps. */
    static TravelNetwork.Journey journey(Room room, Party mover, double[] target, TravelNetwork.Kind kind,
                                         List<TerrainRegion> regions) {
        TravelNetwork network = TravelNetwork.load("middle-earth");
        TravelNetwork.Wilds wilds = (fromX, fromY, toX, toY) -> {
            MovementPathCalculator.Result leg = calculateMove(room, fromX, fromY, toX, toY, regions);
            return new TravelNetwork.Leg(leg.miles(), leg.movementPoints(), leg.riverCrossings(), leg.segments());
        };
        TravelNetwork.Journey whole = network.route(kind, new TravelNetwork.Trip(mover.x, mover.y, target[0], target[1],
            room.mapWidthMiles, wilds, (x, y) -> TravelNetwork.MILES_PER_POINT,
            new double[] {room.mountDoomX, room.mountDoomY}));
        TravelNetwork.Journey reached = whole == null ? null : network.within(whole, mover.movementRemaining);
        // Mount Doom is only ever reached through the wilds.
        return reached == null || mapDistance(reached.end()[0], reached.end()[1], room.mountDoomX, room.mountDoomY)
            <= MOUNT_DOOM_REACH ? null : reached;
    }

    private static void validateDestination(double x, double y) {
        if (x < 0 || x > 100 || y < 0 || y > 100) {
            throw badRequest("The destination must be on the map.");
        }
    }

    private static boolean isMountainTerrain(String terrain) {
        // "mountains" is the pre-fix key; rooms saved before then may still hold it.
        return "mountain".equals(terrain) || "mountains".equals(terrain);
    }

    /** Mountains and volcanic ground always conceal; forest and Mount Doom use a coin flip. */
    static boolean concealedIn(String terrain, BooleanSupplier coin) {
        if (isMountainTerrain(terrain) || "volcanic".equals(terrain)) return true;
        return isForestTerrain(terrain) && coin.getAsBoolean();
    }

    private static boolean isForestTerrain(String terrain) {
        return "forest".equals(terrain) || "mount-doom".equals(terrain);
    }

    static void advanceIfNoActions(Room room) {
        if (room.winner != null || room.attack != null || room.hold != null) return;
        Party active = currentTurnParty(room);
        // Waiting for an order only on beacon tiles would give away a hidden party's destination.
        if (active.trouble != null || (room.rulesVersion >= 2 && active.hidden) || available(room,active) != null) return;
        boolean canMove = !active.moved && !active.attacked && active.movementRemaining > 0.0001;
        boolean canAttack = !active.attacked && !active.forced && hasAttackTarget(room, active);
        boolean canDestroyRing = "frodo".equals(active.id) && "frodo".equals(room.ringHolder)
            && atMountDoom(room, active);
        if (!canMove && !canAttack && !canDestroyRing && reinforcement(room, active) == null) advanceTurn(room);
    }

    private static boolean hasAttackTarget(Room room, Party party) {
        boolean enemyPartyAtLocation = room.parties.stream().anyMatch(target ->
            target.alive && !target.team.equals(party.team)
                && sameLocation(party.x, party.y, target.x, target.y));
        if (enemyPartyAtLocation) return true;
        return room.objectives.stream().anyMatch(objective ->
            !objective.owner.equals(party.team)
                && sameLocation(party.x, party.y, objective.x, objective.y));
    }

    /** Ends the active party's turn, which regroups if it can, and starts the next one. */
    static void advanceTurn(Room room) {
        finishAttack(room);
        room.hold = null;
        regroup(room, currentTurnParty(room));
        nextTurn(room);
    }

    private static void nextTurn(Room room) {
        List<Party> order = turnOrder(room);
        if (room.turnIndex + 1 < order.size()) {
            room.turnIndex += 1;
            onTurnStart(room);
            return;
        }
        room.round += 1;
        room.turnIndex = 0;
        if (room.turnOrderIds == null || room.turnOrderIds.isEmpty()) {
            room.freePeoplesFirst = !room.freePeoplesFirst;
        }
        for (Party party : room.parties) {
            party.moved = false;
            party.attacked = false;
            party.movementRemaining = Math.max(0, party.movementMax - party.weary);
            party.weary = 0;
            party.forced = false;
            party.trouble = null;
            party.ringWorn = false;
            party.charge = null;
            if (party.onWay) {
                party.hidden = false;
            } else if (party.visibleUntilRound < room.round) {
                party.hidden = concealed(room, party, party.terrain);
            }
        }
        // Carrying the Ring wears on its bearer: the burden grows each round.
        addBurden(room, 1);
        room.events.add("Round " + room.round + " begins. " + currentTurnParty(room).name + " acts first.");
        regrowGarrisons(room);
        onTurnStart(room);
    }

    // ------------------------------------------------------------------ replenishing armies (see Reinforcements)

    /** New games: armies and garrisons of twice the size, which can win units back. */
    static void useReplenishing(Room room) {
        room.replenish = true;
        for (Party party : room.parties) party.units = party.initialUnits *= 2;
        for (Objective city : room.objectives) city.units = city.initialUnits *= 2;
    }

    /**
     * The units a party wins back if its turn ends now: at a stronghold its side holds, after no attack.
     * Only an enemy its side can see there prevents it, so a hidden one is never given away.
     */
    static int regrouping(Room room, Party party) {
        return safeStronghold(room, party) == null ? 0 : Reinforcements.regroup(party.units, capacity(room, party));
    }

    private static Objective safeStronghold(Room room, Party party) {
        if (!room.replenish || !party.alive || party.attacked) return null;
        boolean watched = room.parties.stream().anyMatch(enemy -> enemy.alive && !enemy.hidden && !enemy.team.equals(party.team)
            && sameLocation(party.x, party.y, enemy.x, enemy.y));
        return watched ? null : friendlyStronghold(room, party);
    }

    static int capacity(Room room, Party party) {
        int bonus = room.armyGrowth && !party.ring ? Math.min(4, Math.max(0, (room.round - 1) / 2)) : 0;
        return party.initialUnits + bonus;
    }

    private static Reinforcements.HoldView reinforcement(Room room, Party party) {
        if (!room.armyGrowth || party == null || party.units < 1 || party.forced || party.trouble != null
                || room.winner != null || room.attack != null || room.hold != null) return null;
        Objective city = safeStronghold(room, party);
        return city == null ? null : new Reinforcements.HoldView(city.id, city.name, party.units);
    }

    static void reinforce(Room room, Party party, int count) {
        var offer = reinforcement(room, party);
        if (offer == null || party != currentTurnParty(room)) throw conflict("You cannot reinforce here.");
        if (count < 1 || count > offer.units()) throw badRequest("Choose between 1 and " + offer.units() + " units.");
        Objective city = objectiveById(room, offer.castleId());
        party.units -= count;
        city.units += count;
        party.ringWorn = false;
        reveal(room, party);
        room.events.add(party.name + " left " + units(count) + " to defend " + city.name + ".");
        // This replaces regrouping. End the turn without granting fresh units.
        nextTurn(room);
    }

    @PostMapping("/{code}/reinforce")
    @Transactional
    public GameView reinforce(@PathVariable String code, HttpServletRequest http, @RequestBody HoldRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        reinforce(room, turnParty(room, seat, request.characterId()), request.units());
        save(room);
        return view(room, seat);
    }

    private static Objective friendlyStronghold(Room room, Party party) {
        return room.objectives.stream().filter(city -> city.owner.equals(party.team)
            && sameLocation(party.x, party.y, city.x, city.y)).findFirst().orElse(null);
    }

    private static void regroup(Room room, Party party) {
        int back = regrouping(room, party);
        if (back == 0) return;
        party.units += back;
        // Everyone reads the events, so a hidden party regroups in silence.
        if (!party.hidden) {
            room.events.add(party.name + " regrouped at " + friendlyStronghold(room, party).name + (party.units > party.initialUnits ? " and gained " : " and won back ") + units(back) + ".");
        }
    }

    /** Every second round, each garrison below its starting size wins back a unit for whoever holds it. */
    private static void regrowGarrisons(Room room) {
        if (!room.replenish || room.round % Reinforcements.GARRISON_ROUNDS != 1) return;
        List<Objective> grown = room.objectives.stream().filter(city -> city.units < city.initialUnits).toList();
        if (grown.isEmpty()) return;
        grown.forEach(city -> city.units += 1);
        room.events.add("Garrisons win back 1 unit: " + String.join(", ", grown.stream().map(city -> city.name).toList()) + ".");
    }

    /** The captor of a stronghold leaves some of its units, or none, to hold it. */
    static void applyHold(Room room, Party party, int count) {
        if (room.hold == null || !room.hold.holderId.equals(party.id)) throw conflict("There is no captured stronghold to hold.");
        if (count < 0 || count > party.units) throw badRequest("Leave between 0 and " + party.units + " units.");
        Objective city = objectiveById(room, room.hold.castleId);
        room.hold = null;
        if (count > 0) {
            party.units -= count;
            city.units += count;
            room.events.add(party.name + " left " + units(count) + " to hold " + city.name + ".");
        }
        finishAction(room, party);
    }

    record HoldRequest(String characterId, int units) {}

    @PostMapping("/{code}/hold")
    @Transactional
    public GameView hold(@PathVariable String code, HttpServletRequest http, @RequestBody HoldRequest request) {
        Room room = requireActiveGame(code);
        String seat = authenticate(room, http);
        applyHold(room, activeParty(room, seat, request.characterId()), request.units());
        save(room);
        return view(room, seat);
    }

    private static Reinforcements.HoldView holdView(Room room, Party party) {
        if (party == null || room.hold == null || !room.hold.holderId.equals(party.id)) return null;
        return new Reinforcements.HoldView(room.hold.castleId, objectiveById(room, room.hold.castleId).name, party.units);
    }

    private Room requireActiveGame(String code) {
        Room room = loadRoom(code);
        if (!"campaign".equals(room.status)) throw conflict("The campaign has not started.");
        if (room.winner != null) throw conflict("The campaign is over. " + room.winner + " won.");
        return room;
    }

    /** The party whose turn it is, once any trouble on the road is dealt with. */
    private Party activeParty(Room room, String seat, String characterId) {
        Party party = turnParty(room, seat, characterId);
        if (party.trouble != null) throw conflict("First decide what to do about the trouble on the " + party.trouble.name + ".");
        // Doing anything but press an attack ends it.
        finishAttack(room);
        return party;
    }

    private Party turnParty(Room room, String seat, String characterId) {
        Party party = room.parties.stream()
            .filter(item -> item.id.equals(seat))
            .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                "This device does not hold a character seat in this game."));
        if (!party.alive) throw conflict("This character has been defeated.");
        room.clock.requireControl(seat);
        Party active = currentTurnParty(room);
        if (!active.id.equals(party.id)) throw conflict("It is not your party's turn.");
        if (characterId == null || !party.id.equals(characterId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only command your assigned character.");
        }
        return party;
    }

    private Room loadRoom(String code) {
        String normalized = code.toUpperCase(Locale.ROOT);
        GameSession session = games.findById(normalized)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Game code not found."));
        if (GameSession.IRON_THRONE.equals(session.getGameType())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That code is for a game of The Iron Throne.");
        }
        if (session.getGameType() != null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That code is for another campaign.");
        }
        try {
            Room room = objectMapper.readValue(session.getState(), Room.class);
            hashLegacySecrets(room);
            return room;
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                "Could not read the saved game session.", error);
        }
    }

    /** Rooms saved before secrets were hashed hold them in plain text; hash them on load. */
    static void hashLegacySecrets(Room room) {
        if (room.hostToken != null) {
            if (room.hostTokenHash == null) room.hostTokenHash = SeatSessions.hash(room.hostToken);
            room.hostToken = null;
        }
        for (Party party : room.parties) {
            if (party.playerToken != null) {
                if (party.playerTokenHash == null) party.playerTokenHash = SeatSessions.hash(party.playerToken);
                party.playerToken = null;
            }
        }
    }

    private boolean syncClock(Room room) {
        return "campaign".equals(room.status) && room.winner == null
            && room.clock.sync(room.round, currentTurnParty(room).id, System.currentTimeMillis());
    }

    private void timeout(String code, int round, String seat, long due) {
        transactions.executeWithoutResult(status -> {
            Room room = loadRoom(code);
            if (!("campaign".equals(room.status) && room.winner == null) || !room.clock.expired(round, seat, due, System.currentTimeMillis())
                || room.round != round || !seat.equals(currentTurnParty(room).id)) return;
            var player = currentTurnParty(room);
            if (room.clock.effectiveBot(seat,player.bot) != null) return;
            room.clock.miss(room.events);
            if (room.clock.covered.contains(seat)) room.access.alert(seat,"cover");
            finishBot(room, player);
        });
    }

    private void save(Room room) {
        boolean changed = syncClock(room);
        String code = room.code;
        if (push != null) push.saved(code,"game",pushState(room),changed,
            () -> pushState(loadRoom(code)), (id,sub) -> transactions.executeWithoutResult(tx -> {
                Room fresh = loadRoom(code);
                if (fresh.access.subscriptions.remove(id,sub)) save(fresh);
            }));
        Chronicle.update(room);
        try {
            games.save(new GameSession(room.code, objectMapper.writeValueAsString(room)));
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                "Could not save the game session.", error);
        }
        scheduleBots(room);
        requestRetelling(room);
    }

    /** Asks the optional AI writer to retell new chronicle drafts. */
    private void requestRetelling(Room room) {
        if (!chronicleAi.enabled()) return;
        for (Chronicle.Entry entry : room.chronicle) {
            if (!"draft".equals(entry.source)) continue;
            int round = entry.round;
            chronicleAi.retell(room.code, entry, text -> BotScheduler.withLock(room.code, () -> {
                transactions.executeWithoutResult(status -> {
                    Room fresh;
                    try {
                        fresh = loadRoom(room.code);
                    } catch (ResponseStatusException gone) {
                        return;
                    }
                    fresh.chronicle.stream().filter(item -> item.round == round && "draft".equals(item.source))
                        .findFirst().ifPresent(item -> {
                            item.text = text;
                            item.source = "ai";
                            save(fresh);
                        });
                });
                return null;
            }));
        }
    }

    static GameView view(Room room, String seat) {
        boolean host = SeatSessions.HOST_SEAT.equals(seat);
        Party ownParty = room.parties.stream()
            .filter(party -> party.id.equals(seat))
            .findFirst().orElse(null);
        if (!host && ownParty == null && !"lobby".equals(room.status)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A seat on this device is required to view this campaign.");
        }
        String ownTeam = host ? null : ownParty == null ? null : ownParty.team;
        List<PartyView> partyViews = "lobby".equals(room.status) && !host ? List.of() : room.parties.stream()
            .map(party -> {
                // Terrain and this turn's action state would hint at a hidden party's position
                // or activity, so they are withheld along with its coordinates.
                boolean hidden = party.hidden && (host || ownTeam == null || !ownTeam.equals(party.team));
                return new PartyView(
                    party.id, party.name, party.team, party.army, hidden ? null : party.units,
                    party.initialUnits, hidden ? null : party.x, hidden ? null : party.y,
                    hidden ? null : party.movementRemaining, party.movementMax, party.attackBoost,
                    party.armorClass, party.ring && "frodo".equals(room.ringHolder), party.alive,
                    party.hidden, party.playerName, hidden ? null : party.moved,
                    hidden ? null : party.attacked, hidden ? null : party.terrain, party.bot,
                    heroView(room, party.name, party), party.ringWorn,
                    hidden ? null : Travel.March.view(party.march, host || ownTeam == null || !ownTeam.equals(party.team)),
                    party == ownParty ? Travel.Trouble.view(party.trouble, room.riskBattles) : null,
                    !hidden && party.shaken, hidden ? 0 : party.weary, capacity(room, party)
                );
            }).toList();
        List<SeatView> seatViews = room.parties.stream()
            .map(party -> new SeatView(party.id, party.name, party.team, party.army,
                party.initialUnits, party.playerName, seatTaken(party),
                representatives(party), party.bot,
                representatives(party).stream().map(leader -> heroView(room, leader, null)).toList()))
            .toList();
        Party active = "campaign".equals(room.status) ? currentTurnParty(room) : null;
        String activeCharacter = active == null ? null : active.id;
        String team = active == null ? null : active.team;
        List<ObjectiveView> objectiveViews = room.objectives.stream()
            .map(city -> new ObjectiveView(city.id, city.name, city.x, city.y, city.owner, city.armorClass,
                city.units, city.initialUnits))
            .toList();
        return new GameView(room.code, room.status, room.mapWidthMiles, room.round, team,
            activeCharacter, room.ringHolder, room.winner, partyViews, objectiveViews,
            List.copyOf(room.events), seatViews, host, ownParty == null ? null : ownParty.id,
            room.hostName, room.createdAt, room.mountDoomX, room.mountDoomY, MOUNT_DOOM_REACH,
            room.lastBattle, room.chatMode == null ? ChatService.TEXT : room.chatMode,
            room.corruption, BURDEN_MAX, room.eyeAlert,
            room.chronicle.stream().map(entry -> new ChronicleView(entry.round, entry.text,
                "ai".equals(entry.source), entry.last)).toList(),
            Heroes.BY_LEADER.keySet().stream().map(leader -> heroView(room, leader, null)).toList(), room.rulesVersion,
            ownParty == null ? null : room.access.stops.get(ownParty.id), room.clock.view(seat),
            beacons(room), ownParty != null && ownParty.forced, room.riskBattles,
            ownParty != null && ownParty == active && room.winner == null ? attackOptions(room, ownParty) : List.of(),
            room.winner == null ? pressView(room, ownParty) : null, room.replenish,
            ownParty != null && ownParty == active && room.winner == null ? regrouping(room, ownParty) : 0,
            room.winner == null ? holdView(room, ownParty) : null, room.armyGrowth,
            ownParty == active ? reinforcement(room, ownParty) : null);
    }

    /** A leader's ability; with a party, also whether it has been used or readied. */
    static HeroView heroView(Room room, String leader, Party party) {
        Heroes.Ability ability = Heroes.BY_LEADER.get(leader);
        if (ability == null) return null;
        return new HeroView(leader, ability.key(), ability.title(), ability.text(room.riskBattles), ability.active(),
            party != null && party.abilityUsed, party != null && ability.key().equals(party.charge));
    }

    /**
     * The seat this request acts as: "host", a character id, or null when it names none.
     * A named seat must be backed by that seat's cookie on this device.
     */
    static String authenticate(Room room, HttpServletRequest http) {
        String seat = SeatSessions.requestedSeat(http);
        if (seat == null) return null;
        String expectedHash = SeatSessions.HOST_SEAT.equals(seat) ? room.hostTokenHash
            // An unclaimed seat has no hash; findFirst() on a mapped null would throw.
            : room.parties.stream().filter(party -> party.id.equals(seat))
                .findFirst().map(party -> party.playerTokenHash).orElse(null);
        if (!SeatSessions.matches(SeatSessions.cookieSecret(http, seat), expectedHash)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "This device does not hold that seat. Rejoin from the device you joined with.");
        }
        return seat;
    }

    private static void requireHost(String seat) {
        if (!SeatSessions.HOST_SEAT.equals(seat)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can start the campaign.");
        }
    }

    static List<Party> roster(int players) {
        List<Party> roster = new ArrayList<>(ROSTER);
        if (players == 8) roster.addAll(EXPANSION_ROSTER);
        return roster;
    }

    static List<Objective> objectives(int players) {
        List<Objective> objectives = new ArrayList<>(OBJECTIVES);
        if (players == 8) objectives.addAll(EXPANSION_OBJECTIVES);
        return objectives;
    }

    /** The leaders this party may be represented by; parties without alternatives keep their own. */
    static List<String> representatives(Party party) {
        return REPRESENTATIVES.getOrDefault(party.id, List.of(party.name));
    }

    /** Renames the party to its chosen representative; null keeps the current one. */
    static void chooseRepresentative(Party party, String representative) {
        if (representative == null || representative.isBlank()) return;
        String choice = representative.trim();
        if (!representatives(party).contains(choice)) {
            throw badRequest(choice + " cannot represent the " + party.army + ".");
        }
        party.name = choice;
    }

    static List<Party> turnOrder(Room room) {
        if (room.turnOrderIds != null && !room.turnOrderIds.isEmpty()) {
            List<Party> order = new ArrayList<>();
            for (String id : room.turnOrderIds) {
                Party party = room.parties.stream().filter(item -> item.id.equals(id)).findFirst().orElse(null);
                if (party != null && party.alive) order.add(party);
            }
            return order;
        }
        List<Party> order = new ArrayList<>();
        String first = room.freePeoplesFirst ? "Free Peoples" : "Sauron's Forces";
        String second = room.freePeoplesFirst ? "Sauron's Forces" : "Free Peoples";
        room.parties.stream().filter(party -> party.alive && first.equals(party.team)).forEach(order::add);
        room.parties.stream().filter(party -> party.alive && second.equals(party.team)).forEach(order::add);
        return order;
    }

    private static Party currentTurnParty(Room room) {
        return turnOrder(room).get(room.turnIndex);
    }

    private static String activeTeam(Room room) {
        return currentTurnParty(room).team;
    }

    private static void checkVictory(Room room) {
        if ("sauron".equals(room.ringHolder)) room.winner = "Sauron's Forces";
        else if (room.objectives.stream().allMatch(city -> "Sauron's Forces".equals(city.owner))) {
            room.winner = "Sauron's Forces";
        }
    }

    static int rollDie() {
        return RANDOM.nextInt(6) + 1;
    }

    static boolean sameLocation(double x1, double y1, double x2, double y2) {
        return Math.hypot(x1 - x2, y1 - y2) < 0.5;
    }

    // ------------------------------------------------------------------ table talk (ChatService)

    @GetMapping("/{code}/chat")
    public List<ChatService.MessageView> chatMessages(@PathVariable String code, HttpServletRequest http,
                                                      @RequestParam(required = false) Long since) {
        Room room = loadRoom(code);
        chatSpeaker(room, http);
        return chat.messages(room.code, room.chatMode, since);
    }

    @PostMapping("/{code}/chat")
    public ChatService.MessageView sendChat(@PathVariable String code, HttpServletRequest http,
                                            @RequestBody ChatRequest request) {
        Room room = loadRoom(code);
        return chat.send(room.code, room.chatMode, chatSpeaker(room, http), request.text());
    }

    @PostMapping("/{code}/voice/join")
    public ChatService.VoiceView joinVoice(@PathVariable String code, HttpServletRequest http,
                                           @RequestBody VoiceJoinRequest request) {
        Room room = loadRoom(code);
        return chat.joinVoice(room.code, room.chatMode, chatSpeaker(room, http), Boolean.TRUE.equals(request.muted()));
    }

    @PostMapping("/{code}/voice/leave")
    public void leaveVoice(@PathVariable String code, HttpServletRequest http) {
        Room room = loadRoom(code);
        chat.leaveVoice(room.code, chatSpeaker(room, http).seat());
    }

    @PostMapping("/{code}/voice/signal")
    public void voiceSignal(@PathVariable String code, HttpServletRequest http, @RequestBody VoiceSignalRequest request) {
        Room room = loadRoom(code);
        chat.signal(room.code, room.chatMode, chatSpeaker(room, http).seat(), request.to(), request.kind(), request.data());
    }

    @GetMapping("/{code}/voice")
    public ChatService.VoiceView pollVoice(@PathVariable String code, HttpServletRequest http,
                                           @RequestParam(defaultValue = "0") long since) {
        Room room = loadRoom(code);
        return chat.pollVoice(room.code, room.chatMode, chatSpeaker(room, http).seat(), since);
    }

    /** Only seat holders (the host and players) may chat. */
    private ChatService.Speaker chatSpeaker(Room room, HttpServletRequest http) {
        String seat = authenticate(room, http);
        if (seat == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Take a seat to join the conversation.");
        if (SeatSessions.HOST_SEAT.equals(seat)) return new ChatService.Speaker(seat, room.hostName + " (host)", null);
        Party party = party(room, seat);
        String player = party.playerName == null ? party.name : party.playerName;
        return new ChatService.Speaker(seat, player + " · " + party.name, party.team);
    }

    record ChatRequest(String text) {}
    record VoiceJoinRequest(Boolean muted) {}
    record VoiceSignalRequest(String to, String kind, String data) {}

    private static Party party(Room room, String characterId) {
        return room.parties.stream().filter(item -> item.id.equals(characterId)).findFirst()
            .orElseThrow(() -> badRequest("Choose a valid character seat."));
    }

    private static Place findPlace(List<Place> mapPlaces, String name) {
        return mapPlaces.stream().filter(place -> name.equals(place.getName())).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                "The map is missing the seeded location " + name + "."));
    }

    private String generateCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder code = new StringBuilder(CODE_LENGTH);
            for (int index = 0; index < CODE_LENGTH; index++) {
                code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            if (!games.existsById(code.toString())) return code.toString();
        }
        throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
            "Could not generate an available game code.");
    }

    private static String cleanName(String name) {
        if (name == null || name.isBlank()) throw badRequest("Enter a player name.");
        String clean = name.trim();
        if (clean.length() > 30) throw badRequest("Player names must be 30 characters or fewer.");
        return clean;
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private record CreateGameRequest(String playerName, Double mapWidthMiles, Integer players, String chatMode, boolean signals) {}
    private record JoinGameRequest(String playerName, String characterId, String representative) {}
    private record CharacterRequest(String characterId) {}
    /** {@code way} is "wilds", "road" or "river"; older pages leave it out and go through the wilds. */
    private record MoveRequest(String characterId, double x, double y, String way) {}
    private record TroubleRequest(String characterId, boolean pressOn) {}
    private record MovementPreviewView(double x, double y, double miles, double movementPoints, double remaining,
                                       int riverCrossings, String destinationTerrain,
                                       List<MovementSegmentView> segments, List<WayOptionView> ways) {}
    /** One way to make a move. When it isn't complete, x and y are as far as the party gets this turn. */
    private record WayOptionView(String way, String name, double x, double y, double miles, double movementPoints,
                                 double remaining, int riverCrossings, boolean complete,
                                 List<MovementSegmentView> segments, List<double[]> path, List<double[]> wholePath) {}
    private record MovementSegmentView(String terrain, double miles, double movementPoints) {}
    private record AttackRequest(String characterId, String targetId, String tactic) {}
    private record BotRequest(String characterId, String difficulty, String representative) {}
    record SeatView(String id, String name, String team, String army, int initialUnits,
                           String playerName, boolean connected, List<String> representatives, String bot,
                           List<HeroView> abilities) {}
    record HeroView(String leader, String key, String title, String text, boolean active, boolean used, boolean readied) {}
    record ChronicleView(int round, String text, boolean ai, boolean last) {}
    record PartyView(String id, String name, String team, String army, Integer units,
                             int initialUnits, Double x, Double y, Double movementRemaining,
                             double movementMax, int attackBoost, int armorClass, boolean ring,
                             boolean alive, boolean hidden, String playerName,
                             Boolean moved, Boolean attacked, String terrain, String bot,
                             HeroView ability, boolean ringWorn, Travel.MarchView march,
                             Travel.TroubleView trouble, boolean shaken, int weary, int capacity) {}
    record ObjectiveView(String id, String name, double x, double y, String owner,
                                 int armorClass, int units, int initialUnits) {}
    record GameView(String code, String status, double mapWidthMiles, int round,
                            String activeTeam, String activeCharacter, String ringHolder,
                            String winner, List<PartyView> parties, List<ObjectiveView> objectives,
                            List<String> events, List<SeatView> seats, boolean host,
                            String ownCharacterId, String hostName, String createdAt,
                            double mountDoomX, double mountDoomY, double mountDoomReach,
                            BattleLog lastBattle, String chatMode, int corruption, int burdenMax,
                            EyeAlert eyeAlert, List<ChronicleView> chronicle, List<HeroView> heroes, int rulesVersion, GameAccess.Stop stop, TurnClock.View clock, List<Beacon> beacons, boolean forced,
                            boolean riskBattles, List<AttackOption> attackOptions, PressView press,
                            boolean replenish, int regroup, Reinforcements.HoldView hold,
                            boolean armyGrowth, Reinforcements.HoldView reinforce) {}

    // ignoreUnknown keeps rooms saved with the retired ringInterceptionDefenderId field loadable.
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Room {
        public int rulesVersion;
        /** Risk-style battles (see Battle.clash). Games from before them keep their old dice. */
        public boolean riskBattles;
        /** The attack its attacker may still press; null when there is none. */
        public Battle.Attack attack;
        /** Bigger armies and garrisons that win units back (see Reinforcements). Older games keep theirs. */
        public boolean replenish;
        public boolean armyGrowth;
        /** A stronghold just captured, where the captor may still leave units; null when there is none. */
        public Reinforcements.Hold hold;
        /** Clashes rolled since this game was loaded, which no screen has shown yet. */
        transient int freshClashes;
        public java.util.Map<String,String> signals = new java.util.HashMap<>();
        public TurnClock clock = new TurnClock();
        public GameAccess access = new GameAccess();
        public String code;
        public String status;
        /** SHA-256 of the host's seat secret. */
        public String hostTokenHash;
        /** Plain-text secret from older saves; hashed and cleared on load. */
        @JsonInclude(JsonInclude.Include.NON_NULL)
        public String hostToken;
        public String hostName;
        public String createdAt;
        public double mapWidthMiles;
        public double mountDoomX;
        public double mountDoomY;
        public int round;
        public int turnIndex;
        public boolean freePeoplesFirst;
        public List<String> turnOrderIds;
        public String ringHolder;
        public String winner;
        public List<Party> parties = new ArrayList<>();
        public List<Objective> objectives = new ArrayList<>();
        public List<String> events = new ArrayList<>();
        /** The most recent battle's dice, shown to every player. */
        public BattleLog lastBattle;
        /** Counts battles so clients can tell a new roll from one they've already shown. */
        public int battleCount;
        /** Table talk the host chose: off, text, voice or both (null on older saves: text). */
        public String chatMode;
        /** The Ring's burden, 0 to 12. */
        public int corruption;
        /** The latest time the Eye woke, for every screen to show once. */
        public EyeAlert eyeAlert;
        public int alertCount;
        /** Named places, for telling where battles happened. */
        public List<Landmark> landmarks = new ArrayList<>();
        public List<Chronicle.Fact> roundFacts = new ArrayList<>();
        public List<Chronicle.Entry> chronicle = new ArrayList<>();
        /** The last round the chronicle has told; null on saves from before the chronicle. */
        public Integer chronicledThrough;
    }

    public static class EyeAlert {
        public int id;
        public int level;
        public String title;
        public String text;
        public int round;

        public EyeAlert() {}

        EyeAlert(int id, int level, String title, String text, int round) {
            this.id = id;
            this.level = level;
            this.title = title;
            this.text = text;
            this.round = round;
        }
    }

    public static class Landmark {
        public String name;
        public double x;
        public double y;
        public int tier;

        public Landmark() {}

        Landmark(String name, double x, double y, int tier) {
            this.name = name;
            this.x = x;
            this.y = y;
            this.tier = tier;
        }
    }

    public static class BattleLog {
        public int id;
        public int round;
        public String attackerId;
        public String attacker;
        public int attackerUnits;
        public int attackerInitialUnits;
        public boolean attackerFell;
        public String defenderId;
        public String defender;
        public Integer defenderUnits;
        public Integer defenderInitialUnits;
        public boolean defenderFell;
        public List<Integer> attackerDice = new ArrayList<>();
        public List<Integer> defenderDice = new ArrayList<>();
        public int attackerLosses;
        public int defenderLosses;
        public int attackerTotal;
        public int defenderTotal;
        /** For stronghold attacks: whether it was captured; null for battles between parties. */
        public Boolean captured;
        /** Heroes' abilities and the Eye's effects on this battle. */
        public List<String> notes = new ArrayList<>();
        /** Every clash of a Risk-style attack, in order; empty in games from before them. */
        public List<Battle.Clash> clashes = new ArrayList<>();
        /** The attacker may still press this attack. */
        public boolean open;
        /** Units each side brought to a Risk-style attack. */
        public int attackerStart;
        public int defenderStart;
        public String tactic;

        public BattleLog() {}

        /** A Risk-style attack, before its first clash. */
        static BattleLog start(Room room, Party attacker, Party defender, Objective city, Battle.Tactic tactic) {
            BattleLog log = new BattleLog();
            log.id = ++room.battleCount;
            log.round = room.round;
            log.attackerId = attacker.id;
            log.attacker = attacker.name;
            log.attackerInitialUnits = attacker.initialUnits;
            log.attackerStart = attacker.units;
            log.defenderId = defender != null ? defender.id : city.id;
            log.defender = defender != null ? defender.name : city.name;
            log.defenderInitialUnits = defender != null ? defender.initialUnits : city.initialUnits;
            log.defenderStart = defender != null ? defender.units : city.units;
            log.captured = defender != null ? null : false;
            log.tactic = tactic == Battle.Tactic.ASSAULT ? null : tactic.label;
            return log;
        }

        /** Adds a clash; the losses and survivors are those of the whole attack so far. */
        void add(Battle.Clash clash) {
            clashes.add(clash);
            attackerDice = clash.attackerDice();
            defenderDice = clash.defenderDice();
            attackerLosses += clash.attackerLosses();
            defenderLosses += clash.defenderLosses();
            attackerUnits = clash.attackerUnits();
            defenderUnits = clash.defenderUnits();
            attackerFell = clash.attackerFell();
            if (captured != null) captured = clash.defenderFell();
            else defenderFell = clash.defenderFell();
        }

        /** Recorded after casualties, so unit counts are the survivors. */
        static BattleLog of(Room room, Party attacker, String defenderId, String defenderName,
                            Integer defenderUnits, Integer defenderInitialUnits, boolean defenderFell,
                            Battle.Result result, Boolean captured) {
            BattleLog log = new BattleLog();
            log.id = ++room.battleCount;
            log.round = room.round;
            log.attackerId = attacker.id;
            log.attacker = attacker.name;
            log.attackerUnits = attacker.units;
            log.attackerInitialUnits = attacker.initialUnits;
            log.attackerFell = !attacker.alive;
            log.defenderId = defenderId;
            log.defender = defenderName;
            log.defenderUnits = defenderUnits;
            log.defenderInitialUnits = defenderInitialUnits;
            log.defenderFell = defenderFell;
            log.attackerDice = new ArrayList<>(result.attackerDice());
            log.defenderDice = new ArrayList<>(result.defenderDice());
            log.attackerLosses = result.attackerLosses();
            log.defenderLosses = result.defenderLosses();
            log.attackerTotal = result.attackerTotal();
            log.defenderTotal = result.defenderTotal();
            log.captured = captured;
            return log;
        }
    }

    public static class Party {
        public String id;
        public String name;
        public String team;
        public String army;
        public int units;
        public int initialUnits;
        public String startingPlace;
        public double x;
        public double y;
        public boolean ring;
        public int movementMax;
        public double movementRemaining;
        public int attackBoost;
        public int armorClass = 10;
        public String playerName;
        /** "easy" or "hard" when a bot plays this party; null for a person. */
        public String bot;
        /** SHA-256 of this seat's secret; null while the seat is open. */
        public String playerTokenHash;
        /** Plain-text secret from older saves; hashed and cleared on load. */
        @JsonInclude(JsonInclude.Include.NON_NULL)
        public String playerToken;
        public boolean alive = true;
        public boolean hidden;
        public boolean moved;
        public boolean attacked;
        public String terrain = "plains";
        public int visibleUntilRound = -1;
        /** Once-per-game ability spent (or Gandalf's ward used). */
        public boolean abilityUsed;
        /** An ability readied for this turn's attack (charge, dead, voice). */
        public String charge;
        /** The Ring-bearer wears the Ring this round. */
        public boolean ringWorn;
        public boolean forced;
        /** Took a road or river this turn, so everyone sees it until its next turn. */
        public boolean onWay;
        /** The last road or river march; null after a move through the wilds. */
        public Travel.March march;
        /** Trouble on the road waiting for this player's answer; nothing else can be done until then. */
        public Travel.Trouble trouble;
        /** One fewer die in the next battle, after trouble on a road or river. */
        public boolean shaken;
        /** Movement points missing from the next turn, after trouble on a road or river. */
        public int weary;

        public Party() {}

        Party(String id, String name, String team, String army, int units,
              String startingPlace, boolean ring, int movementMax) {
            this.id = id;
            this.name = name;
            this.team = team;
            this.army = army;
            this.units = units;
            this.initialUnits = units;
            this.startingPlace = startingPlace;
            this.ring = ring;
            this.movementMax = movementMax;
            this.movementRemaining = movementMax;
        }

        Party copyAt(double x, double y) {
            Party copy = new Party(id, name, team, army, initialUnits, startingPlace, ring, movementMax);
            copy.x = x;
            copy.y = y;
            return copy;
        }
    }

    public static class Objective {
        public String id;
        public String name;
        public String placeName;
        public double x;
        public double y;
        public String owner;
        public int armorClass = 12;
        /** The garrison: one die per unit when attacked, one lost per battle the walls lose. */
        public int units;
        public int initialUnits;

        public Objective() {}

        Objective(String id, String name, String placeName, String owner, int units) {
            this.id = id;
            this.name = name;
            this.placeName = placeName;
            this.owner = owner;
            this.units = units;
            this.initialUnits = units;
        }

        Objective copyAt(double x, double y) {
            Objective copy = new Objective(id, name, placeName, owner, initialUnits);
            copy.x = x;
            copy.y = y;
            return copy;
        }
    }

}
