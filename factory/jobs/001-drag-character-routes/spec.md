# Spec: drag a character to plan a march

**Goal.** On your turn, press your own character on the map, drag to where you want to go and let go.
A line follows the pointer, then the usual route, cost and Confirm button appear. This works with mouse
and touch in both games (War of the Ring and the Iron Throne).

**Acceptance criteria** (all "read" checks cover both game views)

1. **AC1** (read) When `canMove` is true, moving more than 6 px after pressing your own party's icon starts
   a route drag. The map does not pan. In War of the Ring this needs no **Move** press: the drag turns on
   `movementMode`.
2. **AC2** (read) During the drag, a line runs from the party's real map position (`x`, `y`) to the pointer.
   It stays correct at any zoom or pan. No preview request is sent until release.
3. **AC3** (read) Release calls the existing preview function once (`updateMovementPreview` /
   `chooseDestination`), so the way picker, cost, "too far" message and Confirm/Cancel work as they do for
   a tap. Nothing moves until the player confirms.
4. **AC4** (read) Releasing on another party, stronghold, castle or Mount Doom icon targets that marker's
   exact `x`, `y`, as tapping it does. Elsewhere the target is the pointer's position, clamped to 0-100.
5. **AC5** (read) Releasing on your own icon, `pointercancel`, a second finger, or `canMove` turning false
   drops the drag: the line goes and no request is sent. A plan made before the drag is either kept whole
   or fully cleared.
6. **AC6** (read) The click a browser may fire after a drag neither opens a marker card nor picks a second
   destination. If no click fires, the player's next tap still works.
7. **AC7** (read) Unchanged: tapping your icon shows its card, tapping the map or a marker plans a move,
   dragging elsewhere pans, and pinch and wheel zoom work. Other icons, and your own when `canMove` is
   false, cannot be dragged. The Follow camera stays still during a drag.
8. **AC8** (read) The War of the Ring map hint, move notice and tutorial page, the Iron Throne turn hint, and
   `docs/GUIDE.md` (Play a campaign, Iron Throne movement) mention dragging as well as tapping.
9. **AC9** (build) `npm run build` in `frontend/` passes.
10. **AC10** (JUnit) The existing backend tests pass, with no changes under `backend/`.

**Out of scope**
- Marching along a freehand line or through waypoints; any change to rules, costs or the API.
- Live cost during the drag, panning at the screen edge, moving without Confirm, keyboard controls.
- The map editor (`App.vue`), bots, and the march animation.

**Where**
- `frontend/src/Gameplay.vue`: pointer handlers, `toggleMapMarker`, `selectDestination`, map template, hints.
- `frontend/src/thrones/ThronesGameplay.vue`: pointer handlers, `onMarkerClick`, `onMapClick`, template, hints.
- `frontend/src/WotrTutorial.vue`, `docs/GUIDE.md`: wording only.
- Optional: one small shared helper in `frontend/src/`, if it avoids writing the drag logic twice.

**Assumptions**
- "Drag or draw" is met by dragging to a destination. The server prices a straight wilds line or a known
  road or river, so following a drawn curve would need new rules in both games. The drag line is therefore
  straight, so it does not promise a path the party won't take.
- "Rather than clicking" means planning no longer needs clicks. Tapping stays as a fallback, and Confirm
  stays because a move can't be undone and may offer a road or river.
- Both games get it, since they share the same way of marching.
- The frontend has no test runner, and this job doesn't add one. The gesture criteria are checked by reading;
  a quick try with a mouse and a phone is advised before merging.
