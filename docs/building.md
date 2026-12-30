# Building the ship files

The viewer draws files that the pipeline in `pipeline/` converts from CCP's client files (downloaded from `resources.eveonline.com`, no installed game needed) and static data.
Nothing here is downloaded from this repository: every developer builds their own copy and hosts it
(see [hosting.md](hosting.md)). The files are CCP's art; never commit them or offer them as a download
(see [LICENSE.EVE](../LICENSE.EVE)).

## What you need

- **Node 22.18 or later.** The pipeline imports a few of the viewer's `.ts` files directly, which needs
  Node's built-in type stripping.
- **[uv](https://docs.astral.sh/uv/)**, which runs `pipeline/convert.py` (Python) with `texture2ddecoder`,
  `pillow` and `numpy`. uv fetches Python and those three packages on the first run; nothing to install by
  hand.
- **About 6 GB of disk** in the cache folder, `~/.cache/eve-ship-hologram/` (under `$XDG_CACHE_HOME` when that
  is set). It is outside every clone and git worktree, so removing one does not throw it away:
  `client/` holds the client files the build downloads (`--cache-dir`), `client/converted/` the textures already
  converted, and `sde/` CCP's static data export (`SDE_CACHE_DIR`). It only grows; deleting it is safe and costs
  a slow next build.
- **Time.** On 16 logical cores and 15 GB of RAM (about 11 GB of it free), with the client files already
  downloaded: a full build into an empty folder, with no kept textures or shading, takes about 27 minutes, and a
  rerun with nothing changed about 3 minutes. On one core the same full build took 144 minutes. The very first
  build also downloads the client files, which these figures leave out.
- An internet connection. The build reads `binaries.eveonline.com` (which client build is live and its file
  index), `resources.eveonline.com` (the client files) and `developers.eveonline.com` (the static data).

## The command

```sh
npm ci
node pipeline/build.mjs --out out
```

`npm run ships -- --out out` is the same thing. Options:

| Option              | Default                             | What it is                                                                     |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| `--out <dir>`       | `.cache/hologram-skins`             | where the ship files go; host this folder                                      |
| `--cache-dir <dir>` | `~/.cache/eve-ship-hologram/client` | the client files, textures and shading kept between runs                       |
| `--only <hulls>`    | every hull                          | comma-separated hull names, to try a few (for example `mf4_t1,cde3_t3,gb1_t1`) |
| `SDE_CACHE_DIR`     | `~/.cache/eve-ship-hologram/sde`    | environment variable: where CCP's static data zip is kept                      |

Relative paths are from the folder you run the command in. `.cache/` and `out/` are in `.gitignore`.

**Never host a partial build.** `--only` writes a `ships.json` and a `skins.json` with just those hulls; hosting
them drops every other ship. It is for trying a hull or two.

A hull name is CCP's `sofHullName` for the type's graphic (the Rifter is `mf4_t1`, the Dominix `gb1_t1`, the
Jackdaw `cde3_t3`). A type is built when it is published and is a ship, a deployable or a structure, or one of
the container groups (cargo containers, secure containers, audit log containers, freight containers).

The cache folder used to be `.cache/` inside the clone. An old `.cache/hologram-client` or `.cache/sde` is no
longer read and can be deleted.

## What a rerun skips

Every hull is read and packed again on each run, on one worker per core, or one per free GiB of memory when
that is fewer. Recess shading, most of that work, is kept in `client/shaded/`: its key is a hash of the mesh as
shaded, the bias, the shading code and the Node version. A texture is converted only when something that could
change it has: the key in `client/converted/` is a hash of the input files, the job's settings,
`pipeline/convert.py` itself and the versions of Pillow, its WebP library, numpy and `texture2ddecoder`.

A change to the pipeline that is meant to keep the output as it was is checked by building into two empty
folders, before and after, and comparing a `sha256sum` of every file.

## What it writes

```
out/
  ships.json      the index of types and hulls (short cache)
  skins.json      the index of paint, lights, effects and poses (short cache)
  hulls/          <hull>.<hash>.hull       the mesh, gzip inside
  normals/        <name>.<hash>.webp       the hull's normal maps
  sets/           <set>.<hash>.webp, .s.webp, .n.webp   the paint
  decals/ planes/ effects/ occlusion/      more paint, all content-hashed
  stances/        <hull>.<hash>.json       the tactical-mode clips of the T3 destroyers
  warps/          <hull>.<hash>.json       the way into warp, the warp pose and the way out
  siege/          <hull>.<hash>.json       the way into siege, the siege pose and the way out
  turrets/        <hull>.<hash>.json       the hull's turret mounts
                  <model>.<hash>.hull      a turret's mesh, as a hull file
                  <model>-pose.<hash>.json a turret's rest pose and the way it packs for warp
                  index.<hash>.json        module type to turret model, and what each module plays
  modules/        <look>.<hash>.json       what a running module plays on the ship
  paints/         index.<hash>.json        every type's CCP SKINs
                  <material set>.<hash>.json   one SKIN's look
                  designs.<hash>.json          what SKINR designs are made of
  bodies/         <hull>.<hash>.json       the bodies a strategic cruiser's subsystems make
                  <hull>_<abcd>.<hash>.json    what is worn by one of them
  backdrop/       nebula-0..5.webp, sky-<race>-0..5.webp, grid.webp   the scene behind and below the ship
                  studio-0..5.webp         what a ship on a transparent background mirrors
```

Every file under a folder carries a hash of its content in its name, except `backdrop/`; `ships.json` and
`skins.json` keep their names. See [hosting.md](hosting.md) for the headers.

`bodies` in `ships.json` names `bodies/<hull>.<hash>.json` for each of the four strategic cruisers: `subsystems` (type ID
to slot 1 to 4 and variant 1 to 3) and `bodies`, a row for each of the 81 combinations (`2213` is Core 2, Defensive 2,
Offensive 1, Propulsion 3) with its `mesh`, `normalMaps` and `look`. The look file `bodies/<hull>_<abcd>.<hash>.json` holds
that body's rows of the `skins.json` tables, its `shapes` and `cloakStarts`, and per material set under `paints` what a SKIN
changes on it. A viewer without this support reads none of it. `--only csc1_t3` builds all 81 bodies of the Tengu;
`--only csc1_t3,csc1_t3_2213` just the named ones. Reasons: `decisions/20261230-120000-a-strategic-cruiser-has-a-body-for-each-set-of-subsystems.md`.

The spotlights (`spotlights` in `skins.json`) are `effects/spotlights-<hull>.<hash>.json`, one per hull and faction that
draw differently, with their cone and glow textures beside them.

`moreLights.<hull>__<faction>` in `skins.json` names `effects/lights-<hull>.<hash>.json`, there only when the hull
lights itself with more than the 64 lights of a kind, or the 4 light profiles, that `skins.json` lists for released
viewers. It holds every light, in the shapes of `pointLights`, `pointCones`, `spotLights`, `spotCones`, `planeLights`,
`lightInners` and `lightWaves` (with its own `signals`), and the same again under `siege` when siege changes them. A riders file does the same with `moreLamps`,
`moreLampInners` and `moreLampCones`. A released viewer reads neither. See
`decisions/20261230-060000-every-light-is-drawn-from-a-list-per-cell.md`.

Layers that read a cube map or a 3D texture are `cubeLayers` and `volumeLayers` in an effect set (textures named
`…-cube0` to `-cube5` and `…-volume`). See `decisions/20261229-270000-cube-map-and-3d-texture-layers.md`.

Heat haze is `distortion` in an effect set: meshes of 14 numbers a vertex (position, normal, tangent, binormal, uv)
and layers naming a normal map and a mask. A released viewer does not read the key. See
`decisions/20261229-170000-heat-haze-is-the-games-distortion-pass.md`.

The ship's fog (`fog` in `skins.json`) and flames (`flames`, `flamesInWarp`) take their flipbooks, colour ramps,
flow maps and flame layers from `effects/`, named `fog-…`. Its other particle systems (`emitters`,
`emittersInWarp`, `emittersFired`, the bursts an idle ship fires, and the siege and warp sets of `decisions/20261229-160000-siege-and-warp-play-what-the-game-fires.md`: GPU emitters and the one layer and two layer mask sprites) take their sprites from the
same files and the GPU turbulence noise as `volume-…`, its slices stacked down one picture. To
see every particle system the game files carry, with its rest state, warp keying and settings:
`node pipeline/surveyParticles.mjs --cache-dir <dir> [--only <hulls>] [--json <file>]`.

`siege.<hull>` in `skins.json` names `siege/<hull>.<hash>.json`, the hull's siege, bastion, triage or industrial
core pose. `bones`, `riders` and the three clips `rest>warp`, `warp` and `warp>rest` are shaped as a `warps` file's
(`warp` is the pose held in siege). `from` lists, for each part siege splits, the released part it came from; the
new parts are numbered after the released ones. `unit`, `vertices` and `lights`, `cones`, `engines` say what
follows which part, as a `moves` entry does, and `mounts`, when there, replaces the hull's turret mounts in the new
numbering. A released viewer does not read the key. See `decisions/20261229-140000-siege-is-a-pose-of-its-own.md`.

`banners.<hull>.<faction>` in `skins.json` holds the hull's alliance and corporation logo banners and their lights,
and `bannerLook` the banner shader's textures (under `planes/`) and parameters. A released viewer reads neither.

`designs` in `skins.json` names `paints/designs.<hash>.json`, what the viewer needs to draw any player-made SKINR design:
`types` (type to faction, for the types that take designs), `slots` (faction to the hull material each of the four
paint slots is), `materials` and `patterns` by component ID. A pattern names its mask, `planes/mask-<name>.<hash>.webp`.
A released viewer does not read the key. See `decisions/20261230-080000-skinr-designs-are-worn-as-the-client-maps-them.md`.

## When to rebuild

When CCP adds a ship, retextures one, or changes the backdrop: a few times a year. Nothing in this repository
runs the build on a schedule; run it by hand after a game release and replace the hosted folder with the new
output. The two indexes and the hulls belong together (a skin is keyed to the triangle and vertex order of the
hull it was built with), so always host the whole output of one build.

## Look at the result

Open a few ships with the viewer pointing at the new folder, one from each faction family, and compare them
with the game's fitting window (Show Info is lit differently and brighter): the overall tone, the paint
colours, and whether the lights and engine glows are there.

## Problem lines

The build prints a summary and then a list of problems. Each describes what the viewer does about it; none stops the
build. Two kinds come last, under `DO NOT UPLOAD THIS FOLDER`, and make it end with exit code 1:

- `<file> names <name>, which was not written`: a file the build wrote points at one it did not.
- `no <group> fires any more: ...` or `the module look <name> was not written`: a whole module group of guns, launchers,
  miners, tractor beams, salvagers or mutadaptive repairers lost its firing effect, or a cloak, burst, damage control or
  remote module lost its look. The
  problem line of the turret, texture or module look above says why. One turret of a group that others still show is
  only a problem line.

The rest:

- `SKIN faction <name>: ...`, `SKIN pattern <name>: ..., so it is not drawn` or `SKIN material set <id>: ...`: a SKIN
  the build lists without that part (a pattern, a material slot, a mask), or does not list at all (no faction file).
  `SKIN factions: N notes on M factions (...)` sums up the `faction <name>: ...` lines of the SKINs' own factions.
  Factions and patterns are found by the record's own `name`, not the file name, as Carbon keys them
  (`haloween_19_duvolle.black` holds `halloween_19_duvolle`). Expected today: `SKIN pattern tetrimon_trigalvian:
  its mask ...cosm_gradient_04_2k.png is not in the client` (no index of the client lists it).
- `<hull>: areas of type N block different SKIN materials, so that type blocks none`: the hull's areas of one type
  disagree on `blockedMaterials`, so a SKIN's material reaches every slot of that type. Expected today: fifteen hulls.
- `<hull>: an area pair shares a normal map and differs in albedo`: two areas of the hull share a normal
  map but have different albedos, so one texture set is picked for both. Look at that ship; fix by hand
  only if it is wrong.
- `<hull>: a part has no albedo, so it stays unskinned`: that part is drawn as the bare hull (the plain hologram look).
- `<hull>: a normal map could not be converted, so it has no hologram` or `normal texture <path>: ...`:
  that hull is left out of `ships.json` and `show()` rejects for its types, so your page shows its fallback. A new texture format
  fails in `convert.py` (`hull_normal`).
- `<hull>: the skin lists N parts, the hull has M`: the skin's part list does not match the packed hull, so
  the viewer skips the skin and draws the bare hull. The build lists the parts the packer keeps (it drops
  a part with no triangles, such as the carriers' empty booster area); none today.
- `<hull>: its area shaders could not be read`: that hull's decal areas are drawn whole and its heat areas
  glow as plain hull. `skins.json` lists these under `areaLooks` (per hull: `runs`, look and triangle count pairs
  over each mesh part, and `looks`), with the dust and heat noise textures under `noise`.
- `<hull>: its areas could not be read`, `<hull>: its sails and plating detail could not be read (...)` or `faction <name>: no area of type <n>`: that hull's glass, sails or
  reactor take the hull's paint.
- `<hull>: its turning parts stay still (...)`: a vertex sits on two bones, or the hull has more than 16
  turning bones (`MAX_SPINS`, in `pipeline/lib/hologramSpins.mjs` and `src/pose.ts`).
  `its turning parts could not be read`: CCP used a curve format the build does not decode; add it to
  `decodeCurve` in `pipeline/lib/hologramSpins.mjs` with a test.
- `<hull>: its plane sets could not be read` or `<hull>: N plane sets/items could not be read`: the reader
  met a member it does not know and left those sets or planes out. Add the member to `members` in
  `blackLights.mjs`.
- `plane texture <path>: ...`, `<hull>: a plane set lacks a texture, so it is not drawn` or
  `<hull>: N plane sets name no texture, so are not drawn`: those forcefields or floodlight pools are missing.
  A new texture format fails in `convert.py`.
- `<hull>__<faction>: the faction has no colours, so its planes are black`: fix the colour reader, as for
  `faction <name>: no colours` below.
- `<hull>: its siege pose is left out (<reason>)`: the hull has no siege pose. The reason is that its turning
  parts are kept as `spins`, that it would take more than the most moving parts, or a clip or bone the fit refused.
  `<hull>: siege: ...` is a note on a hull that keeps its pose (a bone held at the idle pose).
- `particles not drawn on N hulls (<three of them>): <reason>`: a particle system `pipeline/lib/hologramEmitters.mjs`
  leaves out (the reasons are listed in `decisions/20261229-130000-particle-emitters-are-drawn-from-the-engines-source.md`).
- `<hull>: a particle texture could not be converted, so it is not drawn`: as for an effect texture.
- `effects not drawn on N hulls (<three of them>): <reason>`: expected, about twenty lines, and never one of
  the four SoCT hulls. The build draws a child effect only when it can read the whole file and settle it at
  rest; the reason names the class, member, shader or controller that stopped it. To draw one more kind, add
  its class to `EFFECT_CLASSES` in `pipeline/lib/hologramEffectFile.mjs` and its drawing to `effectDraws` in
  `pipeline/lib/hologramEffects.mjs` (mesh layers: `hologramEffectLayers.mjs`), with tests and the shader's own maths; never a look made up for it.
- `<hull>: a hull area is not drawn (<reason>)` or `<hull>: its additive areas could not be read (...)`: one of a hull's additive areas uses a shader or a parameter
  `pipeline/lib/hologramHullEffects.mjs` does not draw. `a plane light ...` in the point light notes is a light on a
  plane set item that could not be placed or coloured.
- `effects drawn without <part> on N hulls (<three of them>)`: the hulls are drawn, less that part. Expected
  today: `their flicker, held still`, for a driver the build could not read or follow. Any other part on one of the
  four SoCT hulls is a regression. `the light they cast on the hull` prints only for a hull named in
  `POINT_LIGHTS_OFF` (today none) or one whose
  point lights could not be read; every other hull's child-file lights arrive under `pointLights` instead.
- `point lights are switched off for <names>, which no ship flies: check the name` (or `glow decals are
...`): a name in `POINT_LIGHTS_OFF` or `GLOW_DECALS_OFF` is not a hull of the game's data, so it switches
  nothing off. A hull that is merely outside an `--only` build does not print it.
- `glow decals left out on N hulls (<three of them>): <reason>`: the faintest decals past the limits below.
- `effects drawn without what sits on a moving part on N hulls`: an effect on a bone that moves in the game
  and that no part of the hull's `spins` or `moves` entry follows. A bone index past the mesh's bone list is
  not one: the engine leaves such a node where the file puts it (`EveChildModifierAttachToBone`,
  `Tr2PointLight` in `carbonengine/trinity`), and so does the build. With `, placed off the ship's frame` the
  bone has a part but no part could be derived for the node's frame (it shears or stretches, or the hull has
  as many parts as it may). Neither is expected today.
- `effects drawn in part on N hulls (<three of them>): <reason>`: one of a drawn hull's child files was
  refused whole, for that reason. None today.
- `smart lights drawn without <part> on N hulls (<three of them>)`: the hulls' smart light sets are drawn,
  less that part. Expected today: `the light they cast on the hull` (every hull with a set: the sets' spot
  and point lamps are not cast) and `the lights on a moving part` (eleven hulls). Other parts name a kind of
  light or modifier `restSmartLights` in `pipeline/lib/hologramSmartLights.mjs` refuses; draw it there, with
  a test, from what the game does with it.
- `smart lights not drawn on N hulls (<three of them>): <reason>`: a hull's light set file could not be
  opened or read, a child set could not be read, or `the faction <name> has no colours`. Expected today for
  the two Triglavian frigate hulls only, whose shared file is not in the resource index.
- `<hull>: N light beams are left out, past the 4096 vertices a hull may carry`: the hull's effect sets and
  its beams share one buffer; the shortest beams go first. None today.
- `<hull>: N smart lights past the most a hull may carry`: a hull carries 96 flares and 24 beams; the largest are
  kept. Expected for the carriers and a few Upwell hulls.
- `<hull>: N light beams lack a mesh or a texture, so are not drawn`: as for an effect layer below.
- `<hull>: its effects could not be read (...)`: the hull's list of child sets failed; its effects are left
  out and the rest of the hull is built.
- `<hull>: an effect set of N vertices is left out, past the 4096 a hull may carry`: the client indexes a
  hull's effect meshes with 16 bits and `skins.json` carries them, so the build caps them. The largest hull
  today carries 172 (the Gnosis).
- `effect mesh <path>: ...`, `effect texture <path>: ...` or
  `<hull>: N effect layers lack a mesh or a texture, so are not drawn`: part of an effect is missing. A
  texture `convert.py` cannot decode prints `effect texture <name>: ...` on stderr during the build (a plane
  texture prints `plane <name>: ...`), then `effect texture <path>: it could not be converted` in the list.
- `faction <name>: no colours` / `no materials`, or `material <name>: ... drawn as plain grey`: CCP changed
  the layout of a faction or material file. Fix the reader (`parseFactionAreas`, `parseColor`,
  `parseMaterial` in `pipeline/lib/hologramSkins.mjs`) with a test; never add a colour by hand.

## Checks worth doing after any rebuild

- `skins.json` has the new type under `types` and its hull under `hulls`, and `engines` and `lights` entries for the hull (a hull with spotlights also has a `cones` entry, a hull without has none: position, length, width, intensity and a 0-2 index into the faction's `spotlight` colours) (empty is fine for a hull without boosters or lights; a hull that was never in them shows no flames or lights) (the array length must equal the
  hull's part count, or the client ignores the skin).
- `ships.json` lists about 450 types and 390 hulls, each with a `mesh` in `hulls/` and its `normalMaps` in
  `normals/`. A full-detail carrier's hull file is about 0.5–0.6 MB.
- Every hull has an `occlusion` entry whose `vertices` equals the hull's vertex count,
  and its file is in `occlusion/`. A `its recesses could not be shaded` line in the build's problems means that
  hull has none. In the viewer a trench or bay is darker than the plating around it, and no strut, dome or
  panel in the open is black.
- A hull with hangars or drone bays (a Nyx, a Chimera, a Dominix) has a `planes` entry and each of its factions a
  `planeTints.<hull>__<faction>` entry with one colour per tint; the files it names are in `planes/`. In the viewer
  the hangar openings glow in the faction's forcefield colour and the texture drifts. A hull whose only plane
  sets are SKIN or event ones (the Orca) has neither entry, which is right.
- A hull with haze sets (an Aeon, a Dominix) has a `haze` entry, sixteen numbers an item (place, turn and size in hull
  units, falloff, source size, source brightness, engine influence, tint, moving part), and each of its factions a
  `hazeTints.<hull>__<faction>` entry. In the viewer soft glows sit in the hangar openings and by the engines.
- `effectSets` names a file for about 126 hulls, among them the Apotheosis, Gnosis, Praxis and Sunesis (`soctf1_t1`,
  `soctbc1_t1`, `soctb1_t1`, `soctde1_t1`); the files the layers name are in
  `effects/`. In the viewer a pale blue sheet fills the ship's ring, its texture drifting, and thin arcs join the
  pylons.
- `pointLights` has an entry for about 121 hulls, per faction, among them the six mining barges and exhumers
  and the Praxis, Gnosis and Sunesis; the Apotheosis gets none, as its lights are steered by a controller
  variable. Each entry is seven numbers a light (place and radius in the hull's normalised space, then the
  colour as the game's shader gets it), brightest first, at most 32 lights, none under a level of 1. In the
  ring the trench around a Hulk's generator domes is lit pale blue and a Covetor's orange. Every hull is
  built unless it is named in `POINT_LIGHTS_OFF` in `pipeline/build.mjs`, which is empty; the falloff and the
  one tuned gain are in `decisions/20261211-124108-the-ring-ship-is-lit-by-its-own.md`, the cap,
  the floor and the ceiling in
  `decisions/20261211-180650-point-lights-and-glow-decals-are-built-for.md`. Expected build lines:
  `point lights left out on N hulls (<three of them>): <reason>` for parts of a child file that are not read,
  for the dimmest lights past the cap, and for lights `too faint to show`. A light that the ship's state steers
  is drawn as the rest state leaves it, and named only where the file's drivers cannot be read. `a light profile that is not a row of
  16-bit floats` and `a light of more than the 4 light profiles a hull may carry` should not appear.
- `lightWaves` (and `lightWavesInSiege`) lists how a hull's `pointLights`, `spotLights` and `planeLights` pulse:
  `signals`, then per hull and faction rows of a light's index, an offset, and pairs of a signal and a scale. In the
  viewer the smelters of a Raitaru glow in turn, and their light on the plating with them.
- An effect set with `signals` flickers: `live` on a layer and `flareLive` on the set say which numbers follow which
  signal, `drift` replaces a layer's `scrolls`, and `spares` holds what is dark at rest
  (`decisions/20261230-081000-effects-flicker-as-their-curves-say.md`).
- An effect set's `lines` are the circles of a line set, drawn as ribbons: the map across them, and fifteen numbers a
  circle (two spokes, middle, segments, width in pixels, colour, and how much it covers what is behind it). In the viewer
  a Vexor has thin green rings round its pylons.
- `pointCones` has an entry for each hull and faction whose kept lights include a lamp with a light profile
  (the Perseverance, `orede1_t2c`, among them): the hull's lamps light a cone on the plating below them.
- One ship from each faction family still looks right against the in-game render. The colours are CCP's own:
  the four materials of the faction's area for that part of the hull (`Primary`, or glass, sails, reactor and so on where `areas` lists them) (diffuse, fresnel, dust, gloss), picked per pixel by the
  MaterialMap, times the AlbedoMap. A ship that looks wrong is a reader or shader bug, not a value to tune.
- The materials are read from `res:/dx9/model/spaceobjectfactory/materials/<name>.black`; a layout change in
  those files shows up as `unexpected layout` lines for every material.

- The build's last summary line counts the hulls with turning parts, those whose parts move another way and
  stay still, and the turning bones held still because a drawn spotlight or an engine glow is attached to them.
  The last is expected, not a problem. `skins.json` lists the first under `spins`: per hull, `bones` (pivot,
  axis, radians a second), `vertices` (bone and count pairs over the hull's vertices), and `lights` where a
  light rides a turning part (bone and count pairs over the hull's `lights`). The client ignores an entry whose
  counts do not add up to the hull and the lights it has, so hulls and skins from different builds show a
  still ship. Open a Rifter or a Stabber and watch the rotors turn.
- Problem lines about turning parts, each leaving that hull still and nothing else changed:
  `its turning parts stay still (its vertices name bones its skeleton does not have)`,
  `(N shown vertices are not in its mesh)`, `(N vertices sit on two bones)`,
  `(N turning bones, more than 16)`; `its controller <path> is not among the client's files`; and
  `its turning parts could not be read (...)` for a file the reader cannot follow (an animation curve format it
  does not know, a curve with no data, a bone listed before the bone that carries it, an array longer than its
  file, an unknown compression or member kind, a read past the end of the file). The reader is
  `pipeline/gr2.mjs`; a new curve format goes in `pipeline/lib/hologramSpins.mjs`.
- The same summary line counts the hulls with an idle pose or keyed parts and how many of those move:
  `N hulls with turning parts, M hulls with an idle pose or keyed parts (K of them moving), X more whose parts move another way and stay still, H turning bones held still for what is attached to them`.
  `skins.json` lists the M under `moves`: per hull, `unit`, `bones` (pivot, loop seconds, samples per loop, the
  number of turn keys, then the turn keys and the shift keys), `vertices` and `lights` as for `spins`, and
  `carries` where a part turns on past the end of its loop: five numbers a part, its bone, the line it turns
  about and the radians it turns per loop, which the client adds once for every loop gone by. A hull
  that only has an idle pose gets an entry too. The layout and tolerances are in
  `decisions/20261211-104816-the-ring-ship-draws-the-idle-pose-and.md`. A client that reads
  `moves` prefers it to the hull's `spins` entry; an older client ignores it, and `spins` is kept for those
  clients only. Open a Hulk: the three domes stand raised on the spine, the rotators under them turn and the
  eight pistons slide.
- `<hull>: its idle pose and moving parts stay as bound (...)` leaves that hull as it was (its `spins` entry,
  if any, still turns): `(<bone> follows loops of two lengths)`,
  `(<bone> is not bound where its skeleton puts it)` for a bone with no bind matrix or one that does not undo
  its bind pose, `(N shown vertices are not in its mesh)`, `(N vertices sit on two bones)` for vertices no
  triangle settles,
  `(N moving bones, more than 48)` (`MAX_MOVES` in `pipeline/lib/hologramMoves.mjs`, `MAX_BONES` in
  `src/pose.ts`; raise both together and count the vertex shaders' uniforms
  against WebGL 2's 256), `(N keys, more than 2048)` (`MAX_KEYS`, a cap on the index's size only, reached after
  the fit was tried at each of `LOOSER`) and `(they could not be read: ...)` for a fault in the reading itself,
  which includes `the bone X is stretched unevenly`. Watch the size of `skins.json` after a client build that
  adds animated hulls: `moves` is 93 KB gzipped, 44 KB of it five structures and the Leviathan.
- `<hull>: <bones> ends its loop away from where it starts` is a note, not a fault: the hull has its entry and
  the part snaps back once a loop, as CCP's loop does. Fourteen hulls print it today. A part that turns on
  about one line is not named: it is listed in the entry's `carries` and the client carries the turn
  into the next loop (open a Vargur and watch the dish for six seconds). An older client ignores `carries`.
- More notes that leave the entry in place: `<bones> changes size, and is shown at the size it is bound at`
  (the 'Draccous' Fortizar's cargo boxes), `N vertices two parts share follow one of them`,
  `its keys are fitted N times looser, to stay under 2048`, and
  `<bones> held at the idle pose for the spotlight or engine it carries`. The record is
  `decisions/20261211-211245-the-ring-ship-carries-a-turn-past-its.md`.

## When CCP changes the texture format

`pipeline/convert.py` decodes BC1, BC3, BC4, BC5 and BC7 with `texture2ddecoder` (and a PNG, which a few decals are), and writes two
WebPs per set at the albedo's own size, up to 2048 px: `<set>.<hash>.webp` (the AlbedoMap in colour, the MaterialMap in alpha) and `<set>.<hash>.s.webp` (RoughnessMap, PaintMaskMap, DirtMap and GlowMap in the four channels, lossless, listed under `surfaces`),
and writes the client's NormalMap beside it as `<set>.<hash>.n.webp` (BC5, x and y, lossless, with the bevels softened by `BEVEL_BLUR` and `BEVEL_GAIN`). A new compression format
fails loudly in that script, except for a normal map in another format, which would read wrong rather than fail.
The build lists them in `normals` and `surfaces` (set name to file); each of those files is hashed on its own bytes, so its hash is not the set's. A one-channel map is read from the red channel. Names carry a content hash, so a host can cache them
forever and an upload can skip files it already has.

A decal's colour is its albedo and its reflectance is its fresnel map, the logo's own or else the decal's `DecalFresnelMap`; a decal with neither reflects like paint (`PLAIN_FRESNEL`).

Decals are a second kind of file: `decals/<hull>__<faction>.<hash>.webp`, one atlas per hull and faction (each cell 512 by 256 px: colour plus mask on the left, fresnel on the right; 16 cells a column, up to 48 decals),
listed under `decals` in `skins.json` with each decal's box transform. The faction's logos (`primary_logo` and the other `usage` 6 decals) take their textures from the faction file's
`logoSet`, picked by the decal's `logoType`, which is why an atlas is per faction. A decal whose placement the reader
cannot parse is left out; the build lists a hull whose decal textures cannot be read as a problem.
Beside each atlas, `decals/<hull>__<faction>.<hash>.s.webp` holds each decal's normal map (red, green) and roughness map (blue) in
256 px cells at the same rows and columns, listed under `decalSurfaces` in `skins.json` with each decal's repeats round a
cylinder (`usage` 3; 0 for a flat decal).
Glow decals (`usage` 4 cylindrical and 5 flat: the barges' dashed dome rings and drone bay light bar, 1,705 at rest across 364 hull files) are built for
every hull not named in `GLOW_DECALS_OFF` (`pipeline/build.mjs`), about 175 hulls. They are not in `decals`:
`glows.<hull>` lists sets of two plane textures (the `DecalTransparencyMap`, then the `DecalGlowMap`, both in `planes/`) with 20 numbers a decal (the box
transform, 1 for cylindrical, the mask's repeats, scroll x and y, turn, offset x and y, tint slot), and `glowTints.<hull>__<faction>` gives each slot's light
(the faction colour named by `glowColorType`, times `DecalIntensityData`, squared for a flat decal). Sets with a `visibilityGroup` are left out here and drawn by a look that wears the group (`lookLights`). A decal in a mirrored box (a negative `scaling`) is drawn: its box and facing turn with it. A hull
keeps at most 10 pairs of textures (each is one more draw of the hull a frame) and 48 decals: taken strongest first by lit area times intensity, a decal is kept
while there is room for it and for its pair. The limit of 10 pairs is the build's alone (`MAX_GLOW_PAIRS` in `pipeline/lib/hologramGlows.mjs`); the client draws
every set an entry lists and has no such number; a set of more than 16 decals is drawn in two draws or more. No hull loses decals to the limits today. The build would list it as a problem. The client adds them as light over the hull (`glowLayer.ts`). See
`decisions/20261211-171835-glow-decals-draw-at-rest-on-the-six.md` and
`decisions/20261211-180650-point-lights-and-glow-decals-are-built-for.md`.

Plane textures are a third kind of file: `planes/<name>-<path hash>.<content hash>.webp`, one per client texture
whatever hulls use it (about 35), in colour, lossless, at the texture's own size. A set in `planes` names three of
them (the two layers and the mask).

Effect textures are a fourth, converted the same way into `effects/`. `effectSets.<hull>__<faction>` names
`effects/<hull>.<hash>.json` (factions that draw alike share one), fetched only when that hull is shown: a list of child files, each with the `group` that shows it, its `meshes` (position, normal and texture coordinate per
vertex, in the hull's own normalised space), its `layers` (a range of a mesh, a 3×4 `frame`, the shader's
colour, edge factors, texture transforms and scrolls, and two or three texture names) and its `flares` (place,
size and light; a negative width is a soft glow card, which fades evenly to its edge). It may also carry `halos`,
flares that face the view and fade as their node turns away: 18 numbers each, the 8 of a flare, the node's Z axis,
a 0, the offset from the node along the view's right, up and back, a 0, the moving part and a 1. It may carry
`turned`, flares whose quad does not lie flat and upright to the view: 19 numbers each, the 8 of a flare with a
width and height of 0, its width side along the view's right, up and back, a 0, its height side the same way, a 0,
the moving part, a 0 and a 1.
A layer may carry a `pulse`, `{ length, rows }`: a loop of `length` seconds and, a row, the moment, the layer's size
against its size at rest (x, y, z) and its three edge factors. The client reads a straight line between rows. The
Outrider's arm-tip jets have one. A client from before the key draws the layer still. See
`decisions/20261223-101000-a-mesh-pulses-on-its-looped-curve.md`.
A layer that fades where it meets the hull carries `soft`, four numbers: how far along the world's z axis the point is
moved, how much is added to its view distance, the span, and the share of the layer's z axis (as `frame` holds it)
added to the span, all four divided by the hull's size.

`effectsInWarp.<hull>__<faction>` names `effects/speed-<hull>.<hash>.json`, written where the ship's speed or warp
changes the effects: `fast` and `warp` (left out where it equals `fast`), lists of child files drawn in place of the hull's,
and `step`, `into` and `outOf`, how far the warp colour has changed each `step` seconds after warp starts and ends.

A file's entry may also carry `alphaLayers`, shaped like `layers` with an `alpha`: the areas the game blends by their
alpha. Their texture names end in `-alpha` and hold colour and alpha, lossless. The viewer blends them over the hull
and under the added light. A client from before the key draws without them. See
`decisions/20261229-090000-transparent-effect-areas-are-blended.md`.

A file's entry may also carry `moreLayers`, shaped like `layers`, for shaders added later. Each may have `alpha`
(blended), `perVertex` (the edge factor is taken at the vertices), `second` (the other half of a four-map layer:
`alpha`, `maps`, `color`, `fresnel`, `transforms`, `scrolls`) or `glass` (two more maps, roughness and glow, and
the four materials' `diffuse`, `fresnel` and `gloss` with the `glow` colour; the layer's own maps are then normal,
material and paint mask). `gleams` holds soft flares, 20 numbers each: a `turned` row with a last 1. A client from
before the keys draws without them. See `decisions/20261229-150000-more-effect-shaders-are-ported.md`.

`shadedLayers` holds the layers with a shader or facing of their own, such as flipbook meshes, shaped like `layers` with `motion` (three more maps, the atlas, the ramp's
range and the looping clocks), and `insideLayers` the areas drawn from their far side (`inside: 1`), and `traffic` the small craft flying their curves. A client from
before the keys draws without them. A layer there may carry `twoColor`, `axis`, `haze` or `glass`. See `decisions/20261229-170000-flipbook-meshes-and-inside-out-areas.md`.

Recess shading is a fifth: `occlusion/<hull>.<hash>.webp`, one per hull (5 to 25 KB), lossless grey, 256 wide,
one pixel a vertex in the hull's own vertex order (row by row, padded with white). A pixel is how much of the
sky above that vertex the rest of the hull leaves open (white is all of it), measured with the hull's parts
held where the viewer first shows them. `occlusion.<hull>` is `{ file, vertices }`. The game has no such
texture; it darkens recesses on screen each frame, and this stands in for that. See
`decisions/20261211-171444-the-ring-shades-the-ships-recesses-from-a.md`.

`smartLights.<hull>.<faction>` is one effect set without a group, `{ meshes, layers, flares }`: the hull's smart
light sets as they stand on a ship at rest (109 hulls). A layer is a light beam that turns about its own axis to
the eye; a flare is 16 numbers, the 8 of an effect flare, then the lamp's direction, the reach of its fade with
the viewing angle (positive: brightest seen from in front; 0: no fade), and the colour it turns to and how far.
The reach and the blend are between 0 and 1. A hull carries at most 96 flares and 24 beams, and its beams'
vertices count against the 4,096 its effects may carry. The textures are in `effects/`. A client from before the key
ignores it. See `decisions/20261211-205921-the-ring-ship-draws-the-hulls-smart-light.md`.

`pointLights.<hull>.<faction>` is a flat list, seven numbers a light: x, y, z and radius in the hull's normalised
space (`(v − centre) / size`), then red, green and blue in linear light, already multiplied by brightness and
radius as the game does, brightest first. The client reads the first 32 and ignores an entry that is not a list of whole lights, and any light with a
radius of zero or a colour that is negative or all zero. A client from before 0.1.14 reads the first 16 and
lights each all round.

`turrets.<hull>` names `turrets/<hull>.<hash>.json`, the hull's turret mounts from the `locatorTurrets` of its SOF
file: per locator prefix (`locator_turret_`, `locator_launcher_`, `locator_xl_` and so on), 18 numbers a mount
sorted by slot and letter: the slot number, the moving part it follows (0 for none: the nearest bone up the
skeleton from a bone named like the locator that is a part of the hull's `moves` entry, or of its `spins` entry
when it has no `moves`), then CCP's 4×4 matrix as written (rows, translation last, in the hull's own units;
mirrored and scaled matrices are kept). A locator with no matrix (four hulls today) is left out.
`turretIndex` names `turrets/index.<hash>.json`: `types` maps a module's type ID to a model in `models`, and each
model is `{ mesh, set, normal, surface, clip, locator }`: its mesh (`turrets/<mesh>.hull`, the same format as a
hull, the most detailed of its five levels of detail, at its bind pose), its paint in `sets/` (`normal` and
`surface` are its own `.n` and `.s` files, never listed under `normals` or `surfaces`), its `bottomClipHeight`
and its own locator prefix. Every published module whose graphic is a turret file is listed, whatever `--only`
names. `turret <file>: ..., so it is not drawn` in the problems is a model the build could not read (the XL
clone bay today). A client from before these keys ignores them. See
`decisions/20261214-090000-the-ring-ship-draws-the-fits-turrets.md`.

A gun's model also has `weapon`, which names `turrets/<mesh>-weapon.<hash>.json` (12 to 28 kB), loaded only when the
gun is switched on: `aim` (the turret file's `sysBone` factors, offsets and ranges, in degrees), `tracking`, `random`,
`cycle` (`maxCyclingFirePos`, `cyclingFireGroupCount`), `look` (the firing effect: its shader `kind`, its `maps`, and per
muzzle its delay, quads, constants, muzzle light and curves; a map is a file in `effects/`, or the numbers themselves
where the game's texture is a row of floats brighter than white) and `rig` (the bones that carry the mesh or a
muzzle, each with its part in aiming, and the `Active` and `Fire` clips). `modules.kinds` in the turret index lists
the type IDs of each kind of module, `modules.cycles` the seconds of each one's cycle (a gun's between shots),
`modules.looks` the look a module plays where its kind has more than one, and `modules.files` the file in `modules/` of
each look. `turret <n>: its firing
effect is not one the viewer draws` is expected for the four Jove turrets. A client from before these keys ignores
them. See `decisions/20261229-280000-modules-run-from-one-set-of-active-modules.md`.

A mining laser, strip miner, harvester, tractor beam or salvager has a `weapon` file too (100 to 350 kB, about a fifth of that
gzipped), whose `look.kind` is `beam`: `start` and `stop` (the seconds of its curves in which it opens and closes) or `repeats`
(it plays `start` again each cycle), the `times` it was sampled at, `count` (one stretch a muzzle), `draws` (an effect entry in
metres) and `flares`. Each layer and flare has a `place`: its stretch, then 0 for the muzzle, 1 for the way and 2 for the
target. `moves` or `rows` hold a row a sample, or one row where nothing changes; `far` and `long` hold what to add with the
camera 2 km away and with the target at 25 km. See `decisions/20261229-286000-mining-tractor-and-salvage-beams-are-sampled.md`.
A vorton projector has such a file too, whose layers past the muzzle come from the arc file beside its firing effect, and a
mutadaptive repairer's (470 kB, 100 gzipped) has a `hold`: the seconds that repeat once it is open.

The modules that reach another ship without a turret have the same kind of file in `modules/` (`remoteArmor`, `warpScrambler`
and so on), with `paced` (one pulse lasts the module's whole cycle, or it repeats at its own pace) and `bounds` (how far out
the beam starts, in half sizes of the hull). See `decisions/20261230-084000-vorton-arcs-and-remote-modules-are-beams.md`.

A missile launcher has a `weapon` file of 2 to 6 kB, whose `look.kind` is `missile`: five `maps` (the missile's skin, its
light's glow and noise, the particle atlas and the particle noise volume), a delay a muzzle, and `missile`, with `speed`,
`length` and `width` in metres, `eject` (seconds and speed), `acceleration`, `burst` (how near it ends), `wander`, `lights`
and `trails` (one a particle emitter). Bomb and festival launchers have none. See
`decisions/20261229-288000-missiles-fly-the-games-own-flight.md`.

Any of these weapon files may have `look.sparks`: the particle emitters of its firing effect, with the entries an emitter in
`skins.json` has and `place`, `rate`, `rates`, `slots`, `most`, `inherit`, `fluid`, `tints` and `maps` (files in `effects/`).
`firing particles left out` in the build's log names the shaders the viewer has no drawing for. See
`decisions/20261230-085000-firing-effects-send-out-their-particles.md`.

`modules/tank.<hash>.json` holds the shield and armour looks: `races.<race>` has a `shield` and an `armor` part from the
race's `damage` data, each its shader `constants` and two `maps` in `effects/` (a noise volume and a gradient), `ships.<type>`
is `[hull, race]`, and `shapes.<hull>` is the shield's centre, its three radii and the hull's bounding radius. `damageControl`
and `vanguardControl` are the game's hull overlays: `length` in seconds, and `layers` with `constants`, `maps` and `curves`.
The five `burst…` files are the game's command burst spheres: `length`, the `times` they were sampled at, and an effect entry
as `effects` has them, in the effect's own units, whose layers may carry `moves`: for each field that changes (`frame`, `color`,
`fresnel`, `transforms`, `scrolls`, `tint`), a row a sample. See
`decisions/20261229-285000-command-bursts-play-the-games-sphere-near-the-ship.md`. `cloak`, `cloakPrototype` and `cloakCovert` are the three cloaks: `length`, the
curves `hidden`, `lit` and `bent` (`[time, value]` keys), the `noise` volume, and the constants and maps of the `crossings`,
`shimmers` and `bend`. `cloakStarts` maps a hull to its bounding sphere and up to eight of its damage locators, in the hull's
units. See `decisions/20261229-287000-a-cloak-eats-the-ship-away-from-a-damage-locator.md`. A volume named `#volume-xyw` in the pipeline keeps those three channels of the texture. See
`decisions/20261229-284000-tank-modules-play-the-engines-impact-looks.md`.

`opaqueParts.<hull>.<faction>` names `turrets/opaque-<hash>.json`: the solid meshes of the hull's child effect files
that its faction shows (`opaqueAreas` of an `EveChildMesh`, drawn with the quad shader). A list of
`{ mesh, set, normal, surface, mounts }`: the mesh (`turrets/<mesh>.hull`, the same format as a turret's) and its
paint in `sets/` as a turret model has them, and `mounts` in the turret mount form (`0`, the moving part it rides,
then the 4×4 matrix of the child in the hull's units). The client draws them as turrets are drawn, painted with the
hull's own materials. A SKIN's look may carry `opaqueParts` like the other per-faction keys. A client from before
this key ignores it. See `decisions/20261215-120000-solid-child-meshes-are-drawn-like-turrets.md`.

`paints` names `paints/index.<hash>.json`: `types` maps a type ID to its CCP SKINs, `[skinId, name, materialSetId]`
sorted by English name (published on Tranquility only, one entry a material set, and only a SKIN whose faction file
the build could read), and `files` maps a material set to `paints/<set>.<hash>.json`. That file is the SKIN's look, every
key optional: `faction` and `colors` (the SOF faction the set names, painted as `factions` is; absent, the type keeps its
own), `materials` (the set's `material1`–`material4`, a surface or `null` a slot, put in that slot on every area and on
the turrets), `pattern` (`layers`: two entries, `null` or `{ mask, modes, source, targets, material }`, the mask a file in
`planes/`, `modes` the u and v projection (0 repeat, 1 clamp, 2 border), `source` the hull slot 0–3 it lays or 4 and 5
for its own `material`, `targets` how much it covers each slot; `hulls`: per hull, a layer's nine numbers or `null`:
two rows of four that turn a hull-space position (its `x` made positive first when the ninth is 1) into the mask's
coordinates), `parts` (per `<hull>__<faction>` of the wearer, the hull's sets with the SKIN's
`resPathInsert` applied, present only when they differ from the type's own), `normals` and `surfaces` for those sets,
`pattern.hullMaterials` (per hull, a layer's own material where it differs from the layer's), and `looks` (per
`<hull>__<faction>` of a wearer whose faction the SKIN replaces: what the SKIN faction changes, each key as the index
keys it for that pair — `decals`, `decalSurfaces`, `planeTints`, `hazeTints`, `glowTints`, `effectSets`, `riderSets`, `spotlights`,
`pointLights`, `pointCones`, `spotLights`, `spotCones`, `smartLights`, `lookLights` — `null` where the SKIN faction has none; a key left out is
the type's own; `{}` changes nothing). Their decal atlases, effect and spotlight files are in `decals/` and
`effects/`. `lookLights` names `effects/look-<hull>.<hash>.json`, which replaces the hull's own lights where the wearer's
visibility groups differ from `primary`: `lamps`, `cones`, `planes` and `glows`, each present only when it changes. The
same key in `skins.json`, by `<hull>__<faction>`, serves a ship whose own faction wears other groups. Fog and flames stay the type's own faction's. A client from before these keys ignores them. See
`decisions/20261214-184500-the-ship-wears-ccps-skins.md` and `decisions/20261214-220000-a-skin-wears-its-factions-logos-and-lights.md`.

`blockedMaterials.<hull>` maps an area type to the bits of the SKIN material slots its areas block (bit 0 is
`material1`): there the SKIN's material does not replace the faction's (Carbon `GetMeshAreaParameter`). Present only
for a hull with a type that blocks one. A client from before the key ignores it.

`pointCones.<hull>.<faction>` is `{ aims, profiles }`, present when a kept light is a lamp with a light
profile. `aims` is four numbers a light, in the order of `pointLights`: the direction the lamp faces in the
hull's space, then the index of its profile in `profiles`, or `0, 0, 0, -1` for a light that shines all
round. `profiles` holds at most 4 curves of 32 numbers: the light profile texture read from straight ahead to
straight behind, evenly in `(1 − cos θ) / 2`. A client that cannot read an aim lights that light all round.
See `decisions/20261214-060000-lamps-light-a-cone-along-their-profile.md`.

`spotCones.<hull>.<faction>` (`spotConesInSiege` in siege, `lampCones` in a rider file) is `{ profiles, of }`,
present when a kept spotlight has a light profile. `profiles` holds at most 32 curves like those of
`pointCones`; `of` is one index into them for each light of `spotLights`, or -1. A client that ignores the key draws the
cone alone. See `decisions/20261230-070000-spotlights-in-effect-files-light-the-hull.md`.
