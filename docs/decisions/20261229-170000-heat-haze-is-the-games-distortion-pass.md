# Scope decisions — Heat haze is the game's distortion pass

_Recorded 2026-12-29. Read from CCP's compiled `ubershaderdistortion.sm_hi` and `distortion.sm_hi`
(`res:/graphics/effect.dx11/`, client build 3857798), and from `carbonengine/trinity`
(`EveSpaceScene::RenderDistortionBatches`, `ApplyDistortion` in `EveSpaceSceneRenderDriver.cpp`)._

- **Drawn:** a mesh's `distortionAreas` that use `ubershaderdistortion.fx`. Their meshes carry a tangent frame, so
  they are written under `distortion` in an effect set, which a released viewer ignores.
- **The map is the game's.** 8 bits a channel, cleared to (127, 127, 0, 0), depth tested against the hull and not
  written. Each layer is drawn twice, as its two passes do: one adds `(-x, y) / 64`, a count of 1/256 in blue and
  the chromatic factor in alpha, the other takes away `(x, -y) / 64` from red and green. `x, y` is the view space
  normal (normal map over the mesh's tangent frame) by mask, edge factor and amount, over the distance falloff.
- **The distance falloff takes the size of its factor, not its sign.** `DistortionFactors.z` is a length in metres
  times the node's scale, and the shader takes the absolute value of that product. The Odysseus's two inner shells
  carry -11.7. Read as signed they never faded, moved the picture by up to 64 pixels at any distance and showed as
  blue and green speckle in the rear sphere.
- **The warp is the game's.** A pixel moves by `(rg - 0.5) * 128` pixels where both it and where it reads from were
  marked, with red, green and blue read at different lengths of that move by the chromatic factor.
- **A pixel is a CSS pixel of the canvas.** The game's move is in pixels of its render target; the viewer draws at
  up to twice the canvas's size, so it scales the move back. This was chosen, not read from the game.
- **It warps the finished picture,** backdrop and grid included, after the film curve. The game warps the light
  before it, and its backbuffer has no grid.
- **A compact view draws none,** to spare a phone the two extra passes. A hull without distortion costs nothing.
- **The amount fades with the skin.** The game has no such fade.
- **Left out:** distortion areas drawn by `fx3dv5.fx`, `ubershader.fx` and `motionvectorramp.fx` (named in a build
  line), distortion particle systems, and a looped curve's change to a distortion area (it is drawn at rest).

## Checked against the game

- The owner's recordings of the Odysseus (2026-12-29, default and Friendship League) show the rear sphere clear and
  navy, with whole rings inside it. No recording shows heat haze close up.
