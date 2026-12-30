# Scope decisions — The Triglavian hull is painted olive, and engines at rest burn at half

_Recorded 2026-12-23._

- **The Triglavian hull material's diffuse is replaced when the skin is loaded (`src/materialFixes.ts`).** The published material has a dark red diffuse (0.0235, 0.0039, 0.0039) over an olive fresnel, and drew every Triglavian hull brown where the game draws olive green. Why the game differs is not known. The fix matches that one material by its values, so the Triglavian factions and `tournament-xvi` get it, and SKINs and every other faction do not. The replacement colour was tuned by eye against the owner's in-game screenshots. It lives in the client because the data can only be rebuilt from CCP's client files.
- **At rest the engines burn at intensity 0.5, not CCP's `alwaysOn` 1.** Replaces the at-rest level in `20261214-150000-engines-draw-the-games-booster-set.md`: the owner found the flames much larger than in the game. Warp stays at intensity 2.
- **Triglavian reds are reddened the same way.** The engine flame came out white, and the core's effect layers came out orange. `materialFixes.ts` replaces those colours by value: the engine colour when the boosters are read, and the core's layer colours in effect files of `triglavian*` factions. Tuned against the owner's in-game recording of a Drekavac.
- **The published glow (4, 1.773, 1.192) is drawn as it is.** The game shows it salmon: the four lamp strips of a Vedmak read (176, 130, 110) in the owner's Show Info recording and (161, 118, 101) here. A replacement red gave (152, 37, 33).
