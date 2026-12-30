# Scope decisions — Lights dim around their glowing core

_Recorded 2026-12-30. Replaces the inner radius exclusion of `20261229-220000` and the haze-only share of
`20261229-290000`._

- **What the game does.** With `glow = clamp(inner radius / d, 0, 0.8)`, the hull shader multiplies a light by
  `1 − glow` and adds `glow⁴` to the squared roughness of its highlight. Point and spot lights go through the same
  lines. In the `sm_depth` files of build 3857798 (`quadv5`, `skinned_quadv5`, the turrets' `quadv5`) all 100 dx11
  and all 196 dx12 pixel shaders with a light loop hold it, and none is without. The DXIL blobs in the dx12 files
  were not searched for the loop.
- **CCP's published source is ahead of the client.** `DynamicLighting.fxh` in github.com/carbonengine/trinity
  (19 December 2026) drops the `1 − glow` factor for a softened core in a function it does not include. The
  Windows client installed where the footage was filmed is that same build and lists these same files. Disassemble again when CCP changes `quadv5`.
- **Where the inner radius comes from** (`EveSOFDataMgr`, `Tr2Light`, `EveSmartLightPointLight`):
  - haze, plane, sprite and banner lights: `innerScaleMultiplier` (1) times the scale that `outerScaleMultiplier`
    (2) is multiplied by, so half the reach by default;
  - spotlight lights: the same, but `outerScaleMultiplier` is 1, so the whole reach by default;
  - old banners: `innerRadiusMultiplier` (0.3) of the reach;
  - effect lights and smart light lamps: `innerRadius`, 0 by default, scaled as `radius` is;
  - booster lights: none.
  A blink scales both radii alike, so the share of the reach stays.
- **Most hull lights are at the ceiling.** Of the lights on 391 hulls, the inner radius is at least 0.8 of the
  reach on 1,129 of 1,163 haze lights, 1,182 of 1,452 plane lights and 625 of 834 spotlight lights. Those shine at
  a fifth everywhere, not only close up. Haze already did; planes and spotlights were five times too bright. On
  sprites it is 1,684 of 8,663.
- **Data, new keys only.** `lightInners` and `lightInnersInSiege` (hull, faction, then `points`, `spots` and
  `planes`), `lampInners` in a rider set and `inners` in a banner entry: one share of the reach per light, in the
  order of the light list it belongs to. A list that is missing or of another length means no core, so files built
  before draw as they did. A viewer from before ignores the keys.
- **Ranking.** Where a hull has more lights than fit, they are ranked by brightness times `1 − min(share, 0.8)`.
  The faintness floor still looks at the brightness alone, so the floor drops no light that it kept before. Which lights fit under the cap can change.
- **Measured.** What the hull's own lights add to the picture, as a share of before, where they were visible: Chimera
  from above 0.28, Naglfar from behind 0.34, Moros in siege 0.22, Nidhoggur from the front 0.47, Archon from above
  0.76, Vedmak from behind 0.88, Wolf and Hulk 0.90 to 1.00. The mean of a whole picture moves by 2.5% at most:
  the effect is local.
- **The Navitas' winglets get brighter, and should.** Their direct light is the same fifth as before; the `glow⁴`
  widening spreads the highlight across them. With only the widening off, the patch measures as before (29.1, against 37.0).
- **Not explained: the Nidhoggur's two deck pools.** In the footage they peak at 5 to 6 times the plate around them.
  Ours went from 3 to 6 times down to about 2. The lamps' radii, brightness and cone match their file, and the
  shader matches the client's, so nothing was tuned to close the gap. The Archon's dome wall moved toward the footage.
