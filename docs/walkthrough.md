# 🎓 Walkthrough — try vibeproof in 5 minutes

Every output below is from a real run on the bundled [demo app](../examples/demo-app/). You'll see the same.

> **Prereqs:** Node.js ≥ 18. No install needed — `npx` runs vibeproof on demand.

---

## Step 0 — get the demo app

```bash
git clone https://github.com/BubblyWolf/vibeproof.git
cd vibeproof/examples/demo-app
```

It's a tiny pricing/cart app: `src/pricing.mjs` (subtotal, discount, tax, total) and `src/cart.mjs` (which **imports** pricing). That dependency is what makes the blast-radius interesting.

---

## Step 1 — understand it (`map`)

```bash
npx vibeproof map .
```

vibeproof parses the code into a **knowledge graph** and writes `.vibeproof/map.html`. Open it in a browser: you'll see every file as a node (sized by lines, colored by risk), connected by import edges, with a **risk-hotspots** panel. That's your codebase, at a glance.

> 💡 **Learn:** the graph isn't decoration — `guard` and `context` both run on it.

---

## Step 2 — capture what it does (`baseline`)

```bash
npx vibeproof baseline .
```

```
Captured 3 snapshot(s): 0 HTTP, 3 function(s)
```

vibeproof called the functions listed in `vibeproof.config.json` and recorded their outputs (e.g. `tax(100) = 8`, `total([...], "SAVE10") = 19.44`) into `.vibeproof/baseline.json`. This is the "ground truth" of how your app behaves right now.

> 💡 **Learn:** volatile fields (timestamps, ids) can be stripped via the config's `ignore` list, so re-runs don't show false diffs.

---

## Step 3 — break something (like an AI would)

Open `src/pricing.mjs` and change the tax rate:

```js
export function tax(amount, rate = 0.08) {   // change 0.08 → 0.10
```

A one-line "improvement" — exactly the kind of edit an AI assistant makes.

---

## Step 4 — catch it (`guard`)

```bash
npx vibeproof guard .
```

```
Behavior changes detected:
~ src/pricing.mjs:tax#0
    8 -> 10
~ src/pricing.mjs:total#0
    19.44 -> 19.8

Changed files:
  src/pricing.mjs

Potentially affected (depend on the above):
  src/cart.mjs

2 change(s), 1 unchanged.
```

**Look what it caught:**
- `tax` changed (`8 → 10`) — the edit you made.
- `total` *also* changed (`19.44 → 19.8`) — because `total` calls `tax`. **This is the cascade you didn't see.**
- `subtotal` is unchanged (it doesn't use tax) — no false alarm.
- `cart.mjs` is in the **blast radius** — it imports pricing, so it could be affected too.

`guard` exits non-zero, so in CI or a pre-commit hook this **blocks the change** until you confirm or fix it. That's the cure for "fix-one-break-ten."

> 💡 **Learn:** if the change was intentional, re-run `npx vibeproof baseline .` to accept the new behavior as the truth.

---

## Step 5 — feed your AI exactly what it needs (`context`)

```bash
npx vibeproof context "pricing" --budget 2000
```

vibeproof finds the pricing-related files plus their dependencies and prints a compact, **token-budgeted** context pack. Paste it into Cursor/Claude instead of your whole repo — no more "ran out of tokens mid-project."

---

## Step 6 — wire it into your workflow

```bash
cd your-real-project
npx vibeproof init
```

This drops a starter config and installs a git **pre-commit hook** that runs `guard` automatically. Commit your baseline, and from then on every AI edit that changes behavior gets caught at commit time.

---

Found this useful? ⭐ the repo and tell me what it caught for you.
