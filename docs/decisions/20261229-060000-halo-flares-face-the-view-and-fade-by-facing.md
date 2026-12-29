# Halo flares face the view and fade by facing

2026-12-29

`EveChildModifierHalo` is drawn from CCP's own source
([carbonengine/trinity](https://github.com/carbonengine/trinity),
`trinity/Eve/SpaceObject/Children/TransformModifiers/EveChildModifierHalo.cpp`).

- **The maths.** The node's frame keeps its place, takes the camera's three axes, and keeps each axis's length
  times `max(0, dot(to the eye, the frame's third axis))` squared. A quad below it therefore shrinks with that
  factor, and one set off from the node moves in the camera's axes and draws in toward it.
- **What is drawn.** `flarequad` quads below a halo container, and `lensflares/flare.fx` cards that carry the
  modifier. A survey of the client's files found nothing else under it; anything else is left out with a line.
- **Their own list.** They are written as `halos` in an effect entry and a rider entry, not as `flares`, so a
  viewer that does not know them draws what it drew before.
