
## Phase 0

Local master passed 143 Maven tests and the Vite build. Played into four fresh campaigns using headless Chrome at 1280×812 and 375×812 with isolated H2. A simulated API 503 stopped polling in all four. Screenshots in backend/target/check (local only). No physical devices.

## Phase 1

146 tests and Vite passed. Both Chrome sizes in both games resumed after 503 and a local API restart, then recovered cleared cookies (retry screenshots). New games use 0.9 snap radius, saves default to version zero. Generate a fresh 84-bit code on demand so only hashes persist. Rate limit 16/min, peer address until proxy hops verified. Exact road and trouble paths covered in Java, not driven through every map tap. Restored the one-unit message.

## Phase 2

150 tests and build passed. Chrome desktop and phone confirmed the new goal and bot-accepted truce in Houses, plus recovery in both games (p2 screenshots). Version 2 uses plan defaults, including ties continuing, 3 living houses, truce including current round and oath penalty through two following rounds. Old versions retain full conquest. Human bargaining and balance untested.

## Phase 3

156 tests and Vite passed. Both games and sizes in Chrome exercised pause/resume, recovery, leave, return and concurrent claims (200/409, prior cookie and recovery both 403). Observed one-minute timeouts advancing both games. JVM tests cover prior deadlines and pending trouble. Defaults 3 minutes, old games off, hard stand-in after 3 misses, stop for trouble, restart after 30 seconds late or JVM restart. Joining on. Real host sleep not verified.

## Phase 4

156 tests and build passed. Chrome 360×440 reproduction: scroll to the bottom of picker, lobby or Houses. Bottom at 540px, tutorial 514px tall and rules unreachable. After fix bottom 440, tutorial scrolls within 408 and opens rules. Checked both games at 1280×812, 375×812, 360×640 and 360×440 including chat focus (final4 screenshots). Ring fit already. No physical keyboards, iPhone or Android. Did not force battle/victory overlays.

## Phase 5

158 Maven tests, Vite and Node worker test passed. Temporary keys verified offline encryption and signing. Both games and Chrome sizes confirmed active worker, empty cache, default permission and hidden controls without keys, plus recovery and racing claims. One receiving browser per seat, 60-second TTL. Automatic review rejected blueprint inclusion under the no-Render instruction, so only the guide documents variables. No live push, physical vibration or iPhone testing.

## Phase 5B · step 1

Played three full scripted games through the browser player API with shortened bot waits and 1,000-mile maps. Tyrell won R10, Baratheon R14, Greyjoy lost R39. No friends’ notes. Recommend Court. Separate local trials use 12 rounds, 10 councils, 12 nights. Early tests exposed abrupt defeats, so Road now protects homes and Watch has scouting. All six final desktop/phone games finished and restarted, plus 360px launcher checks. 158 Maven tests and Vite passed. Human thinking time, bargaining and physical phones unverified. Local screenshots in backend/target/check/gallery.html. Stop here for the choice.

## Phase 5B · step 2, first version

Jeremy chose neither trial as it stood: he wants both full campaigns reworked, with Thrones marches going from one named place to another. Codex wrote the Kingsroad (Thrones, rules version 3) and Fires of Middle-earth (Ring, rules version 2) as host options, then hit its usage limit before committing. Claude finished them on the branch `campaign-rework`.

Bot games found two faults. Sauron won 29 of 30 under the new Ring rules, because a forced march could end in an attack on Frodo; it can't now, and the Free Peoples won 19 of 30 (16 of 30 on the classic rules in the same run). Many Thrones games had no winner after 60 rounds; the Great Council now ends every Kingsroad game by round 12 (60 of 60, 3, 5 and 7 houses). Bots with no good fight go back to their nearest castle to raise troops.

Defaults: council after round 12, press costs 2 gold, the Dead stop at 8 units, beacons give 2 units or 3 burden, forced march +5 then -3. Also includes the repainted Westeros map, and removes the hairlines between its zoom tiles. Bots can't show how people bargain or whether 12 rounds feels right.

## Phase 5B · step 2 verification

Preserved the first campaign version as ad9f52a. Applied only the reviewed difference to Claude’s committed work. The tree at b2846bb matches 8faf752 exactly. No branch merge. Updated both first-run guides and the Council tiebreak explanation. The revised phases 6–10 are playtest questions pending Jeremy’s decision. Classic remains the default.

170 Maven tests, Vite build and the worker test passed. scripts/check-campaigns.cjs hosted both options in Chrome at 375×812 and 1280×812, checked returning Classic players get the new guides once, reloaded, marched to White Harbor, rallied at Weathertop and started a partial march toward Black Gate. Classic also passed phone checks down to 360×440. Screenshots are in backend/target/check/verified*.png locally.

Claude’s separate uncommitted alert and audio work remains in its checkout. Its build, 170 backend tests and simulated device guidance and reopening checks passed. No physical phones, live push, audio playback or group playtest. Earlier balance runs are Claude’s recorded results.

## Classic named routes, audio and alerts

New Thrones games use named destinations, route planning, the siege follow-up and capped Dead. Classic (v4) has no Council. The optional Council (v3) ends after 12 rounds. Saved games keep their rules. Simultaneous starts reproduced a snow cache exception, fixed with a concurrent map. Ported Claude’s existing audio and alert work, fixed completed-seat reopening and stale guide callbacks. The source checkout is untouched.

172 backend tests, Vite, the worker test and both Chrome test scripts passed at 375 and 1280 for both games. Checked a Classic and Council march, both Ring journeys, effects scheduling, independent switches, reload, simulated consent, subscriptions, test alerts, opt-out and standalone reopening. No live push, physical speakers or physical iPhone. Existing local MP3 files and notification keys are excluded.

## Siegeworks · standalone battle preview

Three original illustrated boards, attack or defense against a bot, six rotating cards, two roads, 150-second time limit. Separate from campaign combat and saves. Open /siege/index.html or generate the offline copy with scripts/package-siege.cjs. Fixed the setup board refresh and missing offline card art.

172 Maven tests, Vite, worker test, campaign and alert checks passed. Four engine tests include 96 simulations. Nine Chrome games at 1280×812, 375×812 and 360×640 completed with accelerated frames, including both outcomes, dragging, orders, pause, rematch and changing sites. Also checked live animation and offline touch deployment. No physical device, multiplayer or human balance testing.

## Phase 6 · Risk-style battles, built

Approved and built for new campaigns in both games. An attack can be pressed until a clash goes against the attacker. Jeremy's Ring-bearer rule: the army is pressed like any other, but the attack that takes the last unit can't also take the leader's life. Saved games keep the old battles (`riskBattles` is false for them). Rules and choices are in docs/GUIDE.md under Battles. Preview: docs/previews/risk-battles.html. Not built: garrison moves.

Changed from the earlier proposal, because exact odds showed problems: Flank adds an attack die and the Voice of Saruman gives −2 on the highest defence die (taking a defence die away lowered the chance to capture); extra dice are rolled and the best kept, so nobody uses more than three or two. When an attack ends changes the pace, not who wins in the end.

209 backend tests pass, 37 of them new. 12 rule tests for the preview (scripts/risk-rules.test.mjs), including the published Risk odds. Both games played in the browser pane against a local test server: attack, press, stop, a page reload mid-attack, the Ring-bearer rule from both seats, a watcher's phone-sized screen and hard bots. The Playwright scripts (check-campaigns, check-mobile, check-alerts, check-trials, check-siege) were not run: playwright-core wasn't found on this computer. No physical phone or human play.

## Phase 6 · Armies that recover, built

Jeremy approved five changes for new games in both campaigns after playing the Risk battles: bigger starting armies and garrisons, regrouping at a friendly castle, War of the Ring garrisons that regrow, and leaving units in a captured castle. They also asked for a stronger Winterfell because the Dead are close, without being unfair. Rules and numbers are in docs/GUIDE.md under Winning units back. Saved games keep their sizes (`replenish` is false for them).

Choices made while building: the Dead's growth cap doubles to 16, heirs rise with 2 units, and Reaving takes castles of 2 or less, because all three were set for armies half the size. Winterfell's extra 2 defenders can't leave, so the Starks' field army stays level with the Lannisters'. Exact odds of taking a seat within five turns, one attack a turn: a house army of 6 with no refill, 72% at an ordinary seat of 4, 46% at Sunspear (Martell bonus), 23% at Winterfell. A Dead host of 8 that keeps growing: 88%, 64% and 47%. No whole-game balance simulation was run.
