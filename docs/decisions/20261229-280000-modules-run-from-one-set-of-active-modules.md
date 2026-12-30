# Scope decisions — Modules run from one set of active modules

_Recorded 2026-12-29._

- **One call says what runs.** `setActive({ highSlots, modules })` replaces the whole set; there is no start and stop
  per module. High slots are slots, not type IDs, because a ship can run two of four equal guns; everything else is a
  type ID. A kind added later (shields, repairers, mining, missiles) is a new `kind` from `modulesFor`, run by the same call.
- **`modulesFor` names the kinds this ship and fit can show,** so a page shows a control only where it does something:
  `guns` when a slot's gun has a mount on the hull and a firing file, `propulsion` when an afterburner or
  microwarpdrive is fitted.
- **One shared target.** An invisible point circles the ship (`src/target.ts`); everything that needs a target uses it.
  The owner chose the orbit. Its size and speed are ours: level with the ship, 24 times the hull's radius and at least
  5 km out, once round in 120 s, starting ahead and to the side the camera opens on.
- **Nothing loads until it is switched on.** The turret index only names a gun's firing file; the file, its textures
  and its shader come with the first `setActive` that names its slot.
- **Modules run on a clock of drawn frames,** in steps of at most 0.1 s. A hidden tab or a ship scrolled away stops
  it, so guns do not catch up afterwards. With `animate: false` turrets aim at once and never fire.
- **Warp.** The guns stand down in warp and until the turrets have unfolded again (the game does not let a packed
  turret fire); what is active is kept and resumes.
- **Files for older viewers are unchanged:** new keys `weapon` and `modules` in the turret index, and new files.
