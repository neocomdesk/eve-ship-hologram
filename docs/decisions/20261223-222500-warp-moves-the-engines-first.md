# Scope decisions — Warp changes the engines first, then the hull

_Recorded 2026-12-23. Follows `20261214-000000`'s warp clips._

- **Entering and leaving warp, the engines change over 1.5 s, and only then do the hull, its lights, effects,
  fog and turrets.** The order is Shawn's, from the game. The 1.5 s is an estimate: in the game the engines
  follow the ship's speed, which the viewer does not have.
- **Leaving warp still plays CCP's `Warp2Normal` clip.** It ends where `Normal2Warp` began, but on some hulls
  it does not retrace the same path, so it is not a strict mirror.
