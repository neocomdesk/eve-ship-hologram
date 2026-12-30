# Scope decisions — Spotlights draw CCP's cone, flare and sprite

_Recorded 2026-12-14._

- **Every spotlight of a drawn set is drawn, up to 512 a hull (`MAX_SPOTLIGHTS`, the same in the pipeline and the
  viewer).** It was the first 8 cones of the first `primary` set (decision 20261208-192947). 87 hulls had 1,746
  items past that; the largest hull, the Astrahus, has 292. A spotlight costs six instanced quads (four for the
  cone, two for the glow), so the cap bounds a frame at 3,072 quads.
- **The cone is CCP's star of planes** (`spotlightconepool.fx`, read in its CarbonEngineJS WebGL translation): four
  quads through the spotlight's axis, 45° apart, each from local `z = zOffset` to `zOffset + 1` and one unit to each
  side, through the item's whole transform, so a turned spotlight is drawn turned (the old cone assumed +z). It is
  textured with the set's `coneTextureResPath` (u across, v along, 1 at the source) and dimmed by how edge-on the
  plane is, `|dot(to eye, plane normal)|`.
- **Each spotlight has a sprite and a flare at its source** (`spotlightglowpool.fx`, CCP's 2 sprite quads): the sprite
  is `spriteScale.x` square, the flare `spriteScale.y × spriteScale.z`, both shrunk by how far the spotlight faces
  away (`max(0.15, facing)` for the sprite, `facing` for the flare), textured with the set's `glowTextureResPath`.
  Both are laid in the camera's plane at the source's own depth, as the disassembled vertex shader does, so the hull
  hides what lies behind it. They are not pulled toward the eye: that drew each one whole, over the hull it sits on.
  The colour's alpha in the shader is the ship's activation strength (1 at rest), and the other factor is the booster
  gain of items with `boosterGainInfluence`; neither dims a resting lamp.
- **Colours are CCP's** (`EveSOF.SetupSpotlightSets`). On a SOF6 hull: the faction colour of the item's colour type
  (the hull colour when it names none), as `modifyColor(colour, saturation × 0.75, 0.5) × coneIntensity` for the
  cone, `(saturation, 1) × flareIntensity` for the flare and `(saturation × 0.9, 0.75) × spriteIntensity` for the
  sprite. On another hull (20, all structures and deployables): the faction's `spotlightSets` colours of the item's
  `groupIndex`, an item of a group the faction lacks left out, and every set drawn whatever its visibility group,
  as CCP does there. The old cones' colours and 0.2 default intensity were a guess; real intensities are low
  (0.15 is common), so cones are now faint, as in the CarbonEngineJS renders.
- **The data is new and per faction.** `spotlights.<hull>__<faction>` names `effects/spotlights-<hull>.<hash>.json`
  (factions that colour alike share a file); each set gives its two textures (in `effects/`), `zOffset`, and 25
  numbers an item: the three axes and the place in the ring frame, the sprite scale, the cone, flare and sprite
  colours, and its index among the old `cones` (or −1). `cones` is unchanged, so a client from before draws what it
  drew; this viewer draws `spotlights` instead when the hull has them. The hull reader now reads
  `boosterGainInfluence` and `light`, which cut short any spotlight item that had them.
- **A spotlight follows a bone only where it is one of the old cones** (the first 8 of the first `primary` set), by
  that cone's rider slot, which only the T3 destroyers' stances fill. The rest are drawn where the hull is bound.
  Giving them their own riders would change what `moves` holds for a client from before.
- **Not done.** Booster gain (`boosterGainInfluence`) and the
  scene fog are ignored. The light each spotlight casts on the hull (`EveSpotlightSet` `lightData`) is not cast.
