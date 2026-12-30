# Scope decisions — Point lights skip the parts that move

_Recorded 2026-12-12._

- **A point light fixed to the hull lights only the still hull, never a vertex on a turning or moving bone.** A light that rides a part does light the parts (`20261229-290000`). Nothing shadows a point light here, so a light reaches through the parts around it. On the Hulk the three trench lights stand about 37 m apart with a 42 m reach: each lit the facing sides of the next dome, and the outer sides of the first and last domes stayed dark. In the game the domes block that light. The hull shader now multiplies the point light term by `lampLit`, 1 on bone 0 and 0 on any other bone, so every dome looks like its own front and back half. The trench still takes its blue.
- **What this costs.** A moving part loses any point light it would get in the game, on every hull with `spins` or `moves`, not only the barges. Real shadows for point lights would keep it, and are not built.
