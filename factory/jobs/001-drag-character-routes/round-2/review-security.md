VERDICT: PASS

No blocking points. Round 1 had none to follow up, and the round 2 changes add none. Checked by reading the
full diff; nothing was run.

- **Server.** Nothing under `backend/` changed and there is no new endpoint or request, so the seat checks and
  movement rules on the server are as before. The browser's `canMove` check and 0-100 clamp are conveniences.
- **Hidden information.** The new 22 px touch area only looks for the player's own icon (`routeDrag.js:107-114`).
  A drop only snaps to icons already drawn on the player's map (`routeDrag.js:116-128`), so it can't reveal a
  hidden party.
- **Request volume.** At most one preview per release, none while dragging.
- **Injection, secrets, dependencies.** No `v-html`, no secrets, no new packages. The selectors are fixed strings,
  and `data-marker` is only compared as a string.

Not blocking: none.
