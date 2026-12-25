# Wargames Map

A first playable map prototype using Vue 3 and a Java Spring Boot API.

## Run locally

Start the Java API (requires Java 17+ and Maven):

```sh
cd backend
mvn spring-boot:run
```

The API stores data in a file-backed H2 database at `backend/data/wargames.mv.db`.
The database is created and seeded on first startup with original and
alternate-name Book of Mormon campaigns, plus Lord of the Rings map locations,
routes, and events. Place records include their map layer so the same campaign
can store separate artwork and tile-map coordinates. The Adventure campaign
(`book-of-mormon-adventure`) uses the original map coordinates with alternate
place names. Set
`DATABASE_URL`, `DATABASE_USERNAME`, or `DATABASE_PASSWORD` to configure the H2 connection.

In another terminal, start the Vue app (requires Node 20+):

```sh
cd frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal. The frontend proxies `/api` to the Java server on port 8080.

## Host a game for family and friends

`scripts/play.ps1` runs the whole game from this computer and shares it for free:

```powershell
.\scripts\play.ps1
```

It builds the Vue app into the Spring Boot jar (so the page and `/api` share one
address, which the seat cookies need), starts the server on port 8080, and opens
a free [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/).
Share the printed `https://….trycloudflare.com` link; it changes on every run.
Saved games stay in `backend/data`, so a game can continue across runs. The
script offers to install `cloudflared` with winget if it is missing. Press
Ctrl+C to stop both the tunnel and the server. Stop any `mvn spring-boot:run`
first, since only one server can open the database at a time.

For a link that stays the same every time, use Tailscale Funnel instead (free
Tailscale account required):

```powershell
.\scripts\play-tailscale.ps1
```

This is the same as `.\scripts\play.ps1 -Tunnel tailscale`. It offers to
install Tailscale with winget, signs you in if needed, and prints
`https://<computer>.<tailnet>.ts.net`. The first time, Tailscale may print a
`login.tailscale.com` link to turn on Funnel for your account; open it and
approve. To change the link, rename the computer in the Tailscale admin
console (for example to `wargames`); the tailnet part can be changed to one
of the names Tailscale offers in its DNS settings. Your family just opens the
link; they do not need Tailscale.

- `-LocalOnly` skips the tunnel; players on the same Wi-Fi use the printed
  `http://192.168.x.x:8080` address (allow Java through Windows Firewall if needed).
- `-SkipBuild` reuses the last built jar.

Server output goes to `backend/data/server.log`. The map editor stays read-only
unless `MAP_EDITOR_TOKEN` is set.

## Deploy free on Render (always reachable)

The game can run on [Render](https://render.com)'s free plan at
`https://<name>.onrender.com`, with saved games in a free
[Neon](https://neon.tech) Postgres database (Render's free servers erase local
files on restart). `Dockerfile` builds the whole game into one image and
`render.yaml` describes the service.

1. **Neon:** sign up, create a project, and open **Connect**. Note the host,
   database, user, and password from the connection string
   `postgresql://<user>:<password>@<host>/<database>?sslmode=require`.
2. **GitHub:** push this repository (Render deploys from it).
3. **Render:** sign up with GitHub, choose **New → Blueprint**, pick this
   repository, and fill in the three values it asks for:
   - `DATABASE_URL` = `jdbc:postgresql://<host>/<database>?sslmode=require`
   - `DATABASE_USERNAME` = `<user>`
   - `DATABASE_PASSWORD` = `<password>`
4. Wait for the first build (several minutes), then open the
   `https://….onrender.com` link. For the existing shared game use `https://wargames-adqa.onrender.com`. You can also add your own domain under **Settings → Custom Domains**.

Every push to the main branch redeploys. On the free plan the server sleeps
after about 15 minutes with no visitors and takes up to a minute to wake on
the next visit; it stays awake while a game page is open. The map editor stays
read-only unless you add a `MAP_EDITOR_TOKEN` environment variable.

## Play a campaign

The default page is the War of the Ring lobby. Choose **Host a game** on a laptop,
set a display name, map scale and player count, and share the generated game
code or link. **6 players** is the classic game; **8 players** adds the
expansion: the Elves (Free Peoples, from Lothlórien) and the Ringwraiths
(Sauron's Forces, led by the Witch-king from Minas Morgul), each with 6 units
and a home stronghold with a garrison of 4. In new games the Hobbits start with 3 units in Classic and 4 in Fires of Middle-earth
(Khamûl 4, Théoden and Saruman 6, Aragorn and Sauron 8).

Each player's first campaign opens on a seven-page illustrated tutorial
(`frontend/src/WotrTutorial.vue`), also behind **How to play** (**?** on phones).
A leader who falls is out of the turn order at once: if they fall on their own turn,
the next in line starts theirs. In the Iron Throne a leader who dies on their own
turn ends it, and the heir acts next round. In both games the map's **Follow**
button makes the camera track each turn and dive into battles; it starts off, and
each screen keeps its own choice.
Players open the same app on their phones, enter the code, and claim one of the
character seats. Some parties let the player pick who represents them: the
Hobbits are led by Frodo (default), Sam, Merry or Pippin; Rohan by Théoden,
Éowyn or Éomer; the Fellowship by Aragorn, Gandalf or Gimli; the Elves by
Galadriel, Legolas or Arwen. Whoever leads the Hobbits is the Ring-bearer. The
host can start after every seat is filled.
Everyone in a game can open a short rule sheet from the **Rules** button in
the header.

- **Joining:** the lobby shows a QR code for the join link; scan it with a phone
  camera. (On a local test, open the host page from the network address so the
  code points somewhere phones can reach.)
- **While you were away:** when your turn starts, a card lists what happened
  since your last turn ended on this device.
- **Sound effects:** dice, battle clashes, a horn for a captured stronghold,
  and themes for the Ring's fate are synthesized in the browser (no audio
  files). They're off by default; the speaker button in the header has separate
  **Music** and **Sound effects** switches for that device, in both games.
- **Strongholds** show as keeps in their owner's color with one pip per
  garrison unit (hollow pips are lost units).
- **TV mode** (host only): a larger, full-screen view whose map glides to the
  active party each turn, with a bigger battle card. Hidden parties show the
  whole map.

Character portraits are optional. Put full-size square originals in
`assets/portraits/` (kept out of git and deploys), named after the leader in
lowercase without accents: `frodo.png`, `sam.png`, `merry.png`, `pippin.png`,
`theoden.png`, `eowyn.png`, `eomer.png`, `aragorn.png`, `gandalf.png`,
`gimli.png`, `galadriel.png`, `legolas.png`, `arwen.png`, `khamul.png`,
`saruman.png`, `sauron.png`, `witch-king.png`. Then run
`python scripts/make_portraits.py` to write 256 × 256 WebP copies to
`frontend/public/portraits/` (about 12 KB each), which the game loads. They
appear on map icons, seats and the character panel; a leader without an image
keeps its initials. Only use images you have the right to publish if that
folder is deployed.
Campaign sessions are stored by the Java API. There is no login: hosting or
joining gives that device a random 256-bit seat secret in an HttpOnly,
SameSite=Strict cookie scoped to that game's API path (`Secure` when served over
HTTPS). Page scripts cannot read it, and the server stores only its SHA-256
hash. Each seat has its own cookie, so several players can use different tabs
of one browser; a tab names the seat it acts as with the `X-Game-Seat` header
and the `seat` URL parameter, and the server checks that the matching cookie is
present. The home screen lists this device's saved seats (only the game code and
seat name are kept in `localStorage`) and can forget one. Create a private recovery code under **Seat** before switching devices. Use **Rejoin** with the game code and recovery code to move your seat to another browser. Seat secrets saved by earlier versions
in `localStorage` are converted to cookies automatically and then deleted.

The host sets the Middle-earth map width in miles (1,200 miles by default).
Map coordinates use the seeded 1,774 × 887 map aspect ratio and movement uses
straight-line map distance. The server divides that path into the terrain
strokes it crosses and charges each segment at its terrain rate: plains 15,
forest 10, mountains 7.5, and volcanic/Mount Doom 6 miles per movement point.
Following a river uses a fixed 10 miles per point, and each river crossing
costs one additional point. Flow direction is not modeled. The seeder adds
volcanic strokes over the Mordor plateau if the map has none. Parties that end
in mountains or volcanic ground are hidden from the other team and from the
host's screen; forest and Mount Doom use a coin flip. (The Ring-bearer is an
exception; see [The Ring's burden](#the-rings-burden).) The character panel
previews the segment and crossing costs before a move is confirmed.
To plan a move on your turn, drag your own icon to where you want to go and let
go, or press **Move** and tap the map. Letting go on a party, a stronghold or
Mount Doom aims exactly at it; letting go on your own icon or off the map calls
it off.
Nothing moves until you confirm.
Turn order is shuffled once when the campaign starts and kept every round.
Map character and city icons tile when locations overlap; select an icon to
toggle its information. To battle, move onto an enemy party or stronghold, then
choose **Attack**; see [Battles](#battles) for the dice.
The Ring-bearer has 11 movement points in six-player Classic and 13 in eight-player Classic
and Fires of Middle-earth. Existing campaigns keep their original pace and escort.

Starting armies: Hobbits 3 in Classic or 4 in Fires, Rohan 6, Fellowship 8, Easterlings 4, Uruk-hai 6, Orcs 8
(expansion: Elves 6, Ringwraiths 6).
Garrisons: The Shire 2, Rohan 4, Gondor 6, Rhûn 2, Barad-dûr 6, Isengard 4. Armies and garrisons
[win units back](#winning-units-back). Games from before that keep half these numbers, and nothing regrows.
Mount Doom is a small area: a move that ends within 2.5% of the map width of it
(30 miles on the default map) lands on the summit. Frodo can destroy the Ring on his turn
there, including right after moving. Each opposing party on Mount Doom first
fights him for one clash, in turn order; if Frodo falls (his Hobbits are lost first)
Sauron captures the Ring,
and if he survives them all the Free Peoples win. Background music is
synthesized in the browser for both games. Your own files in
`frontend/public/music/` play instead where they exist: `theme.mp3` (War of the
Ring lobby), `ambience.mp3` (War of the Ring campaign) and `winterfell.mp3`
(The Iron Throne). Building with them there bundles them into the jar, so remove
`frontend/dist/music` before packaging a copy other people can open. That folder is kept out of git and deploys.
Movement, army damage, direct-contact attacks, stronghold capture, hidden
positions, turn order, Ring capture/destruction, and victory are validated by
the API. For an internet-hosted game, publish the frontend and API behind the
same public origin (or route `/api` to the API); the development Vite server
also listens on the local network for phone testing. For that local test, open
the host page using Vite's printed **Network** URL rather than `localhost`, so
the copied join link points to an address the phone can reach.

### Roads and rivers

Both games draw their roads and rivers from `backend/src/main/resources/middle-earth-ways.json`
and `westeros-ways.json` (made by `scripts/draw_ways.mjs`; `--preview <folder>` renders them
over the maps). They are optional. When a player picks a destination, the move bubble
offers a road or river beside the wilds if it covers at least half the trip and is
quicker than the wilds, or if the wilds can't get there at all. On a road or river a
party goes 20 miles a point (`TravelNetwork.MILES_PER_POINT`), bridges are free, and a
march that runs out of points stops partway. A party on one is seen by everyone until
its next turn, though the Ring still hides the Ring-bearer, and opponents never see
where a hidden party set out from. Every march, wilds or road, glides along its route
on every screen (`frontend/src/march.js`).

Each road or river march rolls one die (`RoadTroubles.ONE_IN`). On a 1, the leader's own
trouble (`RoadTroubles.java`, one for the road and one for the river, for every leader in
both games) stops the march partway, and the player chooses: **Press on**, pay its price
and finish the march, or **Stop here** at no cost. The prices are 3 fewer movement points
next turn, −1 on the highest die in the next battle, one unit (never the last),
or +1 Ring's burden for the Ring-bearer. The game waits for the answer, even across a
reload; bots answer at once. Mount Doom is only reached through the wilds. The move
bubble starts on a road or river when one gets all the way there this turn, so a march
to a place on the road follows it.

### Battles

New games in both campaigns use Risk-style battles (`riskBattles` on the saved game; the rules
are in `Battle.java`). Try them on a page at `docs/previews/risk-battles.html`.

- **One clash.** The attacker rolls one die per unit, up to three; the defender rolls up to two. A
  side with no units still rolls one. Highest meets highest, then second meets second. Each lower
  die costs a unit, and ties go to the defender.
- **Press the attack.** After each clash the attacker presses for free or stops. The attack ends
  when a clash costs them more units than it costs the defender. A party or army gets one attack a turn. Doing
  anything else, ending the turn or running out of time also ends it.
- **Falling.** A leader falls, or a castle is captured, when it loses a pair in a clash it began
  with no units. If both sides would fall, only the attacker does.
- **The Ring-bearer** loses units like anyone else, but the attack ends when their last unit is
  gone. Only a fresh attack can take their life. This also protects them in attacks they start.
- **Bonuses** go on the highest die only, up to 2 either way. Extra dice are rolled too and the best
  three (attack) or two (defence) count. Defending on volcanic ground or Mount Doom is −1.
- **Tactics** last the whole attack (`Battle.Tactic`, mirrored in `frontend/src/tactics.js`).
  **Assault** changes nothing. **Charge** is +1, but a clash that goes against you costs 1 more unit
  (never the last), and walls break charges. **Flank** needs an ally's army within 3% of the map's
  width and rolls 1 extra die. **Probe** is one clash with one die, free if it fails. Bots always assault.
- **The Iron Throne.** Each dragon rolls 1 extra die, and a clash won against a castle burns 1 more unit.
  Allies defending together count all their units toward the two dice and roll 1 extra; only the
  army attacked takes losses. The Moon Door costs 1 more unit when a clash goes against the attacker. The
  Dead raise a unit for each attack that costs an army more than it costs them.

Attack and press buttons show the exact chance to win the whole attack, worked out on the server.
Every clash plays on all screens (`ClashScene.vue`) and can be skipped.

### Winning units back

New games in both campaigns start with bigger armies that can recover (`replenish` on the saved game;
the shared numbers are in `Reinforcements.java`). Older games keep their sizes and rules.

- **Army growth in new War of the Ring games.** In rounds 3, 5, 7 and 9 the limit rises by one
  for every army except Frodo’s company. Regroup or rally at a beacon to fill those spaces. Garrison recovery stays
  capped at starting strength. You may instead reinforce an uncontested friendly stronghold
  with your own units. This reveals your army and ends your turn. You cannot withdraw guards.
- **Regroup.** End your turn on a stronghold your side holds, without attacking and with no enemy in
  sight there, and your army wins back up to 2 units, up to its current limit. In The Iron Throne
  a partner's castle counts, and gold, Fate and house powers can still take an army past its start. The
  End turn button says what you would win back. A hidden enemy doesn't block it, because refusing would
  give it away, and a hidden army regroups without a word in the log.
- **Garrisons.** In War of the Ring each wins back 1 unit every second round (from round 3), up to its
  starting size, whoever holds it. In The Iron Throne they muster as before (see *Holdings grow*).
- **Hold what you take.** Whoever captures a castle chooses how many units stay (`HoldCard.vue`). In
  War of the Ring the turn waits for the answer. Ending the turn or running out of time leaves nobody.
- **The Iron Throne's numbers.** Armies are twice the size, the Dead's too, and in the Kingsroad game
  each army of the Dead can grow to 16. A house's own seat starts with 4 defenders and castles nobody
  holds with 1 more than before. An heir who rises after a broken army has 2 units. Reaving takes a
  castle of 2 or less.
- **Winterfell** stands nearest the Dead, so it always starts with 2 more defenders than other great
  seats: 6 under the Starks, 5 if nobody plays them. It is fair to rivals because garrisons can't march
  out: the Stark army is no bigger than Lannister's, and other great seats muster up to 5 anyway.
- **Bots** leave a third of the army, at most 2, in what they capture. Hard bots fall back to regroup at
  half strength, easy ones with no units left.

Games saved before this keep the old rules: one die per unit, the higher total wins, the loser loses
one unit, bonuses count on every die, and the Iron Throne sells one more assault for 2 gold.

### Winning

- **Free Peoples** win when the Ring-bearer destroys the Ring on Mount Doom.
- **Sauron's Forces** win if the Ring-bearer falls in battle, or if they hold
  every stronghold.

There is no round limit.

### New rules: Fires of Middle-earth

An option when hosting; classic rules stay the default, and a game keeps the rules it started with.

- **Beacons** stand at Weathertop, Amon Hen and the Black Gate. The first party to light one is revealed
  and its turn ends. It rallies 2 units, or moves the Ring's burden by 3 (down for the Free Peoples, up
  for Sauron). Each can be lit once.
- **Forced march**, before moving: 5 more movement now, 3 less next turn. You are seen for the round and
  can't attack or wear the Ring that turn.
- **Long marches.** Aim past your range to go as far as you can, then continue next turn.

### The Ring's burden

Carrying the Ring wears on its bearer. The burden runs from 0 to 12, every
player can see it, and it grows by 1 at the start of each round after the first.

- **Put on the Ring** (+2, or +1 for Sam; before attacking): the Ring-bearer is
  hidden until the round ends, even in the open. Battles and the Eye still
  reveal them.
- **Rest** (−2): the Ring-bearer spends the whole turn, without moving or
  attacking, on a stronghold the Free Peoples hold.

| Burden | What happens |
| --- | --- |
| 6 | The Eye glances: the Ring-bearer is revealed. |
| 9 | The Eye stirs: mountains, volcanic ground and forest no longer hide the Ring-bearer. Wearing the Ring still does. |
| 12 | The Eye finds them: the Ring-bearer can't hide or wear the Ring, and fights at −1 until they rest. |

### Leader abilities

Each leader has one ability, so the choice of leader matters. Those marked
**once** are used from the character panel on that leader's turn, once per game;
the rest always apply.

| Leader | Ability | Effect |
| --- | --- | --- |
| Frodo | Sting | At the start of Frodo's turn, hidden enemies within about 120 miles are revealed. |
| Sam | Faithful | Putting on the Ring adds 1 to the burden instead of 2. |
| Merry | Horn-call of Buckland (**once**) | Win back 1 lost unit. |
| Pippin | Guard of the Citadel | Defends at +2 on a Free Peoples stronghold. |
| Théoden | Forth Eorlingas! (**once**) | The next attack this turn gets +2, for every clash. |
| Éowyn | No living man | Attacks Khamûl and the Witch-king at +2. |
| Éomer | Riders of the Mark | Attacks at +1 after moving that turn. |
| Aragorn | Army of the Dead (**once**) | The next attack this turn rolls 3 extra dice in every clash and keeps the best three. |
| Gandalf | You shall not pass | The first clash that goes against Gandalf costs nothing. |
| Gimli | Axe of Durin | Attacks strongholds at +1. |
| Galadriel | The Mirror (**once**) | Reveals every hidden enemy. |
| Legolas | Elven bow | Attacks at +1. |
| Arwen | Flight to the Ford | +4 movement points every round. |
| Khamûl | Hunter of the Ring | Attacks the Ring-bearer at +2. |
| Saruman | The Voice of Saruman (**once**) | In the next attack this turn, the defender is at −2 in every clash. |
| Sauron | The Lidless Eye (**once**) | Reveals the Ring-bearer, takes the Ring off them and adds 1 to the burden. |
| Witch-king | Terror of the Nazgûl | Parties that fight the Witch-king are at −1. |

Battle bonuses go on the highest die (see [Battles](#battles)).

The abilities are in `backend/src/main/java/org/wargames/Heroes.java`. The burden
and the battle modifiers are in `GameSessionController.java`, with tests in
`HeroesAndBurdenTest.java`.

### The chronicle

The **Chronicle** button (📜) in the header retells the war as a story, one entry
as each round ends and a last one when the war is won. **Copy the tale** copies it
to share. It uses public events only, so it never gives away hidden movement.

A built-in writer (`Chronicle.java`) does this with no setup. To have Google's
Gemini rewrite each entry in a richer voice, set `GEMINI_API_KEY` on the server
(and optionally `GEMINI_MODEL`, `gemini-2.5-flash` by default). Only the round's
public events and the leaders' names are sent, never players' names. Never commit
the key.

## The Iron Throne (a Game of Thrones campaign)

A second campaign on a map of Westeros and Essos. Choose **The Iron Throne** at
the bottom of the War of the Ring home screen (or open `/?thrones=CODE`). Codes
from either game can be typed into either Join box; the app opens the right one.

The host chooses Classic (no round limit) or Great Council (up to 12 rounds). Two to seven houses play, each
claimed by a person on their own device or by a bot the host adds: House Stark,
Lannister, Targaryen, Baratheon, Greyjoy, Tyrell or Martell. A player may choose
which heir leads first. Houses nobody claims become neutral castles. The Dead are
always in the game, as three armies the server plays.

The first time a player opens a game, a four-card **How to play** guide explains
it; the button of that name opens it again, with a link to the full rules. In short:

- **The goal.** At round end hold four of the nine great seats alone or six with your one ally. More seats breaks a tie. Equal sides play on. Older games still require every castle and allow larger coalitions. Being the last side standing
  (every house outside your coalition, and the Dead, destroyed) also wins. The
  Dead win if every living house falls, or if they hold every castle. Neutral
  castles start with small garrisons (2, or 3 for great seats and cities) so the
  map can be taken.
- **Both new campaign modes use the Kingsroad.**
  - March once a turn from one named place to a linked one, by land or sea. Drag your army onto a shining
    stop, tap it, or pick its card, then press March. No movement points, and no trouble on the road. Storms close sea routes. Greyjoy sails between southern ports; dragons fly two links.
  - Each army of the Dead stops growing at 16 units (8 in older games).
  - **Only in Great Council mode**, the Council meets when round 12 ends. If nobody has won, it crowns the side missing the
    fewest great seats (of 4 alone, 6 for two allies), then the most castles per house, then the most gold
    per house. Earlier turn order breaks a final tie. The Council passes over oathbreakers unless every
    side has one. If the Dead hold more great seats than the leader, winter wins.
- **Your turn.** Collect gold (1 a castle, 2 for your own seat, 3 for King's
  Landing), move once, then fight once. Gold raises troops (2 each, 2 a turn) in a
  castle you hold. The turn card shows the steps and lights the next one.
- **Holdings grow** (`ThronesGame.growHoldings`). Each of a house's turns counts for
  every castle it holds: every second one musters a garrison unit (up to 5 at great
  seats and King's Landing, 4 at seats and cities, 3 elsewhere, or its starting size if that is more), and from the third in
  a row the castle pays 1 more gold. A castle that changes hands starts again; the
  castle's map card shows how long it has been held and what comes next.
- **Legacy movement** in games saved before named routes works as in War of the Ring, with snow, desert, rivers,
  mountains, forest and Valyria's volcanic ground. Drag your own army to where you want to go,
  or tap the map, to plan a march; the bubble shows the cost and nothing moves until you confirm. Armies sail from port to port, using the whole turn.
  The Greyjoys sail from any coast, and dragons fly. The Wall can only be crossed
  through a castle you or a partner hold. Attack buttons show your odds.
  Roads and rivers work as in War of the Ring (see [Roads and rivers](#roads-and-rivers)),
  with trouble written for every heir. Under the snow they slow to the snow pace
  except for the Starks; the Dead and dragon riders never use them, and none
  crosses the Wall or the sea. Castles and leaders look like War of the Ring's:
  a keep in the holder's colour with garrison dots, and round portraits.
- **Succession.** When a leader falls, the next heir rises at the house's seat.
  A house is out when its line ends or it holds no castle.
- **Coalitions.** From round two, while three houses live, two free houses each below three great seats can ally in **Houses**. Share sight, defence and victory. At four seats together, attackers gain one die against either partner. Leaving blocks new alliances and wins through the next two rounds, with normal income. Red Wedding grants +2 on the highest die against a former ally that turn. A truce prevents attacks for three rounds including the current one, with no shared benefits. Older games keep their three-round income penalty.
- **The Long Night.** Winter arrives in round 8 (Fate cards can bring it
  sooner), and everyone sees it fall. Snow creeps south, the Dead's three armies
  grow every round, march on the Wall and then spread across the realm. Partners
  who both fight the Dead during the Long Night are **forged in winter**: +1 on
  their highest die for the rest of the game, while they stay together. Only dragons,
  Valyrian steel (Jon, Jaime or Arya) or Dragonstone's dragonglass can slay the
  Night King, and slaying him destroys every army of the Dead.
- **Each house** has a passive ability and a once-per-game power. A Fate card is
  drawn every round after the first.

The rules are in `backend/src/main/java/org/wargames/ThronesGame.java`, with
their fixed data in `ThronesRules.java`, the Dead's armies in `ThronesDeadAi.java`
(played through `BotScheduler` like any bot), and tests in `ThronesGameTest.java`.
The API is under `/api/thrones`. Saved games share the `game_sessions` table,
marked by a `game_type` column.

Every leader has a portrait in `frontend/public/portraits/thrones/` (256 × 256 webp),
named after the leader in lowercase with hyphens: `ned-stark.webp`, `jon-snow.webp`,
`night-king.webp`, and so on. The full-size originals go in `assets/portraits/thrones/`
(kept out of git); `scripts/make_portraits.py` makes the small copies for both games.
A leader without one shows the house sigil.

### The Westeros map

The map is square: Westeros fills most of it at its true shape, and Essos (the Free
Cities, Valyria and Slaver's Bay) is a strip down the east edge. Seen whole it is only
as wide as the screen is tall, so a game opens with the map as wide as its panel, at
your own army; drag to go north and south, or press **Whole map**.

The art is `maps/westeros/source-art.png`. `maps/westeros/design.json` holds, in map
percentages, the places and the Wall, sitting on the castles painted in the art, and
guide points along the painted rivers. After changing either file, rebuild:

```sh
python scripts/build_westeros_map.py --hd maps/westeros-v2/levels/level1.png   # map.png/map.webp and westeros-map.json
python scripts/generate_terrain.py --profile westeros     # terrain strokes and land/water mask
```

The second command writes `backend/src/main/resources/westeros-terrain.json` and
`westeros-land-mask.png`. The mask is used for sailing. Add `--preview
terrain/westeros-preview.png` to see what was detected. Its colour rules
(`classify_painted`) are tuned to this art.

The sharp zoom levels are built from close-up repaints of the art; how to add or
replace one is in [WESTEROS_MAP_V2.md](WESTEROS_MAP_V2.md).

`map.webp` (4096 × 4096) loads first. Zooming in loads 1024-px tiles from
`frontend/public/map-assets/westeros/tiles/1/` (8K) and then `tiles/2/` (16K),
only those in view; `tiles/tiles.json` lists the levels. The maximum zoom is set
so one pixel of the 16K level fills about one pixel of the screen.

Games saved on the first, 2:1 map are moved onto this one when they are next opened
(`ThronesGame.moveToCurrentMap`): castles go to their new places and each army to the
castle nearest its last camp. If a later map moves the castles again, raise
`ThronesRules.MAP_VERSION`.

## The Vesper War (3D)

A third campaign, in an original setting with its own fleets, worlds, ships and music. Choose **The Vesper War** at
the start. It is a war over 24 worlds and the star lanes between them, for one player or up to eight.

- **The goal.** The Unlit need two of the four gates, then six wins at Vesper, before round 14 ends. The Vigil win if
  one lamp still burns, or if House Morrow is broken. A shield protects Vesper until round 5.
- **A turn.** Every fleet on your side gets one order: attack, move, reinforce or fortify. Then the other side goes.
- **Battles.** Both sides roll two dice and add their strength. After the first die the attacker fights on, presses
  the attack for a bonus at greater risk, or withdraws. Ties go to the defender.
- **Learning it.** A step-by-step guide opens the first time you play, with a practice battle in it. Short tips point
  out each step of your first turn, and one page introduces each new rule as it arrives: tactics in round 2, doctrines
  and bounties in round 3, events in round 4 and the siege in round 5. **How to play** opens the guide again.
- **Suggested orders.** The overview suggests an order and says why, and the same choice is outlined in every list.
  Taking every suggestion wins most wars against Recruit, the easiest enemy.
- **Playing alone.** You command your whole side. The enemy's next orders are intercepted and marked on the map.
- **Playing online.** Choose **Gather commanders** and share the code or link. Teammates command their own fleets and
  share the empty ones. A side with no players is led by the AI. Between people there are no forecasts, and you see
  only the fleets near your own.
- **Slower devices.** The picture lowers its own sharpness to keep moving. **How to play** can also keep battles on
  the map.

The rules run on the server (`Vesper*.java`), and so do the suggestions, which use only what that player can see. The 3D view is in `frontend/src/vesper/` and is only downloaded when
someone opens the campaign. Design notes are in `docs/plans/vesper-war.md`.

## Playing with bots

In either game's lobby, the host can seat a bot in any open seat (**+ Easy bot**
or **+ Hard bot**), fill every open seat at once, or remove a bot with **×**. A
bot seat counts as filled, so a game can start with any mix of people and bots,
or bots alone. The server plays each bot's turn about 4 to 5 seconds after the
previous action (`BotScheduler`), so everyone sees each move and battle play out.

Bots only know what a player on their team would; armies hidden in the
mountains are hidden from them too.

- **War of the Ring** (`WarBot`). The Ring-bearer heads for Mount Doom; a hard
  one steers around enemies it can see and waits a turn if the interceptors on
  the mountain would likely kill it. Free Peoples bots clear enemies near Mount
  Doom and the Ring-bearer and escort it. Sauron's bots hunt the Ring-bearer when
  it shows itself and take the weakest strongholds; on hard, one of them guards
  Mount Doom. Bots use their leaders' abilities; a Ring-bearer bot puts on the Ring
  when an enemy it can see is close, and rests when the burden is heavy and it
  stands on a friendly stronghold.
- **The Iron Throne** (`ThronesBot`). Bot houses compete to win like players:
  they raise levies at castles they hold, march on castles and armies, and value
  King's Landing and the great seats. They never invite anyone, but accept an
  invitation to join forces when they are outnumbered or the Dead are near. They
  take a road or river when it gets them clearly closer than the wilds, and hard
  bots press on through trouble unless it would cost one of their last two units.
  The Dead's three armies are always played by the server, through the same paced turns.

Hard bots work out the odds before each fight, take only good ones and press while
the attack is still likely to pay; easy bots go for the nearest target, wander part of the way and take bad fights.

### AI bots (War of the Ring)

With a Google Gemini API key on the server (`GEMINI_API_KEY`, from
[AI Studio](https://aistudio.google.com)), the host can also add an **AI bot**.
Each turn the server works out the bot's legal options with their odds and the
model picks one, so it can't break the rules (`WarAi.java`, `WarBot.brief`).

- **Purpose, not orders.** The model is told who its character is
  (`Characters.java`), what winning and losing mean to them, how the world works
  and what they can see, and then decides for itself. Keep tactics out of these
  texts: if a bot plays badly, look first for something it wasn't told.
- **Memory.** Each AI leader tells its allies in a sentence what it means to do.
  AI allies hear it on their own turns; the other side never does. It also
  remembers where its last few turns began. Both are lost if the server restarts.

- **Speed.** The question goes out as soon as the bot's turn comes up, so the
  answer normally arrives during the usual 4 to 5 second pause. After 5 seconds
  the bot gives up and plays that turn as a hard bot. It does the same if the
  API is down or refuses. After a refusal it waits 5 seconds before asking again,
  doubling up to 5 minutes if it keeps being refused. The server log says why.
- **Privacy.** Only what the bot's team can see is sent, with leaders' names and
  never players' names. On Gemini's free tier, Google may use what is sent to
  improve its products.
- **Model.** `gemini-3.5-flash-lite` by default; set `WAR_AI_MODEL` to change it.
  `WAR_AI_THINKING` (`minimal`, `low`, `medium` or `high`) trades speed for thought.
  One request is made per AI bot turn. The same key turns on the chronicle's
  AI retelling.

## Table talk (live chat)

When creating a game, the host chooses its **table talk**: Off, Text, Voice, or
Text + voice (text by default; games saved before this have text). Everyone who
holds a seat, the host included, opens it from the round button in the corner of
the lobby and game screens (top-left on phones).

- **Text** messages show each sender's player name, character and side color,
  with an unread badge while the panel is closed. They are stored in their own
  `chat_messages` table (the newest 200 per game), not in the game state, so a
  message can never collide with a move being saved. One message per person
  every 0.6 seconds at most, up to 300 characters.
- **Voice** is browser to browser (WebRTC): **Join voice**, then mute or leave
  at any time. The server only relays each pair's connection setup and tracks
  who is in the channel (in memory; up to 9 people). Audio connects through the
  free public STUN servers, which works on most home networks; some mobile
  carriers' networks need a paid relay (TURN) server and may not connect.
  Browsers only allow the microphone on secure pages: the live site, `localhost`,
  and the Cloudflare or Tailscale links from `play.ps1` work, but a plain
  `http://` local network address does not.

The API lives under each game's own path (seat cookies are scoped to it):
`/api/games/{code}/chat` and `/voice` for War of the Ring, and the same under
`/api/thrones/{code}` for the Iron Throne, all served by `ChatService`.

## Quick test games

To try a change with every seat filled, run:

```powershell
.\scripts\test-game.ps1                  # 6 players, waits in the lobby
.\scripts\test-game.ps1 -Players 8 -Start
.\scripts\test-game.ps1 -Leaders @{ frodo = 'Sam'; aragorn = 'Gandalf' }
```

It starts the API (port 8080) and the Vite dev server (port 5173) in their own
windows if they aren't already running. Then it opens your default browser with
a host tab that creates the game and one tab per character that joins its seat.
`-Start` begins the campaign once everyone has joined. Each tab is its own seat,
so switch tabs to play each turn. Frontend edits reload live; restart the API
window after backend changes. If `play.ps1` is already serving port 8080, the
tabs use that build's API. Add `-Url http://localhost:8080` to test the built app
instead of Vite.

Quick test links only work on localhost, reloading a tab reopens its seat, and
test games are left off the home screen's saved-games list.

## Map images

`frontend/public/map-assets/middle-earth/map.png` (4096 × 2048) is the source
art; the terrain generator reads it. The game shows `map.webp`, a 1.4 MB copy of
it. When a player zooms in past what that image can show sharply on their
screen, the map loads tiles from `hd/`: an AI upscale (Real-ESRGAN,
`realesr-animevideov3`, 2×) cut into 8 × 4 WebP tiles, 2.7 MB in all. Only the
tiles in view are loaded. After changing the map art, rebuild both:

```sh
realesrgan-ncnn-vulkan -i frontend/public/map-assets/middle-earth/map.png -o map-8k.png -n realesr-animevideov3 -s 2
python scripts/make_map_tiles.py map-8k.png
```

## Terrain strokes

Movement costs come from the terrain strokes stored in the database, not from
the map picture. `terrain/middle-earth.json` holds a full set generated from
the Middle-earth map art (forest, mountains, rivers, and Mordor's volcanic
plain). Regenerate it after changing the map art:

```sh
pip install pillow numpy scipy scikit-image
python scripts/generate_terrain.py --preview terrain/preview.png
```

Load it into a running game, local or live, with the map editor token. The
script first saves the game's current strokes to `terrain/backups/` and
prints the command to undo:

```powershell
.\scripts\import-terrain.ps1 -Url https://wargames-adqa.onrender.com
```

`-Append` adds strokes instead of replacing them; `-File` imports another
file, such as a backup. The script calls `POST /api/terrain-regions/import`
(`?replace=false` to append), which takes the same JSON format.

## Map editor access

The map editor requires a separate administrator token. Set `MAP_EDITOR_TOKEN`
in the backend environment before starting the API, then enter that token after
opening the map editor. Use a long, unique secret and share it only with map
administrators. The token is retained in the current browser tab's session
storage and is required on every map-data write; leaving the editor does not
revoke it, while **Lock editor** clears it.

Locally, `mvn spring-boot:run` and `scripts/play.ps1` use the `local` profile,
whose default token is `admin` (set `MAP_EDITOR_TOKEN` to override it). The
deployed app never uses that profile; on Render the token is the generated
`MAP_EDITOR_TOKEN` on the service's Environment page.

## Campaign API

All resources are JSON under `/api`. Campaigns have a `slug`, `name`, `setting`,
and optional `description` and `mapMode`. Places, routes, events, and armies
belong to a campaign and include its numeric `campaignId`. Collection endpoints
accept `?campaignId=<id>` to filter by campaign. Terrain regions are shared map
data, queried by `mapKey` and `mapLayer` instead.

| Resource | Collection endpoint | Fields |
| --- | --- | --- |
| Campaigns | `/api/campaigns` | `slug`, `name`, `setting`, `description`, `mapMode` |
| Places | `/api/places` | `campaignId`, `name`, `alternateName`, `kind`, `mapLayer`, `x`, `y`, `tier`, `description` |
| Routes | `/api/routes` | `campaignId`, `name`, `color`, `description`, ordered `points` (`x`, `y`) |
| Events | `/api/events` | `campaignId`, `eventNumber`, `title`, `description`, `placeName`, `dateLabel`, `x`, `y` |
| Armies | `/api/armies` | `campaignId`, `name`, `faction`, `side`, `x`, `y`, `unitCount`, `description` |
| Terrain regions | `/api/terrain-regions?mapKey=ces&mapLayer=tiles` | `mapKey`, `mapLayer`, `name`, `terrainType`, `brushSize`, ordered `points` (`x`, `y`) |

Each collection supports `GET` and `POST`; `/api/{resource}/{id}` supports
`GET`, `PUT`, and `DELETE`. Coordinates are map percentages from 0 to 100.
Terrain map keys are `ces` and `middle-earth`; Book of Mormon campaign variants
share the `ces` annotations. The illustrated and tile views have separate
coordinate sets so painted marks remain aligned with each display. Terrain types
are `mountain`, `river`, `forest`, `volcanic`, and `other`. Map-data reads remain
public; all writes to campaigns, places, routes, events, armies, and terrain
regions require the `X-Map-Editor-Token` header. Terrain regions are map
annotations; the Middle-earth movement API uses the painted terrain strokes to
calculate travel costs, while other map data remains descriptive.
Deleting a campaign requires deleting its related records first. For example:
The existing `/api/locations` endpoint remains available as a Book of Mormon
map-location view.

```sh
curl http://localhost:8080/api/campaigns
curl "http://localhost:8080/api/places?campaignId=1"
curl -X POST http://localhost:8080/api/armies \
  -H "Content-Type: application/json" \
  -H "X-Map-Editor-Token: $MAP_EDITOR_TOKEN" \
  -d '{"campaignId":1,"name":"First Army","faction":"Nephites","side":"blue","x":48.3,"y":46.5,"unitCount":500}'
```

## Map controls

- Drag the map to pan; use the mouse wheel or zoom buttons to zoom. On the
  campaign map, wheel and pinch zoom center on the cursor or pinch point, two
  fingers pinch-zoom on phones, and panning stops at the map edges. Towns are
  labeled from 150% zoom and landmarks from 225%.
- Select **Place army**, then click the map to place a piece.
- Drag a piece to move it. Select it and press Delete/Backspace to remove it.
- Choose a terrain type and optionally name it, select **Paint terrain**, then drag across the map. Select **Erase painted terrain** and click a stroke to remove it, or use its delete button in the sidebar. Press Escape to stop either terrain tool.
- Use the location selector to navigate to named places.
- Campaigns, places, routes, events, terrain regions, and army placements are loaded from the Java API. Terrain strokes and army moves/removals are saved to the database.
- Use **Map layers** to switch between the labeled reference map and the assembled CES tile mosaic. The mosaic is drawn on a high-resolution canvas from separate 256 × 256 PNG tiles; available zoom 9 and 10 tiles are overlaid on zoom 8 tiles for extra detail.

## Download the CES map tiles shown in DevTools

The downloader requests the exact extensionless `z/x/y` tile paths visible in the supplied screenshots under `https://media.bookofmormon.online/map/ces/`, saves PNG files under the frontend's public assets, and writes the manifest used by the canvas. It checks `robots.txt`, waits between requests, and applies per-file and total download limits.

```sh
python scripts/download_map_assets.py
```

### Keeping your seat and finishing journeys

Open Seat to create and copy a private recovery code. Save it with the game code. Rejoin on any device with both codes. Recovery signs the old browser out. The host can release a lost seat. Temporary outages retry after 2, 4, 8 and then 15 seconds. After 16 failed attempts per minute the server limits unauthenticated lookups by address and game. It uses the direct peer unless an operator verifies the proxy chain and sets the JVM property game.trustedProxyHops to its length (counted from the right).

In new Ring games taps within 0.9% of map width favor strongholds, then visible parties. On a long road or river march the gold point marks this turn’s stop and the white ring marks the goal. Remaining miles are straight-line estimates. Continue prepares another move for confirmation.

### Turn clock and open seats

In the lobby the host opens **Seat** to choose off, 1, 3, 5 or 10 minutes (new games default to 3, existing saves to off). The host can pause and resume there. The last 30 seconds light up on the active screen. A hard bot ends an expired turn, stopping safely if trouble is pending. After three consecutive misses a stand-in plays until you choose **Seat → Take back my seat**. That seat remains private.

The back arrow, or **Seat → Back to start page**, leaves the screen but keeps your seat. **Let a bot play for me** lets a bot play and opens the seat to new players. You can return from the same browser or recover with your private code until another person claims it. **Rejoin → Find free seats** shows only available roles. Original bots and host-released seats can be claimed too. The bot finishes an active turn. A browser holding another seat cannot claim one. The host can turn joining off in **Seat**. A server restart or long sleep can restart a clock.

### Optional notifications

Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to a matching base64url Web Push key pair and VAPID_SUBJECT to a contact mailto URI in the host environment. Keep private keys out of Git. Missing settings hide push. The blueprint is unchanged.

If alerts are off, a short guide opens after a player takes a seat, once per game and never over a tutorial or battle. It shows the steps for that device: allow the prompt, unblock a blocked browser, open the page outside a chat app, or on iPhone add the game to the Home Screen and move the seat there with one pasted code. **Seat > Show me how** opens it again. A device that already said yes gets them without being asked. In **Seat** choose the events you want. Clear all and save to stop; that device is not asked again. One browser receives alerts per seat. Recovering or transferring the seat clears delivery. A visible game suppresses alerts. A phone that is asleep or offline still gets them for up to an hour, or a minute for the one-minute warning. Opening one takes you back to your seat. Messages contain no map positions or battle details.

On iPhone add the game to your Home Screen first. Have your game and recovery codes ready in case the installed app has separate cookies. iPhone notification settings control vibration. Alerts and countdowns cannot run while the free host sleeps.

## Siegeworks battle preview

Choose **Try a stronghold battle** on the campaign chooser, or open `/siege/index.html`. This is a local single-player simulation. No network orders, campaigns, accounts or saved games are involved. To make an offline HTML copy run `node scripts/package-siege.cjs` and open `backend/target/check/Siegeworks.html`.

- Attack from the bottom. Break either gate and destroy the keep before time expires. Defend from the top by holding the keep for 150 seconds or destroying the enemy camp. Your side is blue.
- Drag cards to the left or right road, or select a card and tap a lane. The four-card hand rotates through six troops. Supply grows faster during the last 40 seconds. Use Bombard to damage an enemy lane or Sally to stun troops and reinforce a gate.
- Ice slows attackers at Winterfell. Red Keep gates burn their own lane when breached. Minas Tirith repairs surviving gates after five quiet seconds.
- Keys 1–4 select cards, Space selects an available special order, arrows deploy, Escape pauses. Pause also offers restart and stronghold selection.

## Playing on as a party

When an online game ends, everyone who played it is a party. It works across all three campaigns.

- **The host picks the next game** on the end screen: the same campaign again or a different one, with its rules.
  The others follow after 10 seconds, or at once with **Join**. **Wait here** stops the countdown.
- **Anyone can leave** with **Leave the party**, and go back while the end screen is open. If the host leaves, the
  next player becomes the host.
- **In the next lobby** everyone picks a new character, house or fleet. The list shows who is still choosing, names
  are filled in, and the host can still choose a different game. Turn clock and table talk settings carry over.
- **Players who are away** can open the old game later and still follow. With alerts on, they get "Your party has a
  new game".

Bots, and players who handed their seat to one, are not in the party. Solo Vesper wars have none. The party lives in
the finished game, so there is no account or friends list. The server side is `PartyController.java`, the screens
`frontend/src/party.js` and `PartyPanel.vue`.
