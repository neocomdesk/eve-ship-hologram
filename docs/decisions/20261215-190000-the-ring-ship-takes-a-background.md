# Scope decisions — The ring ship takes a background: its default nebula, transparent, or a race's sky

_Recorded 2026-12-15._

- **`ShipView.setBackground(name)` takes `'default'`, `'transparent'` or a sky name.** A sky is six faces,
  `sky-<name>-0..5.webp`, beside `nebula-0..5.webp` in the backdrop folder; the page fetches them when the
  name is first asked for, so a page that never picks one downloads nothing more. A sky that cannot be fetched
  leaves the background as it was.
- **A sky replaces what is drawn behind the ship, not the light on it.** The hull is still lit and reflects
  the fitting scene's own cube, so a ship looks the same on every background and only the backdrop changes.
- **Transparent draws neither the nebula nor the grid, and the canvas keeps an alpha channel.** The context
  is always created with alpha, since a page can switch to transparent after it starts. The finish pass writes
  the hull's coverage as alpha (premultiplied) instead of 1.
- **`ShipView.capture()` draws one frame and calls `toBlob` in the same task,** so it needs no
  `preserveDrawingBuffer`. It returns the canvas as it is, at its current size, with the alpha of the chosen
  background.
- **`ShipView.setSkin` returns a Promise that resolves when the SKIN is on the ship, or when it was
  replaced by a later call or failed to load,** so a page can disable its list while one loads.
- **The skies are CCP's universe skies, one per race:** Amarr `a03`, Caldari `c03`, Gallente `g04`, Minmatar
  `m01` and Jove `j01`, chosen by eye from `res:/dx9/scene/universe/`. They are 2048 pixels a face in the client
  and published at 384 like the nebula. `SKIES` in `pipeline/vendor/backdrop.mjs` is the one list.
- **A background change is a third-of-a-second cross-fade, not the ship's dissolve.** The old and new backdrops
  are drawn together, each weighted by the fade (the nebula and grid shaders take a `weight`), and the finish
  pass's `clear` is a 0..1 mix, so a fade to or from transparent is smooth too. The view's first background
  is set before `show` resolves and never fades; a page that turned animation off switches at once.
