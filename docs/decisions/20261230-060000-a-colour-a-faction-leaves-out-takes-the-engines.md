# Scope decisions — a colour a faction leaves out takes the engine's start value

_Recorded 2026-12-30._

- **What the client does.** `EveSOFDataFactionColorSet` starts every colour at black, except five that its constructor sets:
  `PrimaryBillboard` 2.5 white, `PrimaryWarpFx` `#FF6333`, `PrimaryAttackFx` `#FF180B`, `PrimarySiegeFx` `#FF5E2D` and
  `PrimaryDockedFx` `#4C82E2` (carbonengine/trinity; the same vectors are in the client's `trinity.dll`). A faction file only
  overwrites the ones it names. Of 87 ship factions 80 name no warp colour, 86 no docked one and none an attack or siege one.
- **What black then does.** `Tr2LightManager::AddLight` returns on a brightness of 0, and additive flares, sprites, haze and
  planes add nothing, so nothing is drawn and the build log says nothing. A layer that blends by alpha still covers what is
  behind it, and a mixer mixes with black.
- **`factionColorSet` fills the set once, where the faction file is read.** The files spell the four `Fx` names with `FX`;
  the effect bindings use `Fx`, so they are renamed there. Before, a binding to a missing colour kept the colour stored in the
  effect file, which is a stand-in the client always overwrites.
- **A black flare is not written,** so it takes none of a hull's vertex allowance.
