# The Vesper War

A 3D campaign beside War of the Ring and The Iron Throne, in an original setting. The structure (lanes, gates, a
final siege, visible plans against the AI) grew out of the War for Terra demo. The names, fleets, emblems, worlds,
ships and story are new, because the demo's belong to Games Workshop.

**Premise.** Six lamps at Vesper light every star lane. Four fleets, the Unlit, have sworn to put them out after the
light led their people astray. Four more, the Vigil, have sworn to keep them burning. Neither side is simply wrong.

## Shape
- **Rules** (`Vesper*.java`) run on the server for solo and online play. The client never decides an outcome.
- **Seats are fleets.** Each side acts in one turn. Teammates command their own fleet and share any unclaimed
  ones, so solo, 1v1, co-op and 4v4 use one rule set. A side with no active players is run by the AI.
- **Information.** Against the AI, its next orders are intercepted and shown. Against people there are no
  forecasts: enemy fleets show only within sensor range (one lane), and stance, tactics and supply stay hidden.
- **3D client** (`frontend/src/vesper/`) is loaded only when this campaign opens.

## Making a turn clear
- **One thing at a time.** The panel shows the turn, one fleet, one target or one world, never several at once.
- **The goal is always on screen:** six lamps, four gates, and whether Vesper can be attacked now.
- **Suggestions come from the server** (`VesperAi.advise`), worked out once per change to the war and kept in
  `War.hints`. They use what that side can see: hidden fleets stand where they were last seen, and against people the
  enemy's supply, cards and standing orders are left out. `advice.js` only puts the reasons into words.
- **The guide** (`VesperGuide.vue`) is eight pages before the first turn and one page for each rule that arrives later.

## Changes to the demo's rules
| Change | Why |
|---|---|
| Battles pause after the opening volley: press, hold or withdraw | A decision with real information in it |
| Standing orders for defenders: hold, counter-fire, elastic | Defence is a choice without waiting for the other player |
| A routed fleet cannot attack on its next turn | The demo only punished whoever moved second |
| Harder AI thinks further ahead; no hidden combat bonuses | Fair difficulty |
| Tactics from round 2, doctrines and bounties from round 3, events from round 4 | Teaches one thing at a time |
| A shield keeps everyone out of Vesper until round 5 | One rule to learn first: take two gates |
| Every held world has a garrison of 3 while no fleet guards it, and Vesper's walls always add 6 | An empty world used to be stronger than a guarded one |
| Winning at Vesper costs the attacker no ships | "Each win puts out a lamp" is now the whole rule |
| Recruit plays no tactics | A new player who follows the suggestions should win |
| The Vigil's war-ending beam waits until the shield falls (round 5) and weakens as lamps go out | It could win the war in round 2 on one 74% roll |

## Regressions to watch
Shared files touched: `App.vue`, `Gameplay.vue` (campaign list), `SeatMenu.vue`, `lastGame.js`, `sw.js`,
`GameGuard`, `GameCodeController`, `GameSession`, `GamePush`, `TurnClock`. Old codes and saves must still open.
