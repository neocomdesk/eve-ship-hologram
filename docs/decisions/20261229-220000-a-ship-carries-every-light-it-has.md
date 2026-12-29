# A ship carries every light it has

2026-12-29

- **The viewer draws light sprites from per-instance vertex attributes, not uniform arrays.** Uniform vectors are
  the tight limit on phones (as low as 128 guaranteed), attributes are not.
- **The cap is 8192, the same in the pipeline and the viewer.** No hull reaches it: the most is 4,443. At 1024 ten
  hulls lost their smallest sprites, the Archon its runway lines. It stays a cap because the pose arrays and the
  cones and engines after the lights are sized by it.
- **A small view (`compact` and not expanded) draws the first 1024**, the largest ones, so it costs what it did.
- **It costs file size, not frame time.** All hulls go from 45,743 to about 55,500 lights in `skins.json`, about
  60 KB more gzipped. The Archon's 1,972 against 1,024 showed no difference in capture time on a desktop GPU.
- **A build with more than 1024 lights must not be hosted where a viewer of 1.6.0 or older reads it.** That viewer
  reads the light runs of a turning part against 1024 and drops the whole movement. The host publishes it under a
  new path.
- **Lights, cones and engines may follow any of a hull's 64 bones.**
