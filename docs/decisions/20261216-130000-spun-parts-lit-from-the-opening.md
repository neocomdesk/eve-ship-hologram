# Scope decisions — Spinning parts are lit from the opening, not from their own turn

_Recorded 2026-12-16. Issue neocomdesk/neocom-desk#7529 (Perseverance opening)._

- **Cause.** A surface on a spinning bone (`bone > 0`) turns its normal with the bone. The key light, the sky lookup for ambient and the baked `open` term (taken at the rest pose) stay fixed, so as the part turns it swings between lit and black.
- **Rule.** For `bone > 0` surfaces the hull shader uses a constant key (`SPUN_SUN`), takes ambient from the key direction instead of the turned normal, and raises `open` to at least `SPUN_OPEN`. Lighting no longer depends on the angle.
- **Effect.** Every hull with spinning parts gets the same lighting; static surfaces are untouched. Peak brightness of a spinning part is lower than before.
- **Not checked.** Windows Chrome (D3D11); hulls other than Perseverance and Mackinaw.
