VERDICT: CHANGES

## Blocking

1. **War of the Ring: mouse drag on a portrait icon is taken over by the browser's image drag.**
   `frontend/src/Gameplay.vue:2566` (the `<img class="portrait">` in the party icon; style at `:3025`).
   The img has neither `pointer-events: none` nor `draggable="false"`, nothing handles `dragstart`, and
   `pressIcon` / `onMapPointerDown` do not call `preventDefault`. In Chrome or Edge, pressing and moving on the
   picture starts a native image drag (threshold about 4px, under the 6px of `routeDrag.js`), which fires
   `pointercancel`. The user sees a ghost portrait and no route line, so AC1 fails for every leader with a
   portrait. You fixed exactly this for the Iron Throne (`ThronesGameplay.vue:1819-1820`) but not here.
   A headless script with synthetic mouse events would likely not reproduce it, so confirm with a real mouse.
   Fix: add `.campaign-party-icon .portrait { pointer-events: none; }` (the same comment as in Thrones).
   `draggable="false"` on the img as well is harmless.

2. **Phones: the drag handle is only 20px.**
   `frontend/src/Gameplay.vue:3885` (`.campaign-party-icon`) and `frontend/src/thrones/ThronesGameplay.vue:1833`
   (`.army-token`), with the hit test at `frontend/src/routeDrag.js:430`.
   The 20px size is old, but it is now the grab point for the main gesture. A thumb that misses it by a few
   pixels pans the map instead, which reads as "dragging doesn't work". The target should be about 44px.
   Fix: give your own icon, only while `canMove` and under `@media (pointer: coarse)`, an invisible hit area of
   about 44px that belongs to the button (e.g. `::before { content: ''; position: absolute; inset: -12px; }`),
   without changing the visible size. Both buttons have `overflow: hidden`, which would clip it, so set
   `overflow: visible` on that icon and make sure the portrait stays round (`border-radius: 50%` on the Thrones
   img, which does not have it now). The wrapper already counter-scales with `--marker-scale`, so these are
   screen pixels at any zoom. A tap in the ring will then show your own card; that is acceptable.
   Needs a real phone to confirm the feel.

## Not blocking

- Cursor: your own icon still shows `pointer`. `cursor: grab` while `canMove` (and `grabbing` during the drag)
  would tell mouse users it can be dragged.
- On touch the finger hides the end of the line. A ring at the pointer end, styled like `.destination-marker` /
  `.destination`, would help. Check on a real phone.
- `.route-drag*` rules are duplicated in both views; they could live in `theme.css`.
- Colors use `--cine-void` / `--cine-gold-hi`, no new motion is added, and the new hint strings are about the
  same length as the old ones, so no layout problem is expected at 375px.
