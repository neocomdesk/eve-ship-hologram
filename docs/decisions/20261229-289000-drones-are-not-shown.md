# Scope decisions — Drones are not shown

_Recorded 2026-12-30._

- **`modulesFor` has no drone kind.** Drones and fighters are ships of their own to the game: 248 published types on 81
  graphics, each with its own hull, materials, engines and turret.
- **The game's files have no flight to copy.** Launch, orbit and attack paths are ball positions that the server sends, so
  any path the viewer drew would be made up. A missile's flight, in contrast, is in its file and in the engine.
- **The cost is high.** The build would read the drone categories as hulls, and one scene would have to draw five to ten
  more ships.
- **What a later version could do** without inventing anything is show a drone as a ship of its own, once its hull is built.
