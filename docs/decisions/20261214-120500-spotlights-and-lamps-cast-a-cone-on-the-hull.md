# Scope decisions — Spotlight items and smart light lamps cast a cone on the hull

_Recorded 2026-12-14. Closes the spotlight and lamp gaps of the 2026-12-14 lit-sprite and lamp records._

- **A spotlight item's `light` (`EveSOFDataSpotLightAttachment`) is a spot light**, as CCP builds an
  `EveSpotlightLight` for it in `EveSOF.SetupSpotlightSets` (CarbonEngineJS `EveSOF.js`), on a SOF6 hull only. From
  the item's transform: the light sits at its position plus `light.translation` turned by its rotation; it shines
  along the transform's +Z; its half angle is `atan(max(sx, sy) / (2 sz))`, times `outerAngleMultiplier`
  (default 1) for the edge and `innerAngleMultiplier` (0.5) for the full core; its reach is
  `outerScaleMultiplier` (1) times `sz`; its brightness is `light.intensity` times the item's `coneIntensity`;
  its colour is the faction colour of the item's colour type, thinned by the item's saturation times the
  light's. The reader now gives the attachment its own members; all 693 shown on 83 SOF6 hulls read whole.
- **A smart light set's lamps cast too** (`EveSmartLightSpotLight`, `EveSmartLightPointLight`, CarbonEngineJS
  `EveSmartLightPointLight.js`): at the locator plus `staticOffsetTranslation` turned by the locator; shining
  along +Y turned by the locator's rotation first and then by `staticOffsetRotation`; reach `radius` times the
  locator's largest scale; colour the group's, as its flares take it, times `brightness`; a spot lamp's cone is
  its own `outerAngle` and `innerAngle`. A lamp the view fades is left out with a build line, as is a lamp's
  light profile (the lamp is cast without it).
- **The cone is CCP's.** The game's lit-hull shader (`quadv5`, translated in the CarbonEngineJS spike) scales a
  spot light by `clamp((cos θ − cos outer) / (cos inner − cos outer), 0, 1)²`, θ measured from the axis, and only
  when `cos outer` is above 0, so a cone of 90° or more lights all round. The ring does the same, on top of its
  own point light falloff, gain and ceiling, which are unchanged.
- **The axis is checked against CCP's shader**: `LightData.AsPerPointLightData` stores −(rotation × +Z) and the
  shader compares it with the direction to the light, so a spot shines along +Z. The same holds for the
  2026-12-14 lamp record's guess.
- **The budget is shared.** The build writes up to 32 spot lights a hull and faction, the brightest first; the
  viewer takes the brightest 32 of those and the point lights together. On the Rifter its ten bright smart
  spot lamps push about nine fainter point lights out; on the sample built the picture barely moved.
- **New key, `spotLights`,** per hull and faction: 12 numbers a light (place and reach in hull units, light,
  axis, then the cosines of the outer and inner half angles; 0 and 0 for a lamp that lights all round).
  `pointLights` and `pointCones` are byte for byte as before. A client from before ignores the key and casts
  none of these lights. The shader's light block grows by one vector a light (the cone).
- **Checked on** the Orca (hangar glow under the hull, intensity 15), Megathron, Typhoon, Raven, Rifter and
  Perseverance, before and after; only `spotLights` differs in the build.
- **Not done.** Banner lights and effect spot lights (`Tr2SpotLight` in child effects) are still not cast. The
  blink and noise of a light are held at their mean.
