# Turned flare quads are drawn in the eye's space

2026-12-29

A `flarequad.fx` quad whose own scaling and rotation do not leave it upright was left out. It is drawn from CCP's
vertex shader (`flarequad.sm_hi`, dx11, disassembled with `D3DDisassemble`).

- **The maths.** The centre is the node's place in the world, taken to the eye. The corners are added there:
  the node's local X and Y rows are used as eye-space directions (right, up, towards the eye), times the mean
  length of the parent's rows. So a rotation turns the quad before the camera, not with the ship. Nothing culls it
  (`RM_ALPHA_ADDITIVE` in [carbonengine/trinity](https://github.com/carbonengine/trinity)), so either face shows.
- **Flat ones are plain flares.** The pixel shader's light is round within the quad, so a square turned or mirrored
  in the screen draws the same as an upright one. Those, within 1 in 100, are written in `flares`, which released
  viewers draw.
- **The rest have their own list,** `turned`, which a viewer that does not know it leaves out, as before.
- **A turned quad under a halo is still left out** with its line. The client's files had none.
