# Scope decisions — Planes blink, and planes on a still bone are drawn

_Recorded 2026-12-14. Closes two gaps of the 2026-12-10 plane set record._

- **A plane blinks as the game's own shader blinks it.** The blink is ported from the vertex stage of CCP's
  `planeglow` effect as the client ships it today (`graphics/effect/managed/space/spaceobject/fx/planeglow`,
  translated by CarbonEngineJS's shader converter in the spike). `EveSOF.SetupPlaneSets` packs
  `blinkData` as `rate` (default 1), `phase` (0), `dutyCycle` (1) and `blinkMode` (0) (CarbonEngineJS
  `EveSOF.js`); the shader multiplies the plane's colour by a fade picked by the mode: 1 a flash that rises over
  `rate × 0.05` of the period and falls by `rate × 0.2` (up 1 when `rate` is below 0.002), then dark; 2
  `fract((phase + t) × rate)`; 3 one minus that; 4 `(sin 2π(rate × t + phase) + 1) / 2`; any other mode steady.
  `dutyCycle` is packed but the shader does not read it, so neither does this.
- **The fade is worked out on the CPU each frame**, in double precision, like the scroll, so it stays exact after
  hours, and handed to the shader as one float a plane. Only a hull with a blinking plane uploads it.
- **Reduced motion holds a blinking plane at full**, as `animate: false` holds the scroll.
- **What blinks:** 54 drawn planes on 3 hulls: the Azariel (`angt1_t1`, 12, mode 4) and the two Mercenary Dens
  (`deamd01a_t1`, `deamd01b_t1`, 21 each, modes 3 and 4). The 2026-12-10 record counted 12 on one hull; it
  left out the deployables. Every other blinking plane is in a `blackfriday_2021` set, which is not drawn.
- **A `skinned` plane set is drawn when its planes hang on still bones**, by the rule of the 2026-12-14 still
  bone record (`rides` in `hologramPointLights.mjs`): a plane whose bone moves in the idle loops or any stance is
  left out, as is the whole set on a hull whose bone states are not known. A plane on a still bone is in the
  ship's space, so it is drawn where the file puts it. The plane sets are now picked after the hull's bones are
  read. 37 hulls have plain skinned sets (50 sets, 688 planes). Of the sample built (Bantam, Rorqual, Azariel,
  Mercenary Den, Dominix, Rifter), the Bantam gains a set of 24 planes and the Rorqual three sets (38 planes);
  the Dominix gains none, since its named loop is not in its file and its bone states are unknown.
- **The data is additive.** A blinking plane carries four more numbers after its tint slot (31, not 27); every
  other plane is as before, byte for byte. A client from before reads the first 27 and draws the plane steady,
  and draws a skinned set's planes as it draws any other.
- **Not done.** A plane on a moving bone (it would need a bone per plane in the plane shader), and the point
  lights a plane carries.
