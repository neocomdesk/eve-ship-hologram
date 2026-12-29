# Scope decisions — Effect drivers are read as the engine reads them

_Recorded 2026-12-29._

Read from CCP's published engine (`carbonengine/trinity`) and expression parser (`carbonengine/parser`).

- **A vector bound to a number does nothing.** The engine finds no copy function for it, so the number keeps what
  the file holds. A part of a vector (`currentValue.y`) is copied.
- **Of two bindings on one value, the last wins,** as the engine runs them in order each frame.
- **A curve's random number (`randconst`, `randomConstant`, `randhash`) reads as the middle of its range.** The
  engine draws a new one for every ship, so the middle stands for them all, as noise does.
- **The ship's own numbers at rest:** activation strength 1, no kills, no firing turrets. Its other numbers refuse
  the file.
- **`CurveSetTime` reads as 0 in a condition.** It is only compared with the time in a state, which is long past.
- **A controller outside the effect file is read for the curve sets it plays,** whatever else it does.
- **A sound curve is read past.**

## Left out

- **Effect propagators stay undrawn.** A curve sets one off now and then, it places copies of its source on chosen
  locators as a sphere grows, and clears them when the sphere's curve ends. A ship at rest shows a moving burst,
  not a still look. The few that keep their copies (`triggerMethood` 2) still need the instance container drawn.
