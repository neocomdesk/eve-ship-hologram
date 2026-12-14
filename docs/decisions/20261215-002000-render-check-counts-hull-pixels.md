# The Windows render check counts hull pixels, not only lit pixels

- A Firefox run on a real Windows PC drew the lights but no hull; the check's lit-pixel share (>3%) would not have caught a hull-less frame that glows enough.
- `scripts/render-check/check.mjs` now also divides each shot into a 24x24 grid and counts cells where more than a quarter of the pixels are lit. A hull fills a large connected area (0.10-0.22 of cells on 621, 587, 12021 on Metal); lights are small sprites. Under 3% of cells (`MIN_HULL`) fails as "lights drawn but no hull".
- A frame lit over 60% (`MAX_SHIP`) fails as flooded: v0.1.20 on Windows D3D11 gave a solid white frame for 12021, which the lit-share check passed.
- A hull whose live `skins.json` gives no SKIN now fails; it only warned while the data had none.
- Left out: hiding the hull to diff renders (the viewer has no such switch), and a Firefox job.
