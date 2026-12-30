# Scope decisions — Turrets aim and fire as the game has them

_Recorded 2026-12-29. Read from Trinity's source (`EveTurretSet`, `EveTurretAiming`, `EveTurretFiringFX`, `EveStretch2`)
and the client's `turretSet.py`._

- **Aiming** turns the `Sys_` bones as the engine does: yaw and counter yaw, barrel pitch and pitch arms with the turret
  file's factors, offsets and ranges, and height. Tracking fades in and out over 1 s. The rig keeps its bones
  because the bones turn inside the `Active` and `Fire` clips; the still turret keeps its lighter pose file.
- **Which turret fires.** A slot's turrets are one turret set, and the game fires only the one whose up axis faces the
  target most. The rest only track. The muzzle order (`maxCyclingFirePos`, `cyclingFireGroupCount`), the random delay
  of up to 0.6 s and the `Fire` clips are the file's.
- **Ours: a shot never crosses the hull.** The game fires through it. The owner asked for turrets that can bear, so a
  turret is passed over when the target is more than 3 degrees outside its pitch range (the game only clamps it) or
  when the hull is between its muzzle and the target, now or while the shot lasts; the next turret of the slot is
  tried, and a slot with none waits half a second.
- **The rate of fire is the module's own** (dogma attribute 51), with no skills, hull bonus or charge.
- **Stopping.** A shot under way finishes and the turret then settles. The precursor beam, which loops, ends at once. In
  the game the server ends either.
- **The precursor beam** runs until it is switched off, and looks for a better turret every 2 s, as the game does.
- **Four Jove turrets do not fire:** their effects use other shaders.
