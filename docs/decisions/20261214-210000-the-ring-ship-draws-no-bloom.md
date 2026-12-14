# Scope decisions — The Ring ship draws no bloom

_Recorded 2026-12-14. Reverts PR #30 (`20261214-113418-the-ring-ship-blooms-with-the-fitting-scenes-chain`)._

- **No bloom, by the owner's choice.** PR #30 ported the fitting scene's "new bloom" chain from `res:/dx9/default/postprocess.black` (Carbon's default). The owner compared before and after on the Megathron, Rifter, Perseverance and Orca and preferred the image without it: clearer, with more hull contrast. The tone curve of `20261210-171719` stays the only post step.
- **Not proven which bloom the game's fitting window runs.** Carbon defaults `g_newBloom = true`; CarbonEngineJS forces the old, much weaker chain. Either way the owner's preference decides here. Do not add bloom, haze or glare passes again without asking.
- **Dynamic exposure and film grain stay out** for the same reason, and because exposure needs `EXT_float_blend`, which many phones lack.
- PR #30's notes are kept in git history (its merge `1ad7d91`), including CCP's chain parameters, should the owner ever want it back.
