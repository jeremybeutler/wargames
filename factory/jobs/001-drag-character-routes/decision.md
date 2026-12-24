ESCALATE

Nothing is broken. All four round 2 reviews pass, and I re-ran the checks: 142 backend tests and the frontend
build pass, and everything is committed. The change is easy to undo: frontend and guide wording only, with no
backend, saved-game, dependency or deployment changes. A person should settle two points before it is merged:

1. **Is dragging to a destination what was wanted?** The request was to "drag or draw character routes". This
   job draws a straight line from the character to the release point, then offers the usual wilds, road or
   river choice. A player can't draw a curved route for the party to follow. The spec assumed that was
   acceptable because following a drawn path needs new movement rules in both games. That could easily be wrong.
2. **Is the change to AC4 acceptable?** The spec says letting go anywhere other than on an icon plans a march
   to that point. After a UX review, the build instead calls the drag off when it ends outside the map or on a
   control. In the Iron Throne, letting go on a castle or army where you already stand also plans nothing.
   Both seem sensible, but they differ from the spec.

If both are fine, I see no other reason to hold the merge. Try it on a real phone first, as the spec advises.

**Criteria not fully proven**

- **AC4:** not met as written (point 2). Other parties, Mount Doom and clamping were checked by reading only.
- **AC5, `canMove` turning false mid-drag, and AC7, Follow camera staying still:** checked by reading only,
  which is all the spec asks for.
- **Touch:** the builder tested the gesture with emulated touch in headless Chrome, and I did not repeat that.
  No real phone, Safari or Firefox was tried. One desktop-size pinch check still fails in both games; the
  builder puts this down to touch emulation. One Iron Throne run also hit an unexplained script error at page
  load, which two reruns did not repeat.

**Minor, not blocking:** in War of the Ring, letting go on the "Drag your icon or tap the map" hint plans a
march to the point beneath it, while other controls on the map call the drag off.
