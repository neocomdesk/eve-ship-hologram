# Scope decisions — The hull takes its normal tilt as baked

_Recorded 2026-12-14._

- **Supersedes "a stronger normal tilt" in the 20261207-160001 decision.** The hull shader reads each normal map's tilt as the bake wrote it, with no gain of its own (was 2.2×). The bake's 2× (`BEVEL_GAIN`, 20261208-192947) only restores the peak its blur takes away, so the shader's gain was the one excess. Under CCP's material model (20261210-123812) a dark metal is almost all reflection, and the extra tilt bent the reflected backdrop into wavy, greasy streaks across smooth panels, clearest on the Manticore's lower wing.
- **Compared on the Manticore against the owner's in-game capture:** 2.2× streaks; 1× gives flat satin panels with crisp edges; 0.5× (about the raw texture before the bake's gain) goes dull and loses the facet highlights. The Hawk and the Astero keep their panel lines at 1×.
- **Not changed.** The bake gain, so no data rebuild. The sun, shadow, ambient light and the backdrop's reflection blur: the backdrop is brighter than the game's preview, but that is a separate look.
