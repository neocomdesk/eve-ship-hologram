# Scope decisions — Hull lights shine on the material's own gloss

_Recorded 2026-12-30. Closes "Not explained" in `20261230-010000-lights-dim-around-their-glowing-core.md`._

- **The Nidhoggur's deck pools were too dim because the viewer roughened the plating.** It added 0.06 to the roughness
  for each mip level the normal map was shrunk. The client's roughness is `1 − gloss` and nothing else (`quadv5` and
  `skinned_quadv5`, `sm_depth`, build 3857798). The term was the viewer's own from before the game's shaders were
  read.
- **Why it showed there.** With the lamps' diffuse part alone the pool vanishes: it is all highlight, thrown at the
  camera at a grazing angle. The plate's roughness is 0.67, and the extra term flattened the highlight threefold.
- **Measured**, tone curve undone, the brightest point of the left pool, red / green / blue. Footage 0.56 / 0.27 / 0.13,
  before 0.16 / 0.08 / 0.03, now 0.50 / 0.23 / 0.10. On the other four hulls compared (Archon, Thanatos, Chimera, Aeon)
  0.05% to 0.8% of the pixels move by more than 8 of 255.
- **The lamps were right.** Their two spotlights a side, colour, reach, cone and glowing core match their file and the
  engine. The dirt level matters little: at Show Info's -1.5 the pool gains 10%.
- **The sun and the sky keep the term.** They were fitted with it in (`20261230-020000`), and taking it out turns panel
  edges blue. It is a known departure from the game.
