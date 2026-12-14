# Scope decisions — Fog and flames without a warp set fade out in warp

_Recorded 2026-12-15. Follows `20261214-170000-fog-follows-warp.md`. Owner report: the Mackinaw's steam over the mining bay stays in warp._

- **Cause.** `fogInWarp` / `flamesInWarp` are written only where the warp set differs from the rest set. The Mackinaw (`oreba2_t2`, `prospecting`) has no `fog` and one steady flame system (`Center_FX/CenterParticles_01`, `2layerdynmaskv2.fx`, rate 3 at rest and 3 in warp, no warp-keyed curve, not hidden in warp), so the build wrote no `flamesInWarp` for it and the viewer kept drawing the rest flame through the warp.
- **The viewer fades the rest set out by the warp amount when the hull has no warp set**, and back in when warp ends (the same `setWarp` ramp as the engines; instant when not animated). A hull with a `fogInWarp` / `flamesInWarp` entry crossfades to it as before. Fog and flames are decided separately (`warpMix`, `src/warpMix.ts`).
- **Owner call.** CCP's data keeps the Mackinaw's centre fire emitting in warp (CEJS has no warp handling for particles; the `warping` set-values aim at curves the set lacks, see `20261213-213908`). The fade is a viewer choice, not read from data.
- **No new data.** No pipeline change, no rebuild or upload needed; an older client keeps the old behaviour.
- **Checked:** `oreba2_t2` (type 22548) at rest and in warp; `gc1_t1` (type 633, has `fogInWarp`) unchanged: its smoke stays in warp.
- **Left out:** hulls whose constant warp steam is present at rest as well now also fade it in warp (no way to tell it from rest fog in the data).
