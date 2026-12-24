VERDICT: CHANGES

Read from code only; nothing was run. Paths are under `frontend/src/`.

## Blocking

1. **On a phone the thing you have to grab is about 20 px wide.** `routeDrag.js:128` starts a drag only if the press lands on the icon itself, and the phone styles make it 20x20 (`Gameplay.vue:3885`, `thrones/ThronesGameplay.vue:1833`).
   - What goes wrong: a thumb that lands a few pixels off pans the map instead. The hint says "Drag your icon", the map slides, and a new player cannot tell why. The browser script used computed coordinates, so it would not have caught this. How often it happens needs a real phone.
   - Fix: for touch, give your own icon a grab area of about 44 px while `canMove` is true, without making the icon look bigger. Both icons have `overflow: hidden`, so a pseudo-element on the button would be clipped. One way is to have `pressIcon` also accept a touch press within about 22 px of the own icon's centre (unless it lands on another marker's button), and have the map handler then skip starting a pan. A tap there should still behave as it does now. Apply to both games.

2. **Letting go off the map still plans a march, to a spot you cannot see.** `routeDrag.js:105-117` (`drop`) does not check that the release is over the visible map.
   - What goes wrong: dragging away into the action dock, turn card or header is the natural way to say "never mind", especially on a phone. Instead the position is turned into map coordinates and clamped, and a preview is requested. When zoomed in, that point is hidden behind the panel or beyond the edge of the view, yet the dock shows "Confirm" for it, and a move cannot be undone. Releasing over the zoom or Follow buttons likewise plans a march to the spot underneath them.
   - Fix: cancel the drag, as for a release on your own icon, when the release point is outside the map stage (`world.parentElement`'s bounds) or over a control on top of it (zoom buttons, away recap, toasts). Keep the current behaviour for the open map, including any empty margin inside the stage.

## Not blocking

- `routeDrag.js:86`: a wobbly tap (more than 6 px, released on your own icon) clears an existing plan and swallows the click, so no card opens. A threshold of about 10 px for touch would make this rarer.
- `Gameplay.vue:2675`: in War of the Ring on a phone, nothing on the turn screen mentions dragging until Move has been pressed (the map hint only shows in move mode). Someone who skips the tutorial will not discover it. The Iron Throne turn hint does this well.
- `routeDrag.js:110`: releasing on your own icon removes the line silently. That is probably fine; on a real phone, check that the finger does not hide the line end so much that people cannot aim at small castles.
- Keyboard and screen reader use is unchanged: the line is `aria-hidden` and the Move button and marker buttons work as before.
