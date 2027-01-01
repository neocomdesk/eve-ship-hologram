# eve-ship-hologram

EVE Online's ships in 3D in the browser: CCP's own hulls, paint, decals, lights, engine glows, turning parts
and the T3 destroyers' tactical-mode transformations, drawn with raw WebGL 2 against the nebula and grid of
the game's fitting window. The user turns the ship by dragging and zooms with the wheel or two fingers.

![A Dominix in the viewer](docs/screenshot.png)

It is the 3D ship at the centre of [Neocom Desk](https://neocomdesk.com)'s Fitting Ring, split out so any
EVE tool can use it. It has two parts:

- **The viewer** (`src/`, built to `dist/`): a small ESM package with TypeScript types and no runtime
  dependencies. It draws one ship on a `<canvas>`.
- **The pipeline** (`pipeline/`): a Node and Python build that downloads CCP's client files from CCP's public
  resource server (`resources.eveonline.com`) and converts them into the files the viewer draws. You do not
  need the game installed. **This repository ships none of those files.** They are CCP's art: you build your own copy
  and host it yourself.

What it shows: every published type that is a ship, a deployable or a structure, plus cargo, secure, audit
log and freight containers, about 450 types on 390 hulls. A type without a hull in your build, or a browser
without WebGL 2, gets a rejected promise so your page can show its own fallback.

## 1. Install

The package is not on npm. Install it from a tag of this repository:

```sh
npm install github:neocomdesk/eve-ship-hologram#v0.1.24
```

The tag carries the compiled `dist/`, so the install runs no build step and works with `ignore-scripts`.

## 2. Build and host the ship files

You need Node 22.18 or later, [uv](https://docs.astral.sh/uv/), about 6 GB of disk and some time. From a
clone of this repository:

```sh
npm ci
node pipeline/build.mjs --out out
```

Then put the `out/` folder on a static host with CORS for your site's origin, and long cache headers on
everything but `ships.json` and `skins.json`. Rebuild when CCP adds or retextures a ship.

- [docs/building.md](docs/building.md): requirements, options, timings, what the build writes, and what each
  problem line it prints means.
- [docs/hosting.md](docs/hosting.md): headers, cache rules, S3 commands, service workers and offline use,
  mobile performance.

## 3. Show a ship

```js
import { createHologram } from '@neocomdesk/eve-ship-hologram';

const hologram = createHologram({ baseUrl: 'https://ships.your-app.example/v1/' });

const canvas = document.querySelector('canvas');
const controller = new AbortController();
hologram
  .show(canvas, 587, { signal: controller.signal })
  .catch(() => {
    canvas.replaceWith(Object.assign(new Image(), {
      src: 'https://images.evetech.net/types/587/render?size=512',
    }));
  });

// Later, to free the canvas's WebGL context, observers and listeners:
controller.abort();
```

Give the canvas a size with CSS (it is square; the viewer sets its drawing size from its CSS width) and a
dark background while it loads.

Pass `padding` (a fraction of the canvas, such as `0.25`) to `show`, or call `view.setPadding`, to draw the
hull that much smaller while the background still fills the canvas. It is for a frame that covers the edges.

### React

```tsx
import { useEffect, useRef, useState } from 'react';
import { createHologram, type ShipView } from '@neocomdesk/eve-ship-hologram';

const hologram = createHologram({ baseUrl: 'https://ships.your-app.example/v1/' });

export function Ship({ typeId, stance }: { typeId: number; stance?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const view = useRef<ShipView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display: block; width: 100%; height: 100%';
    holder.current!.append(canvas);
    const controller = new AbortController();
    hologram
      .show(canvas, typeId, { signal: controller.signal, stance })
      .then((shown) => (view.current = shown))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      view.current = null;
      canvas.remove();
    };
  }, [typeId]);

  useEffect(() => {
    if (stance) view.current?.setStance(stance);
  }, [stance]);

  if (failed) return <img src={`https://images.evetech.net/types/${typeId}/render?size=512`} alt="" />;
  return <div ref={holder} style={{ width: 400, height: 400 }} />;
}
```

The effect makes a new `<canvas>` for each ship: once a signal aborts, that canvas's WebGL context is gone for
good, and React's development mode runs every effect twice.

## API

### `createHologram({ baseUrl, backdropUrl? })`

Returns a `Hologram` for one hosted build. Create it once and reuse it: it reads `ships.json` and
`skins.json` once (and tries again on the next call after a failure).

- `baseUrl`: the folder with `ships.json`, `skins.json` and the build's other folders.
- `backdropUrl`: the folder with `nebula-0.webp` … `nebula-5.webp` and `grid.webp`. Defaults to
  `${baseUrl}backdrop/`, where the build writes them.

### `hologram.show(canvas, typeId, options?) → Promise<ShipView>`

Draws the type's hull on the canvas and resolves once that bare hull is drawn, which is the signal to reveal
the canvas. The backdrop, paint, lights and effects load after and fade in; the view's methods can be called at
once, and what needs more than the hull is applied when it is ready. Do not wait for anything else before
revealing: `skinsFor` and `hasWarpClip` read `skins.json`, which is large. Call them after `show`, or in the
same tick: `skins.json` is then not asked for until the hull is drawn. If a shader the paint needs cannot be built, `onLost` is called. Rejects when the build has no hull for the type, the browser has no WebGL 2, or a hull
file cannot be loaded. Options:

| Option     | Default   | What it does                                                                                     |
| ---------- | --------- | ------------------------------------------------------------------------------------------------ |
| `signal`   | none      | abort it to stop drawing and free the WebGL context, observers and listeners                      |
| `stance`   | none      | `'defense'`, `'propulsion'` or `'sharpshooter'`: the form of a T3 destroyer; other values do nothing |
| `warp`     | `false`   | start in the warp pose, for a ship that has one (see `hasWarp`)                                  |
| `animate`  | `true`    | fade the skin in and run the idle animation; pass `false` for reduced motion                      |
| `compact`  | `false`   | small view: draws at 1.5x not 2x until `setExpanded(true)`; still animates. It loads no heat-haze (distortion) maps, and no siege look until `siege`, `setSiege(true)` or `setExpanded(true)` asks for it |
| `still`    | `false`   | no idle animation until `setExpanded(true)`; dragging and state changes still move. |
| `glide`    | `true`    | the camera glides in from a wider angle as the ship appears                                       |
| `controls` | the canvas | the element that takes drag, wheel and pinch input; `null` for none                              |
| `onLost`   | none      | called when the browser loses the WebGL context (a phone under memory pressure): show a fallback |
| `particles` | `true`   | draw the ship's fog, flames and particle emitters; `false` skips them and their textures. When frames run slow (see below) the viewer drops the particle emitters first, then the fog and flames; a `compact` view draws half the emitter particles until `setExpanded(true)` |
| `highSlots` | none     | the fit's high slots, in order: a module's type ID, or `null` for an empty slot. Each module with a turret model is drawn on the hull's mounts for that slot (see `setHighSlots`) |
| `subsystems` | none    | a strategic cruiser's four fitted subsystems, as type IDs (core, defensive, offensive, propulsion), in any order. With all four the ship is drawn with the body they make; without them it has its standard body, with next to no high slot modules (see `setSubsystems`) |
| `active`   | none      | the fitted modules that are already running when the ship appears, with no start: a cloaked ship opens cloaked (see `setActive`) |
| `skin`     | `null`    | a CCP SKIN to wear, by its `materialSetId` from `skinsFor`; `null`, or one the type does not have, is the type's own paint |
| `design`   | `null`    | a player-made SKINR design to wear, as ESI returns it (see `setDesign`); it goes before `skin` |
| `emblems`  | none      | `{ allianceId, corporationId }` whose logos the hull's banners show, read from `images.evetech.net`; without an ID that logo is not drawn (see `setEmblems`) |
| `sun`      | `null`    | `{ direction, height }` in degrees: where the sun stands; `null` is the game's fitting scene (see `setSun`) |
| `dirt`     | `null`    | How dirty the hull is, from -2 (just cleaned) to 0.7 (the game's most); `null` is 0, as the fitting window shows it (see `setDirt`) |
| `skinTransition` | `'blocks'` | how `setSkin` replaces one paint with another: see [SKIN transitions](#skin-transitions) |

A view that is not moving draws at 30 frames a second. When idle frames stay slower than 25 a second, the viewer lowers the resolution (to 1.5x, then 1x, remembered for the next ship), then drops particles, and last stops the small view's idle animation. The full view keeps animating.

### SKIN transitions

Both sweep the new paint up the hull over the old one, and both apply only when `animate` is on. The first
reveal from the hologram always uses `'blocks'`.

- `'blocks'` (default): a ragged edge of small blocks with a cyan glow. On a flat hull the blocks can cover most
  of it for a moment.
- `'line'`: a clean glowing line that travels from the hull's lowest point to its highest.

### `ShipView`

- `setStance(stance, animate = options.animate)`: move a T3 destroyer to another tactical mode. Animated, it
  plays CCP's own 6.25 s transformation; a change asked for mid-clip waits for it to end.
- `setWarp(warp, animate = options.animate)`: move the ship's parts to their warp pose (`true`) or back to rest.
  Animated, it plays CCP's own way in or way out; a change asked for mid-clip waits for it to end. Only the
  moving parts change: no warp flames, lights or glows. A T3 destroyer keeps its tactical mode.

- `setSiege(siege, animate = options.animate)`: put a hull into its siege, bastion, triage or industrial core
  pose (`true`) or back. Animated, it plays CCP's own way in and way out, which run for as long as in game
  (up to 52 s for the Rorqual). The pose excludes warp: entering one leaves the other first. The viewer does not
  report that, so a page with both toggles turns its warp one off when it calls `setSiege(true)`, and its siege one
  off when it calls `setWarp(true)`. Weapons, lights and
  engines ride the moving parts where they are bound to them; flames, glows and effect colours do not change.
  `show` takes `siege: true` to start in it. Ignored by a hull without one (see `hasSiege`).
- `setHighSlots(slots)`: draw another fit's high slot modules without loading the hull again. `slots[i]` is the
  type ID in high slot `i` (or `null`); it is drawn on every mount of the hull's group `i + 1`, so a module's slot,
  not its place among the turrets, decides where it sits. Turrets, launchers, mining lasers and other modules
  with a turret model are drawn at rest, painted in the hull's materials, and ride the hull's moving parts,
  tactical modes and warp pose. A module with no model, a slot past the hull's groups, or a build from before
  turrets draws nothing.

- `setSubsystems(subsystems) → Promise<void>`: the fitted subsystem type IDs of a strategic cruiser (Tengu, Proteus,
  Loki, Legion). All four, one for each slot, draw the body they make, as the client does, with its own paint, lights,
  engines, banners and turret mounts; the view, SKIN, logos, modules and modes stay as they are. The body on show stays
  until the next one has loaded, and only the last of several quick calls is drawn; the promise resolves then. With fewer
  than four, a subsystem the build does not know, or a build from before the bodies, the ship has its standard body, which
  is what the client draws too. A body that does not load leaves the one on show.
  The high slot modules are placed on the mounts of the body that is drawn. The standard body has only those of the
  ship's own hull: none on the Tengu, Proteus and Loki, two for the first high slot on the Legion. A build from before the
  bodies draws the standard body for every fit. Other hulls ignore the call.

- `setSun({ direction, height })`: move the sun around the ship, at once; `setSun(null)` puts it back. Degrees:
  `direction` is 0 ahead of the bow, 90 to starboard, 180 astern and 270 to port, and goes round; `height` runs from
  -90 (straight below) to 90 (straight above) and stops there. The exported `DEFAULT_SUN` (about 320 and 33) is where
  the sun rests, for a control's starting values. Call it on every pointer move of a drag: only the last call before a
  frame is drawn. Sunlight, its highlights and the shadows move; the sky's light and reflections come from the
  background, which the ship mirrors.
- `setDirt(level)`: show the hull dirtier or cleaner, at once; `setDirt(null)` puts it back. The levels are the
  game's: `DIRT.cleanest` (-2, just cleaned; the game leaves a third of the grime on), `DIRT.usual` (0, the fitting
  window) and `DIRT.dirtiest` (0.7, where a ship never cleaned ends up). A level beyond them stops at the nearest.
  Loads nothing. A hull without dirt stays as it is (see `hasDirt`).
- `setActive({ slots?, modules?, speeds? }, animate = options.animate)`: the fitted modules that are running now.
  `slots` holds high slot numbers (`0` is the first), `modules` type IDs. Each call replaces the whole set, so
  `setActive({})` stops everything, and a group from `modulesFor` can be passed as it is.
  - A slot with a turret: its turrets follow a point that circles the ship far away, and one of the slot's turrets
    fires at that module's own rate, the one that faces the point best and whose shot does not cross the hull. A
    slot none of whose turrets can bear waits, still tracking. Switched off, a shot under way finishes and the
    turrets settle back over a second.
  - A mining laser, strip miner, ice or gas harvester, tractor beam or salvager works the same way: its beam opens on
    that point, holds for as long as the slot is on, and closes over a second when it is switched off. So does a
    mutadaptive remote armour repairer, which takes six seconds to open and none to close. A vorton projector is a gun
    whose arc jumps to that point at each shot.
  - A module that works on another ship without a turret (remote repairers, shield, capacitor and tracking or sensor
    links, neutralisers, warp disruptors, the other electronic warfare, scanners, an entosis link) sends the game's own
    beam from the edge of the hull to the same point. Two of one type show one beam. Warp, a cloak and
    `animate: false` hide them, and they fade over half a second when switched off.
  - A missile launcher looses its missiles at that point. Each leaves its tube in a flash of its launcher, turns and flies
    there with its flame and smoke, at the speed most missiles of its size have, or at the one `speeds` gives its high slot in metres a second
    (`{ slots: [0], speeds: { 0: 8600 } }`, the pilot's own for the loaded charge), and is gone when it arrives: no explosion is drawn. Missiles
    already flying keep their speed and finish after the launcher is switched off, but a jump to warp takes them
    away; a cloak does not, as in the game.
  - An afterburner or microwarpdrive: the engines burn at full and light the hull around them more.
  - A shield booster lights bands in the ship's shield in its race's colours at the start of each cycle, and a shield
    hardener arcs. A damage control sweeps the hull with its overlay. They
    play through warp and siege. With `animate: false` each shows one still moment.
  - The turrets hold fire in warp and resume after it. They keep firing through a change of SKIN, siege or tactical
    mode, and in a `compact` view. With `animate: false` in `show` they aim but do not fire.
  - A command burst sends its sphere out from the ship at the start of each cycle (a minute, for most), in the colours
    of its kind. The viewer shows it at three times the ship's radius, not at its true range. Warp hides it.
  - A cloak eats the ship away from one spot in six seconds, and leaves the shimmer its own pilot sees. Switched off, it
    plays back. While it runs, the turrets hold fire and the lights, engines and other modules' effects go dark; whatever
    else is on comes back with the ship. A `compact` view leaves out the bent background.
  - A module's files are loaded the first time it is switched on. Modules the viewer cannot draw are ignored, armour
    and hull repairers among them, as the game shows those only where the ship is damaged, and armour hardeners, whose
    glint is too faint to see.

- `setEmblems(emblems)`: show other logos on the hull's banners, or `null` for none. Each banner also lights the
  hull around it in its logo's average colour. A logo that cannot be loaded is left out.

- `setSkin(materialSetId)`: wear another of the type's CCP SKINs (see `skinsFor`), or `null` for its own paint.
  The new paint loads, then fades in as the first did (`animate: false`: at once). A call before the last one has
  loaded replaces it. A SKIN changes the hull's paint: its faction's colours and materials, the set's material
  overrides, its pattern and its texture variant. Decals and logos, effects, point and smart lights and fog stay
  the type's own.

- `setDesign(design, animate?)`: wear a player-made SKINR design, or `null` for the type's own paint. Pass the answer of
  ESI's public `GET /cosmetics/skinr/{skinr_id}` as it came; `ship_type_id` in it names the hull to show it on. It
  replaces the paint with the same transition as `setSkin`; `animate: false` puts it on at once. The viewer
  checks every field it reads: a malformed design, or one for another hull, leaves the type's own paint, and a
  material or pattern the build does not know is left out. The first design loads `paints/designs.<hash>.json`, and
  each its one or two pattern masks; a page that shows none loads neither.
  Resolves to what became of it, or `null` when a later call replaced it or the design is `null`:
  - `{ result: 'drawn' }`
  - `{ result: 'partial', missing }`: drawn without some of it. `missing` holds `unknown-material` or
    `unknown-pattern` (newer than the build) or `mask-unavailable` (a pattern's mask did not load).
  - `{ result: 'refused', reason }`: the ship wears the type's own paint. `malformed`; `other-hull`;
    `hull-takes-no-design`; `no-designs` (the build has no design file); `unavailable` (a file did not load, so trying
    again may help; when it was one of the ship's own files, the ship keeps what it wore before); `hull-unpainted`
    (the build has no paint for the hull).

- `designReport()`: the same answer for the design worn now, once it is on, for one given to `show`; `null`
  without a design.

### `hologram.skinsFor(typeId) → Promise<SkinChoice[]>`

The type's CCP SKINs, sorted by name: `{ skinId, name, materialSetId }` (`name` in English). Empty for a type with
none, or a build from before SKINs. Pass `materialSetId` to `show(..., { skin })` or `setSkin`; it is what stays
the same between builds, so keep that to remember a choice. SKINR player designs are not listed: see `setDesign`.

### `hologram.modulesFor(typeId, { highSlots?, modules?, subsystems? }) → Promise<ModuleGroup[]>`

What this ship and fit can show running: one `{ kind, slots, modules }` for each kind (`'guns'`, `'mining'`,
`'tractorBeam'`, `'salvager'`, `'missiles'`, `'remoteRepair'`, `'capacitor'`, `'electronicWarfare'`, `'remoteBooster'`,
`'scanner'`, `'entosis'`, `'propulsion'`, `'shieldBooster'`, `'shieldHardener'`, `'damageControl'`, `'commandBurst'`, `'cloak'`), and none for a kind it cannot show, so a
page offers only the controls that do something. Pass the
fit's high slots as in `highSlots`, a strategic cruiser's `subsystems` as in `show`, and every fitted type ID as `modules`. Give a group to `setActive` to run it; to
run two, join their lists. Empty with a build that predates it. It loads no weapon or module files.

### `hologram.hasSiege(typeId) → Promise<boolean>`

Whether the build has a siege pose or a siege look for the type's hull. False with a build that predates both.

### `hologram.hasDirt(typeId) → Promise<boolean>`

Whether the type's hull has a dirt map, so that `setDirt` changes it. Every ship has one; of the types the build can
draw, only the mobile warp disruptors have none.

### `hologram.logosFor(typeId) → Promise<{ corporation, alliance }>`

Which of the two logos the type's hull has a banner for, each `true` or `false`, so that a page offers only the logos
`setEmblems` can show. To show one without the other, leave the other's ID out of `emblems`. Both are false with a
build that predates banners. It loads no logo.

### `hologram.hasWarp(typeId) → Promise<boolean>`

Whether the build has a warp pose for the type's hull: only hulls whose parts sit somewhere else in warp. Use it to
show a warp control only where it does something. False with a build that predates warp poses.

### `hologram.hasShip(typeId) → Promise<boolean>`

Whether the build has a hull for the type, without drawing anything.

### `shipFiles(index, { baseUrl, backdropUrl? })` from `@neocomdesk/eve-ship-hologram/files`

Every URL of the hulls, their normal maps, the backdrop and `ships.json`, for a `ships.json` you have read:
for a service worker or an offline download. See [docs/hosting.md](docs/hosting.md).

## What happens when a file is missing

Each layer degrades on its own:

| Missing                                                    | What the viewer does                                           |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| `ships.json`, the type's hull, a normal map or the grid    | `show()` rejects: show your fallback                           |
| the nebula (the backdrop's six faces)                      | the ship without its backdrop, and without its reflections     |
| `skins.json`, or the type is not in it                      | the bare hull, in the hologram look, with no idle pose         |
| a paint set (`sets/<set>.<hash>.webp`)                       | the whole skin is skipped: the bare hull                       |
| a surface, normal, decal, plane, effect or recess-shading file | that piece is left out; the rest of the skin is drawn        |
| the turret index, a hull's mounts, or a turret's mesh or paint | those turrets are left out                                   |
| a gun's firing file or one of its textures                   | the turret stays at rest when its slot is switched on          |
| a strategic cruiser's body (`bodies/`, or its hull)          | the ship's standard body, or the body already on show          |
| the SKIN index or a SKIN's file (`paints/`)                 | `skinsFor` is empty, or the type wears its own paint           |
| a SKIN's pattern mask                                        | the SKIN without that pattern layer                            |
| the design file (`paints/designs.<hash>.json`)                | a SKINR design is not worn: the type's own paint               |
| a SKINR design's pattern mask                                | the design without that pattern and the one laid after it      |
| a hull and skin from different builds                       | the skin is skipped (part counts differ) or painted in one material |
| the WebGL context, later                                    | `onLost` is called                                             |

## Develop

```sh
npm ci
npm test            # vitest: the viewer and the pipeline (needs uv)
npm run typecheck
npm run build       # compiles src/ to dist/; commit dist/ with the change
```

CI fails when `dist/` does not match `src/`. The pipeline's design decisions, copied from Neocom Desk, are in
[docs/decisions/](docs/decisions/).

## Licence and credits

- The code is MIT ([LICENSE](LICENSE)), © 2026 Shawn Dibble. The repository as a whole is MIT AND BSL-1.0:
  `pipeline/vendor/oodle1.mjs` carries its own Boost Software License notice (see below). The npm package
  (`dist/`, `LICENSE`, `LICENSE.EVE`) contains none of the vendored files and is MIT.
- EVE Online and everything the pipeline converts from it belong to CCP hf. The ship art (hulls, textures,
  decals, effects, and the backdrop) is covered by CCP's
  [Content Creation Terms](https://community.eveonline.com/community/content-creation/toolkit/); the data and
  API side (the static data export and ESI) is covered by CCP's
  [EVE Developer License Agreement](https://developers.eveonline.com/license-agreement). Never commit or
  redistribute the built ship files; each developer builds their own. Read the Content Creation Terms before
  you offer any of the files as an offline download. See [LICENSE.EVE](LICENSE.EVE).
- The client file unpackers (`pipeline/vendor/bitknit2.mjs`, `oodle1.mjs`), the BC6H decoder and the
  backdrop readers are from [EVEShipFit/hologram](https://github.com/EVEShipFit/hologram) (MIT), whose viewer
  this one started from. See `pipeline/vendor/LICENSE` and `pipeline/vendor/LICENSE.bc6h`.
  - `oodle1.mjs` unpacks Granny's Oodle1 after `gr2_decompress` of
    [Arbos/nwn2mdk](https://github.com/Arbos/nwn2mdk), itself derived from the Granny decoder of
    [berenm/xoreos-tools](https://github.com/berenm/xoreos-tools), and keeps their Boost Software License 1.0
    notice at the top of the file.
  - `bitknit2.mjs` follows the format description in
    [carbonenginejs/runtime](https://github.com/carbonenginejs/runtime) (`docs/resource/formats/bitknit2.md`, MIT).
  - `bc6h.mjs` keeps the tables of [iOrange/bcdec](https://github.com/iOrange/bcdec) (MIT or Unlicense).
