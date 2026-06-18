# vibeproof demo app

A tiny pricing/cart app to try the full **vibeproof** flow: map → baseline → break something → guard.

## Quick start

From this folder, run:

```bash
# 1. Build the module graph
npx vibeproof map .

# 2. Capture baseline outputs
npx vibeproof baseline .

# 3. Simulate an AI edit — change the default tax rate in src/pricing.mjs
#    e.g., change `rate = 0.08` to `rate = 0.09`
#    (or any other change to pricing logic)

# 4. Guard catches the drift
npx vibeproof guard .
```

## What you'll see

- `map` discovers `src/pricing.mjs` and `src/cart.mjs`, plus the dependency between them.
- `baseline` runs the configured cases and stores the outputs.
- After your edit, `guard` reports:
  - The exact changed return values from `pricing.mjs`.
  - That `cart.mjs` is in the **blast radius** (it depends on `pricing.mjs`).

## Bonus: context packs

To grab a focused context pack for AI-assisted fixes:

```bash
npx vibeproof context "pricing" --budget 2000
```

Happy vibeproofing! 🛡️