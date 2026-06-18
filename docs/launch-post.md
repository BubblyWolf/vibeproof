# Launch post drafts

Adapt for your audience. Keep the tone: "I built this to fix a real pain, sharing to help."

---

## Reddit — r/vibecoding, r/programming, r/devtools (Showoff Saturday)

**[Showoff] vibeproof — catch the moment AI breaks your app, and understand code you didn't write**

Vibe coding has two pains nobody had a clean tool for:
1. **fix-one-break-ten** — the AI fixes one thing and silently breaks ten others.
2. **"it works, I don't know why"** — debugging code you never wrote at 2am.

So I built **vibeproof** (MIT, runs locally, `npx vibeproof`). It builds a **code knowledge graph** of your project and uses it four ways:

- `map` — understand it: interactive graph + risk hotspots (and optional plain-English summaries with your own LLM key)
- `baseline` — snapshot what your app currently does
- `guard` — diff behavior after an AI edit → tells you **exactly what changed + which files depend on the change** (the blast radius). Runs as a pre-commit hook / CI gate.
- `context` — packs only the relevant slice of code within a token budget, so you stop running out of tokens pasting your whole repo into Cursor/Claude.

Real example: change a tax rate, and guard reports `tax: 8 → 10`, that `total` also changed (it calls tax), and that `cart` is in the blast radius — before it bites you.

Try it: `git clone … && cd examples/demo-app && npx vibeproof baseline . && (edit a file) && npx vibeproof guard .`

GitHub: https://github.com/BubblyWolf/vibeproof — feedback very welcome. What should it catch next?

---

## LinkedIn

AI writes most of our code now. The hard part isn't writing it — it's knowing when it quietly breaks something, and understanding code you didn't write.

I open-sourced **vibeproof** to fix exactly that. It builds a knowledge graph of your codebase and:

🛡️ catches "fix-one-break-ten" — after an AI edit, it tells you the exact behavior that changed AND the files that depend on it
🧠 explains code you didn't write — an interactive map + optional plain-English summaries
🪙 packs token-smart context for your AI tool, so you stop hitting the token wall

Runs locally, MIT licensed, one command: `npx vibeproof`.

If you're vibe-coding in production, this is the safety net I wish existed.

🔗 https://github.com/BubblyWolf/vibeproof

---

## Hacker News — Show HN

**Show HN: vibeproof — a behavior safety-net and code-graph for AI-written code**

vibeproof builds a code knowledge graph and uses it to (1) snapshot your app's behavior and tell you exactly what an AI edit changed, with the dependency blast-radius, and (2) pack token-budgeted context for your AI tool. Local, MIT, `npx vibeproof`. Built because "it passes tests but I don't know what it broke" is the real cost of vibe coding.

https://github.com/BubblyWolf/vibeproof

---

## X / Twitter

built **vibeproof** 🛡️ — for code you didn't write but have to ship

• `guard` — tells you exactly what an AI edit broke + the blast radius
• `map` — understand any codebase (graph + risk)
• `context` — token-budgeted packs so you stop running out mid-prompt

local, MIT, `npx vibeproof`

https://github.com/BubblyWolf/vibeproof

---

## Launch checklist

- [ ] Push to GitHub, confirm CI is green
- [ ] Add Topics + upload social preview image
- [ ] Enable Settings → Security → Private vulnerability reporting
- [ ] Pin the repo to your profile
- [ ] Record a short GIF: baseline → break a file → guard catches it
- [ ] Post to r/vibecoding + LinkedIn first; HN/X next
