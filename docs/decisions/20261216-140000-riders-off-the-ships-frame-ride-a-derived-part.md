# Scope decisions — Riders placed off the ship's frame ride a derived part

_Recorded 2026-12-16. Part of neocom-desk #7510 (library fix). Follows `20261215-100000-warp-states-only-when-the-warp-pose-is-kept.md` ("Left out", the six off-frame hulls) and `20261215-020000-lights-on-parts-that-move-only-in-warp-ride-them.md`._

- **Cause.** `EveChildModifierAttachToBone` composes `bone × (local × parent)`, so a bone moves a node in the node's
  own frame. A rider rides the ship-space motion `B` of its bone's part, which is exact only when the node's world
  frame `F` is the identity. On `cc1_t2a`, `orecs2_t1`, `tgf01_t1`, `tgc01_t1`, `tgde01_t1` and `uwc01_t1` it is
  not, and the motion in ship space is `F⁻¹ B F`. `rideOf` left those riders out.
- **Fix.** For each rider whose frame is not the identity, the build adds a derived part: a row of `moves` (and of
  `stances` and `warps` where the original part has one) whose motion is `F⁻¹ B F` at every key, and binds the rider
  to its number. One derived part is made for each distinct (part, `F`) pair. A rider on the ship's frame keeps the
  part it had; the viewer, its shaders and `src/pose.ts` are untouched, so an older viewer ignores the extra rows
  and draws what it drew.
- **How the rows are made.** `pipeline/lib/hologramDerived.mjs` reads the part's row back (pivot, duration, turn and
  shift keys), samples it at every step, conjugates each sample by `F`, and fits keys again with the same
  `keyedTrack` fit the originals use, about the pivot `F` carries the original pivot to. A carried turn
  (`carries`) takes the axis `F` carries it to, backwards when `F` mirrors. Rows are derived in the build's main
  process, after the three rider readers have run, because only they know which frames are asked for; the worker
  returns the stance and warp rows, and the main process writes their files (same bytes, same names, for a hull
  that derives nothing).
- **A derived part is refused, and the rider left out as before, when** `F` is not a turn, a mirror and one even
  scale (a stretch or shear would make the motion non-rigid), when the part is not in `moves`, when the node's
  parent already rode a part (two parts at once, as before), or when the hull would pass the 64 parts the viewer
  reads.
- **Parts the readers ask for and then drop stay in the files.** A rider is asked for before its light or effect is
  kept or dropped for another reason (an unread driver, too faint, a spot light), so a hull can carry a derived row
  no rider uses. `cc1_t2a`, `tgde01_t1` and `uwc01_t1` do: their rider files are byte-identical to before.
- **Data.** No new key or file kind. `moves`, `stances`, `warps` of the six hulls gain rows; `riders-<hull>` files
  of hulls that gain riders change. Nothing else changes (the build before and after was compared file by file on
  the six and on `mf4_t1`, `cc3_t1`, `gb1_t1`).
- **Left out:** a light's or smart-light locator's own `boneIndex` on an off-frame node (`lightPart`, `placements`:
  they still give "a light on a moving part"), `cca1_t1` smart lights on bones, planes on warp-only bones, riders
  past the 64-light cap. The viewer reads `riderSets` for the type's own faction only, so rider sets keyed by a
  skin's look faction (`tgf01_t1__triglavianalien`, `orecs2_t1__mining2021`) are not drawn; that is not changed here.
