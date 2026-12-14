# Scope decisions — A hull carries up to 48 decals

_Recorded 2026-12-14._

- **A hull and faction draw up to 48 paint decals, where it was 16.** 33 hull and faction pairs were losing markings; the most any wants is 37.
- **The atlas wraps after 16 rows into another column.** One tall column would pass the largest texture a phone takes. A hull with 16 or fewer has the atlas it had.
- **The boxes are a uniform block.** As plain uniforms, 48 of them would pass the 224 vectors a fragment shader is promised.
- **A client from before this draws no decals on those 33**, since it refuses a list longer than it can hold.
