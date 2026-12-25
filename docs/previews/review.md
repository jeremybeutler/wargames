# Which Iron Throne would we play again?

**My pick is [A Court of Ravens](court.html).** It gives everyone a reason to watch the same three places. By the time you ask a friend to stay out of Riverrun, you have already decided where you need their gold to go instead. That is a conversation worth testing before building a bigger battle system.

[Open all three trials](index.html) · [Field notes and defaults](../plans/progress.md)

Open index.html directly on a computer. For a phone on the same trusted Wi-Fi, run `node scripts/preview-trials.cjs --lan` from the project root, open the printed phone address and press Ctrl+C when done. The preview serves just the trials, six portraits and one map. No account, game server or live deployment is involved.

## Three games at the table

I had no new play notes from friends. I ran three complete local Chrome games with my actions scripted through the same player API the page uses. I watched the game views and checked their public events. The human-side strategy recruited at friendly castles, aimed at the nearest unowned great seat and pressed through trouble. I used the compact 1,000-mile setting, easy rivals, clocks off and a disposable server with shorter pauses between bot turns. These runs show sequences of decisions. They cannot measure normal wall-clock time, bargaining, attention, or how much a first-time player learns from tapping the map.

| Seat and screen | Result | The moment to keep | The moment to cut |
|---|---|---|---|
| Tyrell, 375 × 812, against Stark and Lannister | Won round 10 | Stark accepted my round-two truce. Olenna sailed 117 miles to Sunspear. The Dead breached the Wall in the very round I took King’s Landing. | Sunspear needed three victories, 17–8, 20–3 and 20–4. After the first I had little reason to reconsider. On the phone the last battle at Castle Black covered my winning board. |
| Baratheon, 1280 × 812, against Stark | Won round 14 | Stannis hit short rations on the Boneway. Paying a price to keep moving was a real decision. | By round 14 I held 88 gold and fielded eight units. Casterly Rock fell 28–4. The interesting question was where to spend a turn, while gold mostly counted up. |
| Greyjoy, 375 × 812, against Stark | Lost round 39 | Holding three seats made the choice to go north feel consequential. At Winterfell I went from ten units to none and an heir returned to Pyke. | My policy kept chasing Winterfell, then Riverrun, even as the Dead overran the north. Theon’s final defence was 4 against 128. Displaying forty individual dice hid the one thing I wanted to know, whether a retreat could still save me. |

The nine gold keeps give the war a readable shape. Keep their names, the map, succession and the feeling of winter arriving in the middle of someone else's plan. Explain *why* a route stops and what a defender will lose before asking for a commitment. The repeated one-unit sieges, individual dice in huge armies and separate notices for routine income can go. My simple targeting policy helped cause the Greyjoy defeat. A human might have turned south sooner. These games do not establish win rates.

## Three ways to spend the next hour

Each trial is a local solo slice intended for 5–10 minutes of considered play. All use the project map and portraits. The full-game targets remain 45–60 minutes, a first decision within two minutes, and under two minutes between meaningful choices. Try one round without reading the longer rules first.

### A · [The Iron Road](road.html) — tactical conquest

Choose a source, raise troops, then use two orders to attack or transfer troops along links. Compare high dice in pairs. After a good clash, risking another costs no order. A bad clash closes that route for the turn. Decide whether to leave enough defenders or gamble on the next keep.

The trial drops individual movement points, terrain prices, money, diplomacy and the Dead. It borrows the clashes and garrison moves of phase 6, with a short linked map in place of free movement. A complete version could add phase 7 planning and phase 10 battle summaries. **Effort is moderate to high.** The risk is a dominant stack and long waits while one friend presses attacks. Test the free press first. Does a second player want to watch?

### B · [A Court of Ravens](court.html) — simultaneous politics

Three keeps seek backing each council. Divide gold in secret, decide how much to bank and reveal at once. A costly victory might leave you unable to buy the vote that completes your mandate. The bot commits before you do. Its public preference gives you something to reason about.

This removes marching, army dice, winter upkeep and elimination. It uses simultaneous planning from 7, a private objective from 8 and a limited economy from 9. A full table could add one enforceable public deal per council. **Effort is moderate.** The hard parts are private submissions, deadlines and simultaneous reveals. The risk is that bids feel arbitrary or friends collude. Ask each player to explain one bid they changed because of another person. If nobody can, the design needs better public clues.

### C · [The Last Watch](watch.html) — rivals against winter

Stark and Baratheon must hold three fronts against the Dead. See your rival's deployment, send your own soldiers, then decide whether to burn a scarce reserve. Covering their weak front may save everyone. Overcommitting to the same tower may steal the glory. Three breaches end the game for both.

This turns the Dead into a forecast, drops conquest and recurring income, and replaces permanent alliances with a shared loss. It uses the reinforcement choice from 6, limited cards from 8 and an end-of-game comparison from 10. **Effort is moderate to high.** Forecasts must scale with player count. The player behind might deliberately sink the table. Try the last three nights while trailing and see if rescuing the realm still feels worthwhile.

## Decision

Choose **Road** for a war of manoeuvre, **Court** for the fastest route back to a conversation, or **Watch** for a story people survive together. My preferred mix is Court with a single forecast winter crisis between councils. Test Court alone first so we can tell whether the bidding works. No permanent redesign or changes to phases 6–10 have been made.
