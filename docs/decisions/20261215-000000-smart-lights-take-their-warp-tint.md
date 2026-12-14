# Scope decisions — Smart lights take their warp tint

_Recorded 2026-12-15. Part of neocom-desk #7482, item 3. Follows `20261211-205921-the-ring-ship-draws-the-hulls-smart-light.md`._

- **The build reads each hull's smart light sets a second time with `IsWarping` 1** and writes the flares and
  beams of the ship in warp where they differ from the ship at rest. The 48 listeners are in the seven race
  `res:/dx9/model/shared/fx/smartlightsets/*_primaryspotlight_01a.black` files: an `IsWarping` listener tints a
  light group toward a faction colour, an inverted one (`IsNotWarping`) holds the speed tint.
- **A listener that switches turns its children on or off.** The warp tint's colour modifier is stored with
  `active: false`; in CEJS `EveSmartLightAttributeModifierControllerVariableListener.SetControllerVariable` →
  `EveSmartLightAttributeModifierBucket.SetActive` → `ResetChildren(parentActive && this.active)` →
  `EveSmartLightBaseAttributeModifier.ResetPlayTime`, the child's `active` follows the listener when the
  listener's state changes. The build applies this only to the ship in warp (from its state at rest), to colour
  and noise modifiers under the listener, and through nested buckets. At rest nothing switches, so `smartLights`
  is byte for byte what it was.
- **New key `smartLightsInWarp`** (`"<hull>__<faction>"` → file), files `effects/warp-<hull>.<hash>.json`, a list
  of effect sets shaped like `effectSets` (`group: "smart"`): the capped set and, past the caps, the more set of
  `20261214-235500`. An empty list means warp puts every smart light out. It rides in a SKIN's look like
  `effectSets`. An older client never reads it and draws the rest lights in warp, as before.
- **The viewer crossfades by `warpAt`**, the warp amount the engines, fog and flames use: where a hull has the key,
  its rest smart lights (and the `smart` more set) draw at `1 - warp` and the warp sets at `warp`; every other
  effect set draws as before. A set at zero weight is not drawn, so a ship at rest or held in warp draws one set.
  Instant when not animated.
- **Checked** on the Rifter (`mf4_t1`): its warp beams turn from (0.91, 0.42, 0.18) to (0.64, 0.20, 0.03), as in
  the CEJS warp render (`engines-shots/cejs/rifter-forced-warp.png`); the Archon (`aca2_t1`) has a warp set too.
- **Left out:** the lamps' warp tint (the same listeners tint the spot lamps that light the hull, written to
  `spotLights`, which has no warp key), the 2.5 s cross-fade of the game (the ring uses the warp clip's length),
  and any other modifier class a listener switches.
