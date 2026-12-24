VERDICT: PASS

No blocking points. Both round-1 points are handled.

- Portrait image drag (round-1 point 1): my point was wrong. `.play-map-world img { pointer-events: none; }` (`frontend/src/Gameplay.vue:3089`) already covers the party portraits, so no change was needed. The Iron Throne rule that was added (`frontend/src/thrones/ThronesGameplay.vue`, `.army-token img`) is correct.
- 20px grab area (round-1 point 2): handled in `frontend/src/routeDrag.js` with a 22px touch radius around your own icon, excluding other markers, cards and controls. Visible size is unchanged and the map pan is held off for that finger. This is as good as the CSS hit area I suggested. The feel needs a real phone.

The new line uses `--cine-void` / `--cine-gold-hi`, sits under the markers, and adds no motion. The new hint strings are short enough that I expect no layout problem at 375px.

## Not blocking

- Your own icon still shows `cursor: pointer`. `cursor: grab` while `canMove`, and `grabbing` during the drag, would tell mouse users it can be dragged.
- On touch the finger hides the end of the line. A ring at that end, like `.destination-marker` / `.destination`, would help.
- War of the Ring on a phone: starting a drag turns on `movementMode`, which swaps the dock buttons (`Gameplay.vue`, `.dock-actions`). If the old set wrapped to two rows, the map resizes under the finger. The line still follows the pointer, but check on a real phone that the shift is not noticeable.
- The `.route-drag*` rules are duplicated in both views and could live in `theme.css`.
