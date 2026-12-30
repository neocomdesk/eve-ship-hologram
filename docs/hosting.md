# Hosting the ship files

The output folder of the build (see [building.md](building.md)) is plain static files. Any static host
works: an S3 or R2 bucket behind a CDN, your own server, or GitHub Pages. Point the viewer's `baseUrl` at
the folder.

The files are CCP's art. Host them for your own application only; never commit them to a repository or offer
them as a download (see [LICENSE.EVE](../LICENSE.EVE)). On GitHub Pages that means deploying the folder as a
Pages artifact from a workflow (`actions/upload-pages-artifact`, `actions/deploy-pages`), never pushing it to a
branch. GitHub Pages already sends `Access-Control-Allow-Origin: *`, but it does not let you set cache
headers (everything gets ten minutes).

## Required headers

**CORS.** The viewer reads every file with `fetch()`, so a host on another origin than your page must send

```
Access-Control-Allow-Origin: https://your-app.example
```

(or `*`). Without it the browser blocks the files and `show()` rejects.

**Content types.** `skins.json` must be served with a JSON content type (`application/json`); the viewer
treats any other type (an HTML error page, say) as "no skins" and draws the bare hulls. Serve `.webp` as
`image/webp` and `.hull` as `application/octet-stream`.

**No `Content-Encoding: gzip` claim on `.hull` files you store pre-compressed.** A `.hull` file is gzip
inside and the viewer unzips it itself. A host that compresses on the fly is fine (the browser undoes its own
layer); a bucket object stored with `Content-Encoding: gzip` metadata on top of the file as built is not.

## Cache headers

| Files                                                                       | Cache-Control                          |
| --------------------------------------------------------------------------- | -------------------------------------- |
| `hulls/`, `normals/`, `sets/`, `decals/`, `planes/`, `effects/`, `occlusion/`, `stances/`, `warps/`, `siege/`, `turrets/`, `modules/`, `paints/` | `public, max-age=31536000, immutable` |
| `ships.json`, `skins.json`                                                  | `public, max-age=300`                  |
| `backdrop/`                                                                 | `public, max-age=86400` (fixed names)  |

The folders hold content-hashed names, so a changed file gets a new name and can be cached forever. The two
indexes keep their names and point at the new files, so a short cache lets a rebuild show up within minutes.
Upload the content-hashed files first and the two indexes last, so a visitor never gets an index that names a
file not yet there.

Example for an S3 bucket with the AWS CLI (CORS is set once on the bucket):

```sh
aws s3 sync out/ s3://your-bucket/ships/ --exclude "*.json" --exclude "backdrop/*" \
  --cache-control "public, max-age=31536000, immutable"
aws s3 sync out/ s3://your-bucket/ships/ --exclude "*" --include "effects/*.json" --include "stances/*.json" --include "warps/*.json" --include "siege/*.json" --include "turrets/*.json" --include "modules/*.json" --include "paints/*.json" \
  --cache-control "public, max-age=31536000, immutable"
aws s3 sync out/backdrop/ s3://your-bucket/ships/backdrop/ --cache-control "public, max-age=86400"
aws s3 cp out/ships.json s3://your-bucket/ships/ships.json --cache-control "public, max-age=300" --content-type application/json
aws s3 cp out/skins.json s3://your-bucket/ships/skins.json --cache-control "public, max-age=300" --content-type application/json
```

`.hull` has no registered type; set `--content-type application/octet-stream` for `hulls/` and `turrets/*.hull` if your tool guesses
something else.

## Offline and service workers

Read CCP's [Content Creation Terms](https://community.eveonline.com/community/content-creation/toolkit/) before
you offer any of these files as an offline download: the ship art is CCP's, and a download is a redistribution.
Caching in a visitor's browser for your own site, as below, is not the same as handing them the files to keep.

The viewer only uses `fetch()`, so a service worker can cache it like any other files:

- cache-first for the content-hashed folders and `backdrop/` (a name never changes content);
- network-first for `ships.json` and `skins.json`, falling back to the cached copy offline.

To let a user download every hull ahead of time (to fly a fit offline), `shipFiles` from
`@neocomdesk/eve-ship-hologram/files` lists `ships.json`, the backdrop and every hull and normal map for a
`ships.json` you have read. It leaves the paint out on purpose: the skins are most of the bytes (the
three-hull test build is 10 MB of `sets/` against 0.5 MB of hulls and normal maps), and a ship without its
skin still shows, as the bare hull. The `/files` entry has none of the viewer's code, so a settings page can
import it without pulling WebGL code into its bundle.

```js
import { shipFiles } from '@neocomdesk/eve-ship-hologram/files';

const baseUrl = 'https://ships.your-app.example/v1/';
const index = await (await fetch(`${baseUrl}ships.json`)).json();
const cache = await caches.open('ships');
await cache.addAll(shipFiles(index, { baseUrl }));
```

The list has the standard body of a strategic cruiser, not the 324 bodies its subsystems make: offline, one that is
not cached is drawn with the standard body.

## Mobile and performance

- The canvas is drawn at twice its CSS width (for a sharp image), at most 2048 pixels square. A small canvas is
  cheap; size it to the space you show it in.
- The viewer keeps drawing every frame only while the ship moves, while a skin fades in or while the idle
  animation runs, and stops while the canvas is scrolled out of view. Pass `compact: true` for a small or
  secondary view to turn the idle animation off, and `animate: false` (for example when the user prefers
  reduced motion) to show the skin at once and keep the ship still.
- Open one viewer at a time where you can: each holds its own WebGL context, and browsers cap how many a page
  may hold (often 16). Abort the `signal` of a viewer you no longer show; that frees its context.
- A big hull is large: a full-detail carrier is 0.5 to 0.6 MB of mesh, and its paint several MB more. Show a
  small placeholder (CCP's image server render, say) until `show()` resolves.
- A phone can lose the WebGL context under memory pressure; `onLost` is called, and you should fall back to the
  placeholder.
