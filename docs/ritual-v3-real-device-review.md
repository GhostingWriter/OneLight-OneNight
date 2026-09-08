# Ritual V3 real-device review — round 2

This note records the changes made after comparing the six real-device screenshots against the approved six-frame V3 design direction.

## Problems found

- OPENING/PICK lighter scale was too large and the props appeared to float.
- STRIKE centered a guessed anchor near the chimney instead of the real flint wheel.
- Scan GLBs had no visible wheel motion, so the swipe felt like an invisible button.
- LIGHT flame was oversized and the cigarette was not foreshortened enough.
- SMOKE cigarette was too large, the ember looked like stacked glowing blocks, and the ribbon smoke read as a thick grey cable.
- The storyboard labels (`01 OPENING`, `02 PICK`, etc.) should never have shipped as production UI.
- STUB was undiscoverable because the ashtray only appeared after the user already knew the hidden downward gesture.

## Fixes in this branch

- Use a dedicated rainy-night photographic plate generated from the approved art direction as the WXML background; WebGL is transparent above it. The plate contains only rain, warm city bokeh and wet surface — no cigarette, lighter, flame or UI.
- Add subtle contact shadow and warm wet-surface reflection cues beneath the lighter.
- Recalibrate per-model wheel/wick anchors, especially the brass scan used in the real-device review.
- Add a STRIKE-only visual wheel proxy for one-piece scan GLBs so an upward swipe visibly turns a wheel before sparks/fire.
- Retune all six shots with more negative space and smaller prop scales.
- Increase LIGHT cigarette depth rotation and reduce flame size substantially.
- Make flame-to-ember contact depend on the projected 3D cigarette tip, not finger position alone.
- Reduce SMOKE cigarette scale and make end-drag less sensitive so normal handling cannot destroy the composition.
- Reduce ember geometry/emission so the lit tip reads as a small irregular coal rather than a red game asset.
- Replace the thick S-shaped smoke ribbon with a thinner, slower ribbon plus sparse soft volume puffs.
- Remove production storyboard labels; keep only transient gesture hints.
- Add a delayed `向下放下` affordance in SMOKE and a help fallback for ending the cigarette.
- Keep the cigarette pack/home assets from `master` unchanged.

## Acceptance focus for the next device pass

1. OPENING props should sit in the photographic scene rather than float over black.
2. PICK lighter should feel like a complete object, not fill the lower half of the screen.
3. STRIKE must visually center the real wheel and show wheel movement during the swipe.
4. LIGHT should read as `short foreshortened cigarette → small flame → lighter`, with the contact point owning the center.
5. SMOKE should have a stable ember left-of-center, a lighter-free composition, and thin soft smoke.
6. After a few seconds in SMOKE, `向下放下` should make the ending gesture discoverable; dragging down reveals the ashtray and holding extinguishes it.
