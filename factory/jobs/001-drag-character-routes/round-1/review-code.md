VERDICT: CHANGES

## Blocking

1. `frontend/src/routeDrag.js:128` (`pressIcon`): a right or middle mouse button drag on your own icon starts a route drag.
   - What goes wrong: `pressIcon` never checks `event.button`, and both callers run it before their own `event.button !== 0` guard (`Gameplay.vue:1116-1117`, `ThronesGameplay.vue:604-605`). Holding the right button on your icon and moving more than 6 px clears any plan and draws the line. Releasing sends a preview for a new destination (on Windows the context menu then opens on top of it). The map's existing rule is that only the left button acts.
   - Fix: add the same guard in `pressIcon`, for example `if (event.pointerType === 'mouse' && event.button !== 0) return`.

## Checked

- `mvn -o -q test` passed (exit 0). `vite build` passed (output sent to a scratch folder). Nothing under `backend/` changed.
- AC1-AC9 read against the code in both game views, with no other blocking problem. I did not run the gesture in a browser.

## Not blocking

- `routeDrag.js:80` (`onDown`): if a touch drag ever loses its `pointerup`/`pointercancel`, `press` is never released, because a later touch has a new `pointerId`. Dragging then stays off until the view is remounted. Calling `release()` when a new primary pointer of the same type goes down would cover it.
- `routeDrag.js:57` (`draw`): `line.value` gets a new object every frame, so the whole game view re-renders at frame rate for as long as the drag is held, even with the pointer still. Assign it only when a coordinate changes.
- Releasing outside the map stage (side panel, action dock) still plans a march to the point beneath, which may be off screen. This matches the spec's wording and nothing moves without Confirm, but treating it as calling the drag off may feel better.
