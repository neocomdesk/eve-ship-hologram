# Scope decisions — Each hull's effects are a file of their own

_Recorded 2026-12-13._

- **`effectSets.<hull>__<faction>` names `effects/<hull>.<hash>.json`, and the client fetches it when the hull is shown.** It is by faction because a set may take the faction's colours; factions that draw alike share a file. Reading child files part by part took effects from 4 hulls to 126, which would have doubled `skins.json` for every visitor. The key is new, so a client from before them draws no effects and does not break.
- **A part that is not read is left out; a driver that is not read refuses the file.** A node the reader does not know is skipped and named. An unread curve set, curve, binding or controller could be what holds a part off, so nothing in that file is drawn. A binding that puts a vector in a number is refused too.
- **What the reader makes up, because the game's formula is not known.** `Tr2CurveColorMixer` is a blend of its two colours, then saturation and brightness. A layer of three textures draws two of them at half strength. A curve that moves at rest is held where it starts.
- **A glow card (`lensflares/flare.fx`) is a flare with a soft falloff.** The point flare's falloff has a saturating core that turned these cards into white balls. Its own gradient texture is not read.
