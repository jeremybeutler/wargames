# Saturnine: rules reference

What the Saturnine campaign takes from the tabletop game, where it came from, and where it departs.
All wording here and in the game is our own. Nothing is copied from Games Workshop art, text or models.

Unofficial fan project. Warhammer: The Horus Heresy and its names belong to Games Workshop. Check their
fan-content terms before deploying this campaign publicly.

## What "Saturnine" is

| Question | Finding | Source |
|---|---|---|
| Edition | Third edition of The Horus Heresy (Age of Darkness), launched by this box in July 2025 | [Wargamer][w], [WarCom contents][box] |
| Setting of the box | The **Dropsite Massacre on Isstvan V** | [WarCom Sunday Preview][sun] |
| Is it the Siege of Terra battle? | **No.** The Saturnine Wall engagement shares only the name. The box is named for the armour pattern | [WarCom][sun], [Wargamer][w] |
| Armies suggested | Decals focus on **Salamanders** and **Iron Warriors** | [WarCom Sunday Preview][sun] |
| Contents | Saturnine Praetor, MkII Centurion, 6 Saturnine Terminators, Saturnine Dreadnought, 40 MkII Legionaries, Araknae platform, disintegrator weapons | [WarCom contents][box] |

So the campaign is set on Isstvan V, played as the Salamanders, first against the Sons of Horus and then the Iron Warriors.

## Rules sources

Rules version tag used in saves: `aod3-1.3`.

- Rulebook v1.3 (Oct 2026 FAQ) as indexed at Wahapedia: [rules of battle][rob], [principles][poc], [missions][mis], [Legiones Astartes][la].
  This is an unofficial index. Tables (melee hit, wound, deployment maps) were read from its images on 2026-12-24.
- [Tactical statuses][stat], [advanced characteristics][adv] and [challenges][chal], Games Workshop.
- Background: [1d6chan][lore], a fan wiki with some contradictions. Used only for the broad order of events.

## Verified and implemented

- **Turn**: Start; Movement (reserves, move, rout); Shooting (attack, morale); Assault (charge, challenge, fight, resolution); End (statuses, victory). Core missions last 4 battle turns.
- **Tests** are 1D6 at or over a number. **Checks** are 2D6 at or under a characteristic; double 1 passes, double 6 fails.
- **Movement**: M inches, 1" from enemies, 2" coherency (6" vertical). Rush adds I, then no shooting or charging. Heavy cannot rush. Difficult terrain is -2 M. Dangerous terrain wounds on a 1 (AP2).
- **Shooting**: BS table including snap shots, fire groups, one save per wound, damage mitigation afterwards. No armour save when AP is equal to or lower than the save.
- **Statuses**: Pinned (no move), Suppressed (snap shots), Stunned (no reactions), Routed (falls back). Any status: cannot hold objectives, charges are disordered, fights at initiative 1. Recovered on Cool (Leadership for Routed).
- **Panic**: losing 25% of a unit to one attack forces a Leadership check.
- **Charge**: 12" and line of sight; set-up move from M+I (Heavy: M only); volley fire with Assault weapons; 2D6 keeping the higher die; a failed charge risks Stunned.
- **Challenges**: gambits, Focus roll, challenge advantage, outside support, glory.
- **Fight**: initiative steps, pile-in by I, combat resolution points, Panic with the difference as a penalty, then hold, disengage, fall back, pursue, gun down or consolidate.
- **Reactions**: 1 per player turn, +1 from 1,501 points (see adaptations for the default). One per unit per turn. Reposition, Return Fire, Overwatch, Heroic Intervention, Intercept, Smokescreen, Medic, and one Legion reaction per battle.
- **Area terrain**: Light 6+ cover, never blocks sight. Medium 5+, blocks past 3". Heavy 4+, always blocks. All of it is difficult.
- **Objectives**: within 3", Tactical Strength plus Line, no status, not in combat. Line adds VP.
- **Core missions and deployment maps**: The Heart of Battle, The Crucible of War, Take and Hold; Search and Destroy, Hammer and Anvil, Dawn of War on 72" x 48".
- **Unit and weapon profiles** in `frontend/src/saturnine/data/` match the Legiones Astartes list, points included.
- **Legion rules** (Salamanders, Iron Warriors, Sons of Horus) come from summaries of that list, so treat exact wording as less certain than the rest.

## Deliberate adaptations

| Adaptation | Why |
|---|---|
| Sight lines are drawn in 3D from model height, so a wall can be seen over from a bastion | The physical game does this by eye |
| Ruins are solid walls standing in rubble (area terrain) | What you see is what blocks you |
| Casualties are picked automatically: wounded first, then ordinary troops, then leaders | Same freedom the owner has, without a click per wound |
| Blast and flame templates are placed for the best legal result | Same outcome as careful placement |
| Set-up moves, charge moves and pile-ins are placed automatically at legal distances | Little choice in them, many clicks |
| Small battles use the 2-reaction allotment by default (skirmish can choose the rulebook value) | One reaction a turn left too few decisions under 1,500 points |
| Seven campaign battles with their withdrawal, sabotage, bombardment, bounty and reinforcement rules; supply, experience, honours, doctrines and consequences | Original. Listed as such in the field manual. Campaign battles do not use the Line bonus to VP |
| Muster limits: an officer, a Troops squad, one High Command, no more officers than squads, one war-engine (two in larger forces) | A short stand-in for the full detachment chart |
| A unit can keep its own Legion's rules inside another Legion's force | For the stragglers who join the campaign |
| Up to three people share a side at an online table. Squads are split by points, a phase ends when all of them have finished, and a reaction is offered to whoever has the squads | The rulebook assumes one player a side |
| Boards are original | No official Saturnine board layout was found |

## How to check it

- `node --test scripts/saturnine.test.mjs` covers the rules, the AI and saved games.
- `node --test scripts/saturnine-campaign.test.mjs` covers the campaign and the ready-made forces.
- `node --test scripts/saturnine-table.test.mjs` covers shared battles: who may give which order, and every device agreeing.
- `SaturnineControllerTest` covers the server side: seats, the order list, dice and the host's duties.

The rules live in `engine/` and never touch the screen. Every order, the player's or the AI's, goes through `act()` in `engine/game.js`,
which refuses illegal ones with a reason. The dice come from a seed kept in the saved state, so a battle can be replayed from its orders.

At an online table the server keeps the seats and one numbered list of orders. It adds a random number to each order as it accepts it, and the dice follow
from that, so nobody can work out a roll in advance. Every device replays the same list through `net/table.js`. The server does not know the rules:
it checks who is asking and in what order, and each device skips an order its own rules refuse. This is meant for friends, not for ranked play.

## Not implemented

Vanguard scoring, frag grenades, Giant Killer, psychic powers, flyers, transports and embarking, buildings, Lords of War, Primarchs, allied detachments, Evade, Death or Glory, Nullify.

[w]: https://www.wargamer.com/warhammer-the-horus-heresy/saturnine
[box]: https://www.warhammer-community.com/en-gb/articles/kob2ooam/saturnine-whats-in-the-box/
[sun]: https://www.warhammer-community.com/articles/zojna4pr/sunday-preview-the-horus-heresy-begins-with-saturnine
[stat]: https://www.warhammer-community.com/en-gb/articles/ainqvvwt/rules-in-the-age-of-darkness-what-are-tactical-statuses/
[adv]: https://www.warhammer-community.com/en-gb/articles/fstxtjge/rules-in-the-age-of-darkness-how-do-advanced-characteristics-work/
[chal]: https://www.warhammer-community.com/en-gb/articles/zxczxmzi/rules-in-the-age-of-darkness-a-challenge-of-champions/
[rob]: https://wahapedia.ru/heresy3/the-rules/the-rules-of-battle
[poc]: https://wahapedia.ru/heresy3/the-rules/principles-of-combat/
[mis]: https://wahapedia.ru/heresy3/the-rules/battles-in-the-age-of-darkness/
[la]: https://wahapedia.ru/heresy3/factions/legiones-astartes/
[lore]: https://1d6chan.miraheze.org/wiki/Drop_Site_Massacre
