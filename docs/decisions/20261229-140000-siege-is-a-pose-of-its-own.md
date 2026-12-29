# Scope decisions — Siege is a pose of its own

_Recorded 2026-12-29._

- **A hull's siege pose is a file under `siege/`, named by the `siege` key of `skins.json`.** `moves` and `warps`
  are not changed for it, so a released viewer draws the build as before.
- **Released part numbers are kept, and a part that siege splits gets a new one after them.** Planes, effects,
  lamps and turret mounts name parts by number.
- **Cones and engines ride their parts in siege,** as they do with tactical modes. The warp pose still holds them.
- **A hull with no `NormalLoop` (Phoenix, Minokawa, Ninazu) is posed from how it is bound.** Its warp pose is
  left as released.
- **A vertex that two bones share takes the first, in the siege fit only** (Babaroga has three).

## Left out

- **Planes, effects, lamps and decals keep their released part numbers in siege.** Those on a part only siege moves
  stay where they were, and those on a part siege splits follow the share of it that keeps its number, which may
  not be theirs. It shows on the Rorqual, whose whole hull tilts. Carrying them needs their part numbers built for
  siege too.
- **Effect curve sets are not played in siege.** Marauders, dreadnoughts and the Rorqual carry them. The Orca has
  none, and the Porpoise names only a colour.
- **The Aeon's siege clips move it too little to show.**
