# Scope decisions — The small view animates, at lower cost

_Recorded 2026-12-15. Owner report: on a phone the small Fitting Ring's flames were frozen; the expanded view moved. `compact` held the clock at 0. Owner chose to animate the small view and cut its cost._

- **`compact` no longer stops animation.** It marks a small view. The ship animates in it as in the expanded view.
- **A small view (`compact` and not expanded) draws at 1.5x not 2x** (`LITE_SUPERSAMPLE`), and at 30 frames a second (`LITE_FRAME_MS`, `skipsFrame`). It draws every frame while the camera moves or a skin switch fills, so a drag stays smooth.
- **`setExpanded` resizes the canvas**, so the expanded view returns to 2x.
- **The slow-frame fog drop** uses a looser limit in the small view (`LITE_SLOW_MS`), since 30 frames a second would otherwise read as slow.
- **Hidden tabs:** nothing added. The browser stops `requestAnimationFrame` in a hidden tab, and the viewer already stops drawing a canvas that is off screen.
- **Left out:** a freeze after a period with no touch.
