# Scope decisions — The shoulder leaves dark values alone

_Recorded 2026-12-23._

- **`shoulder` and `unshoulder` return the input below 0.2.** There the curve differs from a straight line by
  less than 0.01 %, and computing it takes `1 - x^4.5` from 1, which 32-bit floats round: a sky channel of 3 to 5
  of 255 came out 0 and one of 6 to 9 came out in steps. On a dark sky that drew black rectangles.
