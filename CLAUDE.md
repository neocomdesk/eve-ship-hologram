# eve-ship-hologram

- How to build the ship files, where the caches live and what a rerun skips: `docs/building.md`. How to host
  them: `docs/hosting.md`. Scope decisions: `docs/decisions/`.
- **Never commit CCP's files** (`out/`, `.cache/`, anything converted from the client).
- **Never host a build made with `--only`.** Its indexes name only those hulls.
- A pipeline change meant to keep the output as it was is proved by building into two empty folders, before
  and after, and comparing a `sha256sum` of every file. CI has no client files and cannot check this.
- A new texture kind in `convert.py` goes through `KINDS`, so it is converted in parallel and skipped when
  unchanged. A string in its manifest entry is taken as an input file and hashed, except `name` and `resPath`.
- `dist/` is committed: run `npm run build` after changing `src/`.
