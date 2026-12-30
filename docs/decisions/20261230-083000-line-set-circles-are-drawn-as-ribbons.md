# Scope decisions — Line set circles are drawn as ribbons

_Recorded 2026-12-30. Replaces "`EveChildLineSet` stays undrawn" of
`20261229-130000-particle-emitters-are-drawn-from-the-engines-source.md`._

Read from `EveChildLineSet`, `EveCircle` and `EveCurveLineSet` (`carbonengine/trinity`) and `lines3d.fx`.

- **A circle is written as its two spokes, its middle, its number of segments, its width in pixels and its colour,**
  under the new key `lines` of an effect set, which a released viewer ignores. The viewer makes the points.
- **The ribbon is as wide in pixels as the file says at 1080 lines, and thinner on a smaller canvas,** so a small view
  is not covered by it.
- **The brightness is the one of a close camera.** The game fades the lines between 380 m and 2500 m.
- **Drawn on** the Vexor, Guardian-Vexor and Vexor Navy Issue, the Ishtar and the Celestis, whose lines are 3 to 5
  pixels wide.
- **Not drawn:** the Arazu, Lachesis and Tholos, whose lines are 0 pixels wide, and lines one pixel wide, those of the
  Salvation (drawn, they changed 43 pixels of 2.3 million) and the Metenox Moon Drill.
- **The gradient is stored as floats.** `eightBit` packs it before `convert.py`, whose cache is keyed by its own source
  and would otherwise be made again for every texture. A texture brighter than white is stored against its peak, as the
  beams expect (the miners' `v_leftweighted_01d.dds` reaches 4.917): refusing it left every mining laser without a beam.
