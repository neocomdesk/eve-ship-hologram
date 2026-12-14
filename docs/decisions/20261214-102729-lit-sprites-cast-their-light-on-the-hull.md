# Scope decisions — Lit sprites cast their light on the hull

_Recorded 2026-12-14._

- **A sprite set item's light (`item.light`, `EveSOFDataPointLightAttachment`) is a point light**, ranked with the
  hull's other point lights, as CCP builds an `EveSpriteLight` for it (CarbonEngineJS `EveSOF.SetupSpriteSets`,
  `EveSpriteSet.GetLights`). CCP does so only on a SOF6 hull, and so does this.
- **How it is lit, from CCP:** it sits at the item's position plus the light's `translation` (not turned); its
  radius is `outerScaleMultiplier` (default 2) times the item's `minScale` (default 1), the size CCP's `blink`
  gives between flashes (`EveSpaceObjectAttachmentUtils.blink`); its brightness is the light's `intensity`; its
  colour is the faction colour of the item's colour type times the item's `intensity`, thinned by the item's
  `saturation`, then by the light's. It is then lit through the same `shining` as a haze light, and skipped when
  it rides a moving bone of a skinned set or the faction lacks its colour (each noted in the build log).
- **Shown groups only.** A lit sprite counts when its set's visibility group is one the faction shows, as for haze
  lights. Of 8,663 lit sprite items on 115 SOF6 hulls, most are in `police` or `empire` sets; 6,876 on 21 hulls are
  `primary` (the Archon 1,661, the Abaddon 6; the Megathron's and Celestis's are all police).
- **The budget is unchanged**: 32 point lights a hull, the brightest first, as before. The Archon now carries 31
  (5 before). A client from before reads the same `pointLights` entries, first 32, and draws them.
- **The reader** gives `EveSOFDataPointLightAttachment` its own members, so a sprite item's light decodes; all 8,663
  read whole.
- **Not done.** Sprite line items carry no light in any hull (0 of 16), so none is cast. Spotlight items cast no
  light: CCP's are spot lights, which the point-light path does not draw. A smart light's lamp is still not cast
  (as before). The flash of a blinking sprite does not swell its light.
