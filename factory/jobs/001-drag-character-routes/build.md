# Build: drag a character to plan a march

Round 2, answering the reviews in `round-1/`. Commits `1b64235` and `749a610` on
`factory/001-drag-character-routes`.

## Review points

| Blocking point | What was done |
|---|---|
| Code 1: right or middle button starts a drag | Fixed. `pressIcon` ignores any mouse button but the left. Browser: a right-button drag draws no line and sends nothing. |
| UI 1: War of the Ring portraits start the browser's image drag | No change; not a fault. `Gameplay.vue` already has `.play-map-world img { pointer-events: none; }`, which covers the portraits. Browser: their computed `pointer-events` is `none`. The Iron Throne needed its own rule because its version only covers the map images. |
| UI 2 and UX 1: 20 px grab area on phones | Fixed in both games. While `canMove`, a finger within 22 px of the middle of your icon grabs it, unless it lands on another marker, a card or a control. The icon looks the same. A tap there still plans a move as before, and a second finger can still pinch. The same area counts as your icon when letting go. |
| UX 2: letting go off the map plans a hidden march | Fixed. Letting go outside the map stage, or on the zoom buttons, recap, toasts or anything else on top of the map, calls the drag off. **This narrows AC4**, which says "elsewhere the target is the pointer's position". Empty margin inside the stage still clamps to 0-100. |

Two of the code review's optional points were also done: a lost release no longer blocks later drags, and the
line is only updated when it moves. Other optional points were left: grab cursor, a ring at the line's end,
shared line styles, a larger touch threshold, and a War of the Ring phone hint before Move is pressed.

## What changed, file by file

- `frontend/src/routeDrag.js` (new): the drag gesture shared by both games: press, 6 px threshold, line,
  release, calling off, and ignoring the click that may follow.
- `frontend/src/Gameplay.vue`: uses the helper, draws the line, adds `data-marker` to map icons, holds the
  Follow camera during a drag, and doesn't pan when a finger grabs your icon. Hint, notice and button wording.
- `frontend/src/thrones/ThronesGameplay.vue`: the same wiring, turn hint and How to play wording. Portraits in
  army icons no longer take pointer events.
- `frontend/src/WotrTutorial.vue`, `docs/GUIDE.md`: wording, including that letting go off the map calls it off.

## Acceptance criteria

"Browser" is a throwaway script (not committed) driving headless Chrome in both games at 1400x900 and 390x800,
with mouse and emulated touch. "Read" means checked in the code only.

| AC | Result | Proof |
|---|---|---|
| 1 | Met | Browser: 4 px stays a tap; a longer move draws the line without panning, with no Move press. |
| 2 | Met | Browser: line end under 1 px from the pointer, also after a wheel zoom mid-drag; no request before release. Read: starts at the party's `x`, `y`. |
| 3 | Met | Browser: one preview per release, no move request. Read: the existing preview functions are reused. |
| 4 | Met, two exceptions | Browser: exact `x`, `y` on a stronghold or castle; pointer position on open map. Read: other parties, Mount Doom, clamping. Exceptions: off the map or on a control calls it off (above); in the Iron Throne, a castle or army where you already stand plans nothing, as tapping one there plans nothing. |
| 5 | Met | Browser: own icon, `pointercancel` and second finger send nothing and clear the line and any earlier plan. Read: `canMove` turning false. |
| 6 | Met | Browser: no card or second request after a drag; the next tap works. |
| 7 | Met | Browser: tap shows your card, other icons don't drag, map drag pans, wheel zooms, pinch zooms (phone size). Read: map and marker taps, `canMove` false, Follow camera. |
| 8 | Met | Read: all listed places. |
| 9 | Met | `npm run build` passes. |
| 10 | Met | 142 backend tests pass; nothing under `backend/` changed. No new server rule, so no new JUnit test. |

## Test and build results

- `mvn -o -q test`: passed, 142 tests, 0 failures, 0 errors, 0 skipped.
- `npm run build`: passed.
- Browser script: no failures at phone size in either game. At desktop size one check still fails in both
  games: a pinch whose first finger is meant to land beside the icon. Chrome snaps that emulated finger onto
  the icon, and a pinch starting on a marker was never tracked, before this job either. One Iron Throne run
  also stopped with a script error at page load; the cause wasn't confirmed, and two reruns got past it.

## Worth knowing

- No real phone, Safari or Firefox was tried. The 44 px area in particular should be felt on a phone.
- In the Iron Throne, an existing plan's bubble can cover your own icon; cancel the plan before dragging again.
- Calling off a War of the Ring drag also leaves move mode, even if Move was pressed first.
- Existing issue, not changed: by reading, after a touch pan in the Iron Throne that produces no click, the
  next tap on the open map can be ignored.
