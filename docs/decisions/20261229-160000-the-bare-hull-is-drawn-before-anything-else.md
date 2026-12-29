# Scope decisions — The bare hull is drawn before anything else

_Recorded 2026-12-29. A phone showed nothing for seconds while the nebula, the skin list and every shader came
first._

- **The first frame needs four programs, the hull, its normal maps and the grid texture.** `src/ghost.ts` draws it.
  `src/scene.ts` is built after it has been painted.
- **`show` resolves at that frame.** Calls that need the full scene wait for it inside the viewer.
- **The nebula is fetched after those files, and `skins.json` after the frame.** On a slow link they otherwise take
  the hull's bandwidth. A starting sky is not waited for either.
- **Every program is compiled, not only those the hull uses.** After the first frame nobody is waiting to see a ship,
  and compiling in parallel does not block the page.
- **`skins.json` stays one file.** A file per hull was declined.
