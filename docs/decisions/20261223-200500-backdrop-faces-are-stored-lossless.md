# Scope decisions — The backdrop faces are stored lossless

_Recorded 2026-12-23._

- **`convert.py` stores the nebula and sky faces lossless, not at WebP quality 80.** The faces hold values of about 3 to 20 per channel. Lossy WebP codes them in 4:2:0 chroma and 16-pixel blocks, so the dark skies (Jove most of all) and the nebula's dark half drew visible dark rectangles behind the ship in neocom-desk (seen on the Kikimora, 2026-12-23). A lossless face has no blocks. Six nebula faces and thirty sky faces at 384 pixels come to about 100 KB each lossless, instead of 1 to 17 KB.
- **Not done here:** the smoothing and dither neocom-desk applied once to its published faces. A lossless build of the game's own faces still has 8-bit steps in the darkest corners; whether those steps show was not tested on a raw lossless build, and the pipeline does not touch pixel values.
