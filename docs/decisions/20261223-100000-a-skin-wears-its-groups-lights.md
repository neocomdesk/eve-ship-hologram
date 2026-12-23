# Scope decisions — A SKIN wears the lights of its groups

_Recorded 2026-12-23. Part of neocom-desk #7802._

A hull file sorts its lamps, spotlights, light planes and decals into visibility groups, and a faction file names
the groups it wears. Until now only the unnamed group (`primary`) was built, so a SKIN such as Refined Resourcer
showed the plain hull's lights.

- **The rule is the engine's** (Carbon `EveSOF.cpp`): a set shows when the faction wears its group, and a set that
  names none is in `primary`. For light planes and spotlights this holds on SOF6 hulls only; the others show every set.
- **A faction that does not wear `primary` loses the plain hull's sets.** 17 factions do not, so some looks have fewer
  lamps than the ship's own paint.
- **What a look changes goes in a file of its own,** `effects/look-<hull>.<hash>.json`, named by `lookLights`. Only the
  kinds that differ from the hull's are in it. Files already published stay valid, and a client from before the key
  ignores it.
- **The lamps of the other groups ride moving parts like the hull's own.** Their runs are kept in the look file, so the
  counts in `moves` and `spins` still match the hull's `lights`.

## Left out

- The searchlight pod under a Refined Resourcer Noctis is a soft ball. Its glare in the game is bloom, which
  `20261214-210000` rules out.
- A spotlight of another group stays where it is bound; only the hull's own spotlights ride a moving part.
- `flarequadsoft.fx`, the pod's particle system and its halo modifier are not read.
