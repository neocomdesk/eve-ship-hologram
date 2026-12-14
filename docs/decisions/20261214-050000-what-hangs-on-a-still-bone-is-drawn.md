# Scope decisions — What hangs on a still bone is drawn

_Recorded 2026-12-14._

- **An effect, lamp or smart light on a bone that stays at its bind pose is drawn where the file puts it.** Its position is in the ship's space and the bone only moves it away from there; left and right pairs mirror exactly where their bones do not. The build used to leave all of them out.
- **A hull's bone index counts into the mesh's bone list**, as for sprite lights and spotlights, not into the skeleton.
- **What sits on a bone that moves, in the idle loops or any stance, is still left out**, and so is what sits on a bone held away from its bind pose. The first needs the client to move effects; the second is not split from it. 18 hulls lack some effect, 9 some point or haze lamp, and 11 some smart light, where it was 44, 29 and 40. A hull whose named loop or stance clip is not in its file draws nothing on a bone.
- **A hull with no skeleton or no loop has no bone that moves.**
