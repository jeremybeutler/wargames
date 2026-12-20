# Plan: roads and rivers in War of the Ring and The Iron Throne

Status: waiting for approval. No game code has changed.

## What players get

Pick a destination and choose how to travel:

| Way | Speed | Seen? | Risk |
|---|---|---|---|
| **Wilds** | As today: 15 miles a point on plains, less in rough ground | As today: mountains hide you, forest might | None |
| **Road** | 20 miles a point, whatever the ground beside it | Always seen until your next turn | 1 in 6, written for the character |
| **River** | Same as a road | Same as a road | 1 in 6, with its own river trouble for the character |

Roads and rivers are always optional. The march glides along the real bends of
the road or river, with a trail and a mark for each day, for every player watching.

## How things work today

- A move is one straight line, and each party moves once a turn. There is no
  route-finding.
- Neither game has road data. The four "routes" in the map editor are the story
  paths of the Fellowship and others, not roads.
- A river is slow ground: 10 miles a point along it, plus 1 point to cross it.
- The river lines were traced from the map art, and they are in pieces. Joining
  ends up to 5 miles apart still leaves 73 separate pieces in Westeros (the
  longest is 150 miles) and 42 in Middle-earth. They work for crossings, but not
  for travel.
- War of the Ring slides parties in a straight line. The Iron Throne has no
  movement animation.

So travelable rivers have to be drawn by name, the same way as roads. The old
river lines stay for crossings.

## Rules

1. **Choosing.** A destination offers the wilds, plus a road and a river route
   where each one covers at least half the trip and costs fewer points than the wilds
   (or the wilds are impassable). One march uses one kind.
2. **Getting on and off.** You walk to the nearest useful point and leave where you
   like. Those parts cost normal wilds points, crossings included.
3. **Stopping.** You can stop anywhere along the way. If the destination is too far,
   the game offers the farthest point you can reach this turn.
4. **Crossings.** Roads bridge rivers for free. A river route doesn't pay to cross
   the river it follows.
5. **Being seen.** Anyone who used a road or river stays visible until their next
   turn, even if they stop in the mountains. Wearing the Ring still hides Frodo.
6. **Risk.** One die per road or river march. On a 1, the character's trouble
   happens partway. They choose to:
   - accept the cost and finish the march, or
   - leave the route and stop there for the turn, at no cost.
7. **Costs.** All small, and never fatal:
   - start your next turn with 3 fewer movement points
   - −1 die in your next battle, never below 1
   - lose 1 unit, never your last
   - Ring's burden +1 (the Ring-bearer only)

   *Change from the preview:* lost movement comes off the next turn. Parties move
   only once a turn, so taking it from this turn would cost nothing.
8. **Winter (The Iron Throne).** Roads and rivers under the snow lose their speed,
   except for the Starks. This keeps snow meaningful.
9. **Who can't use them.** The Dead use neither. Dragons fly, so they don't need to.
   Seas, ports, the Iron Fleet and the Wall keep their current rules.
10. **Mount Doom.** No road or river reaches it. The last stretch is always wilds, so
    roads don't make the Ring easier to destroy.

The preview's "+1 die for arriving unseen" is not in this plan. It is a battle rule
and can come with those changes.

## Proposed map

Final lines will follow the painted map. Names are for approval.

**Middle-earth roads**
- East Road: Grey Havens, Hobbiton, Bree, Weathertop, Rivendell
- Greenway: Fornost, Bree, Isengard, Edoras, with a branch to Helm's Deep
- Great West Road: Edoras, Minas Tirith, Osgiliath, Minas Morgul
- Harad Road: Black Gate, Ithilien, Pelargir, Umbar
- Old Forest Road: Rivendell, Mirkwood, Dale, Erebor
- Dimrill Road: Moria, Lothlórien
- Road to Rhûn: Black Gate, Rhûn
- Sauron's Road: Black Gate, Barad-dûr (stops short of Mount Doom)

**Middle-earth rivers:** Anduin, Brandywine, Greyflood, Isen, Entwash, Running River

**Westeros and Essos roads**
- Kingsroad: Castle Black, Winterfell, Moat Cailin, The Twins, Harrenhal,
  King's Landing, Storm's End
- River Road: Harrenhal, Riverrun, Casterly Rock
- High Road: Harrenhal, The Eyrie
- Goldroad: Casterly Rock, King's Landing
- Roseroad: King's Landing, Bitterbridge, Highgarden, Oldtown
- Ocean Road: Casterly Rock, Lannisport, Highgarden
- Dornish roads: Storm's End and Highgarden to Yronwood, then Sunspear
- Northern branches: White Harbor, Deepwood Motte, The Dreadfort
- Valyrian roads: Pentos, Norvos, Qohor, Vaes Dothrak; Volantis to Meereen

**Westeros and Essos rivers:** White Knife, Trident, Blackwater, Mander, Greenblood,
Rhoyne

A river is only included if the map art shows it.

## Build steps

### 0. Clear the way
The AI-bot work is uncommitted in `GameSessionController.java`, `WarBot.java`,
`Gameplay.vue` and `ThronesGameplay.vue`, which this plan also changes. Commit or
finish that first, then build on a new `roads-and-rivers` branch.

### 1. Draw the map
- Add `middle-earth-ways.json` and `westeros-ways.json` to the backend resources:
  a name, `road` or `river`, and a list of points. Places are named, so a route
  always meets its castle.
- Draw them over both maps, very lightly, at all zoom levels.
- **Done when:** you have approved a picture of each map, every route touches the
  places it names, and no Westeros route crosses sea.

### 2. Find routes
- New `TravelNetwork.java`, shared by both games: loads the lines, joins them at
  junctions, finds the cheapest route of one kind, and finds how far a party gets.
- It uses the current `MovementPathCalculator` for wilds stretches, so wilds prices
  can't change.
- **Done when:** tests cover known trips (Hobbiton to Rivendell, Winterfell to
  King's Landing), free bridges, partial marches, snow and "no route nearby".

### 3. War of the Ring rules
- `movement-preview` returns up to three options, and `move` takes the chosen one.
  The server works out the route again and never trusts the client's.
- Send other players the path only when they are allowed to see the party.
- **Done when:** existing movement tests still pass unchanged, and tests prove a
  hidden party's path never leaks.

### 4. Smooth march in War of the Ring
- Move the preview's march into shared frontend code and replace the straight glide.
- Show every option on the map in its own colour, with miles, points and risk, before
  confirming.
- **Done when:** it works on desktop, phone and TV mode, and reduced motion skips
  straight to the end.

### 5. Risks in War of the Ring
- Move the 17 road risks from the concept page into the game and write 17 river ones.
- If trouble strikes, the march pauses until the player chooses. The pause is saved,
  so a refresh or reconnect doesn't lose it.
- Add each event to the chronicle.
- **Done when:** tests cover every cost, the last-unit rule, Frodo's burden and
  reconnecting mid-choice.

### 6. War of the Ring bots
- Bots compare the options when they march. Today they only test straight lines.
  Frodo's bot avoids roads when enemies are near.
- Tell the optional AI bots (`WarAi`) about roads and rivers.
- **Done when:** bots finish games without getting stuck and use all three ways.

### 7. The Iron Throne
- Repeat steps 3 to 6 using the shared code: 26 road risks, 26 river risks, snow,
  the Wall, and `ThronesBot`. The Dead's bot stays as it is.
- This also gives The Iron Throne its first movement animation.
- **Done when:** its existing tests pass, along with new ones for snow, the Wall and
  the Dead.

### 8. Finish
- Update the rules text in both games and `docs/GUIDE.md`.
- Play one full game of each in the browser.

Games already in progress will keep loading: new saved fields start empty, and the
map lines ship with the app, so there is no database change.

## Risks in the plan

- **Drawing the lines well is the biggest job.** A road that ignores the painted
  mountains will look wrong. That is why step 1 ends with your approval.
- **Faster travel changes the balance.** Roads help whoever attacks, and the speed
  (20) and chance (1 in 6) are untested guesses. They will be single numbers that are
  easy to change.
- **Westeros is big.** At its default 2,500 miles wide, Winterfell to King's Landing
  by road still takes several turns. This plan doesn't change the map's scale.

## Not included

Cutting The Iron Throne to nine great seats, press the attack, new coalition rules,
tactical battles, and The Horus Heresy.
