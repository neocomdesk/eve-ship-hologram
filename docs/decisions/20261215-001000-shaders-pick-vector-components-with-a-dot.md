# Scope decisions — Shaders pick vector components with a dot

_Recorded 2026-12-15. Fixes the viewer on Windows (Chrome and Firefox on ANGLE's D3D11 back end)._

- **The bug.** On Chrome 158 (ANGLE D3D11, any adapter, WARP included) the hull program failed at its first
  draw: `Error compiling dynamic pixel executable`, then the context was lost. ANGLE turns a vector component
  picked by a variable (`v[i]` on a `vec4`) into a helper function, and this ANGLE wrote the helper
  `dyn_index_vec4_float4_int` twice in the skin fragment shader: once for `pointProfiles[index / 4][index % 4]`
  (a uniform block member) and once for `patternTargets[l][i]` (a plain uniform array). FXC refused it:
  `error X3003: redefinition of 'dyn_index_vec4_float4_int'`.
- **First bad tag v0.1.17**, when pattern slots added the second pick. v0.1.16 had only `profileAt` and draws.
  The tags went bad only once Chrome took the new ANGLE; Playwright's bundled Chromium (older ANGLE) writes the
  helper once and draws every tag.
- **The fix.** `picking(i)` in the shared prelude returns a one-hot `vec4`, and every variable component pick
  is a `dot` with it: `profileAt`, the pattern slot mix (`cover` and `patternTargets`) and the glow noise
  (`noiseAt`). No helper is written, so nothing can be written twice. The result is the same number.
- **Guard.** `shaders.test.ts` refuses `a[x][y]` with a non-literal `y` in any stage.
- **Check.** `.github/workflows/windows-render.yml` draws Corax (621), Rifter (587) and Ishtar (12021, 36
  decals) and switches one SKIN on `windows-latest` in installed Chrome with `--use-angle=d3d11` (the Basic
  Render Driver, WARP). It fails on a compile error, a lost context, a renderer other than Direct3D11 or a hull
  not drawn; it only warns when the live data lists no SKIN to switch to. Ship files come from `data.neocomdesk.com` through a local proxy; the backdrop is
  a 1×1 stub. On failure it compiles every translated fragment shader with the SDK's `fxc` to print the error.
- **Left out:** the decal loop. ANGLE already samples its `texture()` calls at mip 0 (`gl_texture2DLod0`)
  because they sit in a loop with a data-dependent exit, so decals on Windows do not mip. Moving them to
  `textureGrad` with derivatives taken before the loop, as the glow loop does, is a separate change. Firefox
  is not run in CI; it ships its own ANGLE, so the fix should carry over.
