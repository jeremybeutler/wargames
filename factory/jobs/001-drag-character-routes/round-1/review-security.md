VERDICT: PASS

No blocking points. The change is frontend and docs only, and only changes how a destination is picked.

Checked by reading:

- **Seat checks.** No new endpoint or request. A drop reuses the existing `movement-preview` call, and moving
  still needs Confirm. In both controllers, `movement-preview` and `move` still identify the seat with
  `authenticate` (War of the Ring: `GameSessionController.java:317-361`; Iron Throne:
  `ThronesGameController.java:222-280`, where `move` goes through `act`).
- **Rules on the server.** The browser's `canMove` check and 0-100 clamp are conveniences. Turn, already-moved
  and movement cost checks are untouched on the server.
- **Hidden information.** Drop targets are looked up in the marker lists the map already draws, built from the
  player's own game view. Parties without a position have no marker, so a drag cannot find or snap to one.
  `data-marker` holds only the ids of icons already on screen.
- **Request volume.** One preview per release, none while dragging.
- **Injection, secrets, dependencies.** No `v-html`, no secrets, no new packages. The marker key is compared as
  a string, not used to build a selector.

Not blocking: none.
