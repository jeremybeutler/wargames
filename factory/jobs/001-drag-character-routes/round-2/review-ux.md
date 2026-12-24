VERDICT: PASS

Read from code only; nothing was run. Paths are under `frontend/src/`.

Both round 1 blocking points are handled:
- Phone grab area: a touch within 22 px of your icon's centre now grabs it and does not pan the map (`routeDrag.js:105-111`, `Gameplay.vue:1117,1129`, `thrones/ThronesGameplay.vue:605,612`). Other markers, cards and controls keep their own taps, a tap there still reaches the map, and a second finger can still pinch.
- Letting go off the map or on a control now calls the drag off (`routeDrag.js:115-117`), and the guide says so.

No blocking points.

## Not blocking

- `routeDrag.js:118`: every way of calling a drag off is silent; the line just disappears, and an earlier plan goes with it. The new tutorial page does not mention that letting go off the map cancels, only `docs/GUIDE.md` does. It is safe, since nothing moves.
- `thrones/ThronesGameplay.vue:591` (and the bubble in the template): as the build notes say, a plan's bubble can cover your own icon, so a second drag cannot start until Cancel is pressed. The new turn hint does not say this. It is worth checking on a real phone how often it happens with short marches.
- `routeDrag.js:86`: from round 1, still open. A wobbly tap (over 6 px) on or near your icon clears an existing plan and opens no card. A threshold of about 10 px for touch would help.
- `Gameplay.vue:2669`: from round 1, still open. On a phone, the War of the Ring turn screen says nothing about dragging until Move has been pressed.
- Needs a real phone: the feel of the 44 px grab area (panning that starts right beside your icon now drags the icon), and whether the finger hides the line's end when aiming at a small castle.
