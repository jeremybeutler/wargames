# Plan for Codex: game improvements

Written 2026-12-24. Jeremy likes every idea here. Nothing in this plan has been built.

Work one phase at a time, in order. Finish, test and commit a phase before starting the next, and
stop at each **Preview gate** for Jeremy's OK. Numbers marked *(default)* are suggestions Jeremy has
not confirmed: keep each one as a single named constant and list them in the phase summary.

## Order

| Phase | What | Gate |
|---|---|---|
| 0 | Set up and check the baseline | |
| 1 | Fix getting booted; fix moves that fall short | |
| 2 | Iron Throne: the Dec 20 victory and coalition rules | |
| 3 | Turn countdown, leaving, returning, joining mid-game | |
| 4 | Mobile scroll bug | |
| 5 | Notifications and vibration | |
| 5B | Redesign The Iron Throne: review, three playable directions, Jeremy picks | Jeremy chooses |
| 6 | Risk-style battles, reinforcements, moving garrisons | Preview |
| 7 | Plan your turn while you wait | |
| 8 | Secret objectives and battle cards | Preview |
| 9 | Castle specialties, gold deals, comeback boost | Preview |
| 10 | Reactions, knocked-out players, end-of-game awards and replay | |

Phases 6 to 10 are the current ideas, not a fixed list. Phase 5B decides which to keep, change or drop.

| Any time | What | Gate |
|---|---|---|
| Side job | Rebuild the Westeros map when new tiles arrive | Needs files from Jeremy |

## The project

- **Backend:** Spring Boot, Java 17, `backend/src/main/java/org/wargames/`.
- **Frontend:** Vue 3 and Vite, `frontend/src/`. Pages poll the server every 2 seconds.
- **War of the Ring:** `GameSessionController.java` (API, state and rules), `WarBot.java`, `Gameplay.vue`.
- **The Iron Throne:** `ThronesGame.java` (rules), `ThronesRules.java` (constants), `ThronesState.java`
  (saved state), `ThronesGameController.java` (API), `ThronesBot.java`, `ThronesDeadAi.java`,
  `thrones/ThronesGameplay.vue`.
- **Shared:** `Battle.java`, `Travel.java`, `TravelNetwork.java`, `SeatSessions.java`, `BotScheduler.java`.
- **Player rules and hosting:** `docs/GUIDE.md`. Update it, and the in-game rules and tutorial text,
  whenever a rule changes.

### Rules for working here

1. **Pushing `master` deploys the live game** (to three Render services today; Jeremy only uses `wargames-adqa`). Never push, open or merge a PR,
   or deploy without Jeremy's OK.
2. **Start from local `master`.** On 2026-12-24 it was 5 commits ahead of `origin/master`. Create a branch
   for the work.
3. **Leave drag-to-move out.** Jeremy had `factory/001-drag-character-routes` removed from `master`. Don't
   merge it, even though its PR (jeremybeutler/wargames#4) is open.
4. **Keep Jeremy's uncommitted changes** in `.claude/launch.json`, `factory/board.json` and
   `ThronesGame.java`, and stage around them with `git add -p`. One exception: the `ThronesGame.java` edit
   changes a message in `recruit` to "Raise at least two units". Jeremy has since said one or two is fine,
   which is how the rule already works, so put the message back to "Raise at least one unit."
5. **Don't delete anything in `.claude/worktrees/`.** The map source art is there (see the side job).
6. **Old saves must keep working.** Games are saved as JSON. Give new fields safe defaults. For rule
   changes, add an `int rulesVersion` to both `Room` classes: missing means 0, and new games get the
   current version. Games already in progress finish under the rules they started with.
7. **The server decides everything.** Never send a player hidden positions, other players' secret
   objectives, cards or queued turns. Check the `view` methods in both controllers.
8. **Balance simulations:** skip them unless Jeremy asks.

### Locking (read before phases 1, 3 and 7)

Each action loads the whole game, changes it and saves it. Bot turns run under
`BotScheduler.withLock`, but most player actions don't; only coalition invites and answers do. Once a
timer or stand-in bot can act during a person's turn, two saves can overwrite each other.

Put **every** action that changes a game under that game's lock, in both controllers. The lock must go
*around* the transaction, so the save commits before the lock is released. A `@Transactional` method that
takes the lock inside itself gets this wrong. `playBotTurn` with `TransactionTemplate` shows the right way.

### Checks for every phase

Run from the repo root:

```powershell
mvn -f backend/pom.xml test
```

```powershell
npm --prefix frontend run build
```

- Baseline on 2026-12-24: 143 backend tests pass. There are no frontend tests.
- Add backend tests for every new rule, including loading a save from before the change.
- Play the change in a browser at desktop size and 375 × 812, in both games where it applies.
  `scripts/test-game.ps1` fills a War of the Ring game; see "Quick test games" in `docs/GUIDE.md`.

---

## Phase 0: baseline

Run both checks above on local `master`, note the results, and create the branch.

## Phase 1: stay connected, and arrive where you meant to

### 1a. Getting booted

**Likely cause.** `refreshGame` in `Gameplay.vue` and `refresh` in `ThronesGameplay.vue` call
`stopPolling()` on *any* error. One network blip or server restart freezes the page for good. This has
not been reproduced; do that first by stopping and restarting the API during a game.

**Also.** A seat is a cookie tied to one browser and one site address (`SeatSessions`). Cleared cookies,
another browser, an in-app browser or a different Render address all lose it, and there is no way back.

**Build**
- Keep polling after network errors, timeouts, 5xx and 429. Back off 2, 4, 8, then 15 seconds, and show a
  small "Reconnecting…" banner. Retry at once on `online` and when the page becomes visible.
- Make API errors carry their HTTP status. Stop only for 403 (seat not held) and 404 (no such game), and
  then show a rejoin screen, never a dead page.
- On first load, retry the same way instead of dropping to the home screen.
- **Seat recovery code.** Give each player a random code, with at least 50 bits, that they can view and
  copy in the game menu. Store only its hash. Game code plus recovery code restores the seat on any
  device and issues a new cookie. Replace the seat's old secret when that happens.
- Players in games that started before this can create a code while still connected.
- The host can release a lost player's seat. In phase 3 this hands it to a bot; until then it lets that
  player rejoin with a new name.
- Limit repeated wrong game codes and recovery codes by address and by game. This also covers the first
  item in `factory/backlog.md`. Behind Render the client address comes from a forwarded header, so check
  which part of it can be trusted.

**Done when** a game survives an API restart without a page reload, and a player can clear cookies and get
their seat back.

### 1b. Moves that fall short

**What happens now**
- `TravelNetwork.within` ends a long road or river march where movement runs out. The only notice is
  "stops partway" in the route choice.
- Trouble (1 in 6) also stops a march partway.
- War of the Ring snaps clicks only to Mount Doom (`snapToMountDoom`), so a tap beside a stronghold lands
  beside it. Contact needs `sameLocation`, under 0.5. The Iron Throne already snaps
  (`ThronesGame.snap`, `SNAP_REACH` 0.9).

**Build**
- War of the Ring: snap to strongholds, then to visible parties, within 0.9% of map width *(default)*,
  using `mapDistance`. Use the same snapping in the preview and the move. Never snap to, or hint at, a
  hidden enemy.
- Before confirming, say it plainly: "Stops 40 miles short of Rivendell. About 1 more turn." Make the
  button say "March partway".
- After a partial march, show a clear message to that player with the reason and the distance left. Clear
  it when they next move.
- Mark the real stopping point and the intended destination on the map.
- Offer "Continue to Rivendell" next turn. It only fills in the destination; the player still confirms.

**Test** snapping at the edge of its range, preview and move agreeing, an exact arrival, out of movement,
and trouble.

## Phase 2: Iron Throne victory and coalitions (the Dec 20 design)

This was designed on Dec 20 and shown in Jeremy's "War table concepts" page, but never built. Today the
only goal is to hold **every** castle (`checkVictory`), and any number of houses can ally and win together.

**The nine great seats** are already in `ThronesRules.GREAT_SEATS`: Winterfell, the Eyrie, Riverrun, Pyke,
Casterly Rock, Highgarden, Storm's End, Sunspear and King's Landing. Other castles stay on the map for
gold and troops, but don't count towards winning.

| Rule | New behaviour |
|---|---|
| **One house** | Wins with 4 great seats at the end of a round |
| **Two allies** | Win together with 6 between them; 4 alone doesn't count while allied |
| **Three or more** | Not allowed |
| **Making an alliance** | From round 2. Neither house may already hold 3 great seats |
| **Call to arms** | While two allies hold 4 or more, everyone else gets +1 die when attacking either |
| **Breaking an alliance** | Oathbreaker: can't win or ally for the next 2 rounds. Replaces today's 3 rounds without allies or income |
| **Truce** | Any two houses can agree not to attack each other for 3 rounds. No shared win, sight, defence or flanking |

**Details the design leaves open** *(defaults)*
- Last side standing still wins, and the Dead's own win conditions don't change.
- An oathbreaker who holds enough seats wins at the first round end after the penalty.
- Alliances need at least 3 living houses, so a two-player game can't end in an instant shared win.
- A truce can't be cancelled early, and doesn't stop either house allying with others. If an ally is at
  truce with your target, your own attack is still allowed.
- House Tyrell's Royal Wedding still works but follows the new limits. The Red Wedding bonus stays.
- If two sides qualify in the same round, the one with more great seats wins; if level, play on.

**Build**
- Update `checkVictory`, `invite`, `respond`, `joinForces` and `leave`. Add truces to the state, the API
  and the attack checks. Re-check the limits when an invite is accepted, not only when it is sent.
- `ThronesBot`: go for seats it needs, defend seats when close to winning, attack a side about to win,
  and answer alliance and truce offers under the new limits. `acceptsInvitation` always says yes in
  winter; that needs limits.
- Screen: the goal bar shows great seats out of 4 or 6; warn everyone when a side is one seat away; mark
  great seats clearly on the map; add truces to the Houses panel; show why an alliance isn't allowed.
- Update the rules sheet, tutorial, lobby text, start-of-game event and `docs/GUIDE.md`.

**Test** 3/4 and 5/6 seats, alone and allied, a third house refused, the 3-seat limit, round 1, call to
arms, oathbreaking, truce expiry, the Dead, and an old save finishing under the old rules.

## Phase 3: countdown, leaving, returning and joining mid-game

Build these together, for both games. Do the locking work first.

**Seat state.** Today a seat has either a player's `playerTokenHash` or a `bot`. Add a stand-in: a bot plays
while the person keeps their seat. Use one helper such as `effectiveBot(seat)` everywhere the code now
checks `bot != null` to decide who acts.

**Countdown**
- Host chooses off, 1, 3, 5 or 10 minutes in the lobby. Default 3. Games already in progress stay off.
- Save the turn's deadline on the server and send the time left. Show it to everyone; highlight the last
  30 seconds for the active player.
- When it runs out, a bot finishes **that turn** from its current state, including any waiting trouble
  choice. The player keeps their seat. The bot plays at hard level *(default)*.
- After 3 missed turns in a row *(default)*, a stand-in plays until the person taps **Take back my seat**.
- Tie the timeout to the round and seat, so a late timer can't play the wrong turn.
- Render's free server sleeps when nobody has the game open. If the server restarted or slept through a
  deadline, restart that turn's clock when someone returns.
- The host can pause and resume.

**Leave and return**
- **Leave game** hands the seat to a bot, with a confirmation. The player can return with their cookie or
  recovery code until someone else takes over. This is different from today's "forget this seat".

**Join mid-game**
- Entering the code of a game in progress shows the bot seats that are free: original bots, players who
  left, and seats the host released. A seat that is only missing turns is not free.
- Show only public information before the person joins. On joining, issue a new secret and recovery code,
  cancel the old ones, and announce it in the event log.
- If the bot is mid-turn, the new player starts after that turn.
- The host can turn mid-game joining off; it is on by default. Refuse a device that already holds a
  seat in that game. This only discourages spying, since another browser gets around it.

**Test** a timeout racing a real move, a timeout with trouble waiting, restart during a turn, two people
claiming one seat, returning after a takeover, and the active player leaving.

## Phase 4: mobile scroll bug

Jeremy sees it in **The Iron Throne on a phone**. The exact screen and cause are unknown. Start there, at
375 × 812, 360 × 640 and a shorter height with the browser's bars showing, and on a real iPhone and Android
phone if possible: house choice, lobby, map, turn card, Houses drawer, rules, chat with the keyboard open,
battle and victory screens. Then check War of the Ring for the same fault.

Places to look:
- `.thrones-app` is `100dvh` with a 540px minimum and hidden overflow, so on a short screen the bottom can
  fall off the page.
- `.turn-card` scrolls inside a box limited to `38dvh`, with a sticky End turn button.
- `.map-stage` uses `touch-action: none`; a gesture that starts there can't scroll anything.
- War of the Ring has the same 540px minimum, and `.mobile-sheet` scrolls inside a fixed layout.

Fix the cause you can reproduce, not every candidate. Record the steps, before and after.

## Phase 5: notifications and vibration

Today phones only buzz while the page is open.

**Build**
- A web app manifest, icons and a small service worker. Don't let it cache API answers or old pages.
- Web Push with VAPID keys from environment variables. Without keys, hide the feature. Never commit keys.
  Add the variables to `render.yaml` and `docs/GUIDE.md`.
- Ask for permission only after the player taps **Notify me**, never on page load.
- Send for: your turn; 1 minute left; you were attacked; an alliance or truce offer; a stand-in took
  over; game over. Let players turn off each type. "Your turn" replaces older ones.
- Don't notify a player who has the game open and visible.
- Tapping a notification opens that game and seat.
- Never put hidden information in a notification; it can show on a lock screen.
- Send only after the save commits, never while holding the game's lock. Delete expired subscriptions.
- Subscription addresses come from the browser, so accept only HTTPS and known push services. Otherwise
  the server could be made to call any address.

**Limits to tell players**
- iPhones need the game added to the Home Screen first. That copy may not share Safari's sign-in, so the
  phase 1 recovery code must be easy to use there. Test this on a real iPhone.
- iPhones don't allow web pages to control vibration; the phone's own notification settings decide.
- The countdown and its alerts can't run while Render's free server is asleep. Don't add a keep-awake
  ping without asking Jeremy; it affects hosting use.

## Phase 5B: redesign The Iron Throne

> **Choice gate.** Don't change the game in this phase until Jeremy has picked a direction.

Jeremy wants Codex to have real freedom to rework the game and make it better. Act as lead game designer.
Start with The Iron Throne only; bring what works to War of the Ring later.

**Before starting,** ask Jeremy for notes from a real game with friends on phases 1 to 5: where people were
bored, confused or stuck. If there are none yet, say so and carry on.

| Free to change | Must stay |
|---|---|
| Turn structure, battles, economy, cards | The theme, houses, map and art |
| Win conditions, coalitions, winter and the Dead | Easy play on phones, with friends and bots |
| Screens, layout, tutorial and pacing | Old saves, hidden information and the current hosting |
| Removing or simplifying rules | Jeremy's OK before building, pushing or deploying |

This may replace the phase 2 rules, and phases 6 to 10 are ideas, not requirements. Removing a rule counts
as much as adding one.

**Goals** *(defaults)*
- A full game takes 45 to 60 minutes.
- Nobody waits more than about 2 minutes without something useful to do.
- Every turn has at least one hard choice.
- A player who is behind can still matter.
- A new player understands their first turn within 2 minutes.

**Step 1: review and propose**
1. Read `docs/GUIDE.md`, this plan and the code. Play several full games against bots, at desktop and phone
   size.
2. Write an honest review of what is fun, dull, confusing or unnecessary, with examples from those games.
   Say what bot games can't show, such as how people bargain.
3. Propose three clearly different redesigns. For each: the core idea, what a turn looks like, what was
   removed, which ideas from phases 6 to 10 it uses, the risks and the effort.
4. Make a small playable page for each in `docs/previews/`.
5. Recommend one, then **stop**. Jeremy picks one or mixes parts.

**Step 2: build the choice**
1. Rewrite phases 6 to 10 below to match the choice, and get Jeremy's OK on the new list.
2. Build the smallest complete version first, as a **New rules** option when hosting. Current rules stay the
   default. Use `rulesVersion` or a similar saved setting, so both can be played and compared.
3. Bots must play the new rules sensibly, and the rules sheet and tutorial must match.
4. Stop so Jeremy can play it with friends before anything more is added. He decides whether it becomes the
   default or is dropped.

## Revised phases 6 to 10 · proposed for the first playtest

Jeremy chose full campaigns with a single named stop per march in Westeros. Keep Classic as
the default until the group compares it with The Kingsroad and Fires of Middle-earth.
Pause development here for that playtest. These are the questions for the next pass.

| Phase | What to try | What to decide |
| --- | --- | --- |
| 6 · Sieges | Save two gold to press the siege, then try spending it on troops instead. | Keep the current dice unless repeated sieges still drag. Defer garrison transfers. |
| 7 · Waiting | Pick the next stop while a rival acts. Change it after a storm or an attack. | Keep confirmation on the player's turn. Only consider a saved private order if people miss turns. |
| 8 · Objectives | Race for great seats or divert a party to a beacon. | Check whether players can explain their next goal before adding secret objectives or cards. |
| 9 · Routes | Compare island starts with inland houses. In Middle-earth, compare staying hidden with breaking cover. | Tune links and march costs before adding castle powers or trade. |
| 10 · Endings | Play to the Council with three and seven houses. Compare end time, leader changes and turns spent watching. | Decide whether twelve rounds works and whether eliminated players need another role. |

The original ideas below are retained for reference. They are outside this playtest.

<details>
<summary>Earlier proposals for phases 6 to 10</summary>

## Phase 6: Risk-style battles and garrisons

*Phases 6 to 10 go ahead as written only if phase 5B keeps them.*

> **Preview gate.** Jeremy previews rule changes before code. Build a small playable page at
> `docs/previews/risk-battles.html` with real dice, a castle attack, reinforcements and a garrison move.
> Get his OK, then change the game.

**Asked for:** Risk rules for battle, "fortifications each round according to held castles", and moving
garrisons between held castles. Jeremy confirmed that "fortifications" means new units based on how many
castles you hold, "if it makes sense". Use the preview to check that it does, and suggest a change if armies
grow too fast.

**Proposed battle** *(defaults)*
- The attacker rolls up to 3 dice and the defender up to 2, one per unit. A lone leader or empty walls
  still roll 1.
- Compare highest with highest, then second with second. Ties go to the defender. Each comparison costs
  the loser 1 unit.
- A side with no units left falls, or its castle is captured, only when it loses a comparison it
  *started* with no units.
- **Press the attack** (Jeremy's earlier choice): after each clash, the attacker can go again or stop. The
  attack must end once a clash costs the attacker more than the defender.
- Bonuses that add to every die today add to the **highest die only**, with a total limit of +2. Bonuses
  that add or remove a die still do; the attacker can reach 4 dice with call to arms.
- Rework the four tactics, hero abilities, dragons, the Moon Door, Gandalf's ward and the Ring's effects
  one by one. List each old and new effect in the preview.
- Show the chance to win on the attack button, in both games.

**Proposed reinforcements** *(defaults)*
- The Iron Throne: at the start of your turn, 1 unit for every 3 castles you hold, at least 1. Place them
  in castles you hold, up to `musterCap`. This replaces the automatic muster every second turn.
- War of the Ring: strongholds belong to a side, so each side gets 1 unit for every 3 strongholds, at
  least 1, once a round. The first player of that side to act places them. Limit 5 per stronghold.

**Proposed garrison moves** *(defaults)*
- Once per turn, move any number of garrison units from one castle you hold to another. In War of the
  Ring, use your side's strongholds.
- The two must be linked by land, or both be ports. The Wall still blocks. Enemy land doesn't block.
- After capturing a castle, you may leave some of your army as its garrison.

**Build** the rules once in `Battle.java` for both games. Then update bots, the AI bot's options, the Dead,
battle logs (one battle, several clashes), the battle animation, the chronicle and the rules text. Players
must be able to skip a long battle. Older games keep the old rules.

## Phase 7: plan your turn while you wait

- A player can queue a march, then an attack or other action, during someone else's turn. They can change
  or cancel it any time.
- The plan is saved on the server and private. Don't show opponents that one exists.
- When the turn starts, re-check it against the real rules. Run it only if it still means the same thing:
  same route, no higher cost, same target and no new enemy in the way.
- If anything changed, or trouble strikes, stop there and hand the turn to the player with a clear reason.
  The countdown then runs normally.
- Never reveal a hidden enemy while planning; the preview uses only what the player can see.
- Pressing an attack past the first clash is not automatic unless the player chose it.
- A stand-in or timeout uses a valid plan first, then the bot. Clear the plan when the seat changes hands.

## Phase 8: secret objectives and battle cards

> **Preview gate.** Show Jeremy the full list of objectives and cards, with rewards, before building.

**Secret objectives** *(defaults)*
- Each player draws 2 at the start and keeps 1. Finishing one gives a small reward and draws no other.
- Rewards: 3 gold or 1 battle card in The Iron Throne; 1 unit or 1 battle card in War of the Ring.
- Ideas: hold two ports; win a battle with fewer units; hold a castle for 3 turns; take a castle from the
  strongest side; travel by road and river. Write a separate set for each game.
- An objective never wins the game, must be possible from the player's start, and is revealed when done.

**Battle cards** *(defaults)*
- Earn 1 for capturing a castle, at most 1 a turn. Hold at most 3.
- Each side can play 1 per battle. The attacker picks before rolling. A defender sets a standing choice in
  advance, so nobody waits for someone who is away.
- Start with four: **Reroll** your lowest die; **Ambush**, +1 to your highest die in the first clash;
  **Shield wall**, ignore the first unit lost; **Safe retreat**, stop after a clash that would force
  a loss, losing 1 fewer unit.

Bots must use both sensibly. Test that opponents never receive them in any API answer.

## Phase 9: richer choices on the map

> **Preview gate.** These interact with phases 2, 6 and 8. Preview the numbers together, then add them one
> at a time so Jeremy can play each.

- **Castle specialties** *(defaults)*, one per castle, shown on its icon and card:
  - Port: move a garrison to any other port you hold.
  - Mine: +1 gold a turn; in War of the Ring, +1 reinforcement every second round.
  - Fortress: the defender adds 1 to their highest die in the first clash.
- **Gold deals** (The Iron Throne): offer gold for gold later or for a truce. Both sides must accept, and
  the server moves the gold and makes the truce together. No unenforceable promises. Truces come from phase 2.
- **Comeback boost** *(default)*: from round 4, the house with the fewest great seats, then fewest castles,
  raises its first unit each turn for 1 less gold. Ties all get it. In War of the Ring, the side with
  fewer strongholds gets +1 reinforcement. Bots get it too. Show who has it and why.

## Phase 10: keep everyone involved

- **Battle reactions:** six one-tap reactions during a battle. Limit how often, let players mute them, and
  follow the host's chat setting.
- **Knocked-out players** choose to take over a free bot seat, or stay and vote on Fate.
  - Taking over follows phase 3. In War of the Ring, only a seat on the same side. In The Iron Throne, only
    if they no longer see another living house's hidden information.
  - The Iron Throne: when a new Fate card is due, draw two and let knocked-out players vote for 20 seconds
    *(default)*. Ties or no votes pick at random. Never hold up the game longer than that.
  - War of the Ring has no Fate cards, so offer takeover and watching only.
- **End-of-game awards:** Boldest attack, Worst luck, Biggest betrayal (The Iron Throne) and Longest march.
  Work them out from recorded facts, not event text. Leave out an award nobody earned.
- **Replay:** record moves, battles and castle changes from the start of the game, in a compact form.
  Watch the war on the map after the game ends, with play, pause and speed. Old games without a recording
  just don't offer it.
  - Hidden moves may be shown once the game is over.
  - Keep recordings out of the 2-second polling answer; load them only when opened. Check their size,
    because the server has 512 MB and a small database.
  - "Share" makes a picture of the final map with the awards. A public replay link needs Jeremy's OK.

</details>

## Side job: sharper Westeros map tiles

Do this whenever Jeremy has new files. It doesn't block any phase.

- Jeremy is repainting 15 of 24 tiles in ChatGPT: `r1c3 r2c2 r2c3 r3c0 r3c1 r3c2 r3c3 r4c0 r4c1 r4c2 r4c3
  r5c0 r5c1 r5c2 r5c3`. The other 9 are already good.
- He will put them in `Claude outputs/westeros-repaint/painted/`. The originals are in `pieces/` beside it.
- The source art, current repaints, `docs/WESTEROS_MAP_V2.md` and `scripts/westeros_detail_tiles.py` are in
  `.claude/worktrees/westeros-map/`, not on `master`. Follow that document to rebuild, and ask Jeremy before
  adding the large source images to Git.
- Before rebuilding, compare each repaint with its original at full size: 3:2 shape, nothing moved, and no
  added or missing buildings, rivers or coast. Keep a backup of the old repaint. When a new `.png` replaces a
  `.jpg`, make sure only one file has that tile's name.
- This is artwork only. Don't change castle positions, terrain or `MAP_VERSION`.

## What to report after each phase

What players will notice, test and build results, what you checked in the browser, the defaults you used,
anything not finished, and screenshots at desktop and phone size.

## Jeremy's answers (2026-12-24)

1. The scroll bug is in The Iron Throne on a phone.
2. Fortifications each round means new units according to castles held, if it plays well.
3. Raising one or two units a turn is fine. That is today's rule.
4. One Render service is enough; he only uses one.
5. The Render address he uses is **https://wargames-adqa.onrender.com**. Use it as the one shared link, and
   replace the `wargames.onrender.com` examples in `docs/GUIDE.md` with it.

Jeremy removes `wargames-4m05` and `wargames-5l35` in Render himself. Don't delete or change any Render
service. Before he does, he should check that neither has saved games or database settings he needs.
