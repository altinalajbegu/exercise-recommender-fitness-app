# body-muscles library swap attempt (archived from v15-v16)

This folder contains the WIP code from when we attempted to swap the body
map's visual layer to use the `body-muscles` npm package (the vulovix one,
70+ regions, smooth-ish polygons).

## Why archived, not deleted

The mapping work in `muscleRegionMap.ts` is real intellectual capital:
it maps our 27 internal muscles to the library's actual region IDs,
verified against console output from the library's click events.
Recreating it from scratch would take hours.

## Why we reverted

1. The library's polygon style was only marginally better than
   `react-body-highlighter` — not the level-3 anatomical illustration
   quality the inspiration apps use.
2. Custom color application via post-render DOM walk was fighting
   the library's internal rendering — colors stayed red/orange/yellow
   instead of our blue/violet/pink palette.
3. We lost the back-zoom modal feature in the swap.
4. Diminishing returns on body map polish vs. higher-leverage work.

## When to revisit

If/when we want to:
- Pay for a real anatomical SVG asset from a designer/marketplace, OR
- Discover a better-quality CC0 SVG library, OR
- Spend a focused day on body map visuals

Start by reading `muscleRegionMap.ts` for the ID mapping, and
`BodyMap.tsx` for the wrapper pattern (dynamic import, post-render
recolor pass, view toggle).

## What's NOT here

- The `BackZoomView.tsx` — we restored it during the revert because
  the legacy body map still uses it.
- The `body-muscles` npm dependency — removed from package.json.
  Re-add with `npm install body-muscles` if revisiting.
