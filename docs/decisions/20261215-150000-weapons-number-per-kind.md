# Scope decisions — Launchers and bombs number by kind, not by high slot

_Recorded 2026-12-15. Owner report: on a Manticore (`cf6_t2`, 12032) a torpedo launcher and the bomb launcher sat on the wing and top of the hull instead of on the launcher and underside mounts. The hull data is fine: `locator_launcher_` groups 1-3 and `locator_bomb_` group 1 are all in its turret file._

- **Each locator kind counts on its own.** The n-th module drawn on `locator_launcher_` uses launcher group n, the n-th turret uses turret group n, the first bomb launcher uses `locator_bomb_` group 1. Before, every kind used `high slot + 1`, so a launcher in high slot 4 asked for launcher group 5.
- **A module with no model does not take a number.** A cloak or a repairer in high slot 1 no longer pushes the weapons after it up a group.
- **A missing group of a kind the hull has draws nothing.** It used to fall back to the turret group of the same number, which put launchers and the bomb launcher on the wing pods and the top of the hull.
- **A kind the hull has no locators for still falls back to turret group `slot + 1`** (as before, e.g. Eagle `cc2_t2b`).
- **Source:** `locator_<kind>_<n>` is Graphene's fitting group per weapon family (CEJS `wrap/objects/TnySlot.js` `LOCATOR`/`FAMILIES`).
- **No new data.** Same turret files; an older client keeps its own slot numbering.
- **Checked:** Manticore with cloak, 3 torpedo launchers, bomb launcher, from above and below, before vs after; Hound (12034), Purifier (12038), Nemesis (11377) with 3 launchers and a bomb launcher (launchers unchanged, bomb now under the hull).
- **Left out:** per-fit alternatives where the game's own numbering differs from module order (no CCP source found).
