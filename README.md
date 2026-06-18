# 🛡️ vibeproof

> **Understand your vibe-coded app — and get told the moment AI breaks it.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![CI](https://github.com/BubblyWolf/vibeproof/actions/workflows/ci.yml/badge.svg)](https://github.com/BubblyWolf/vibeproof/actions)
[![Node](https://img.shields.io/badge/node-%3E%3D18-3fb950.svg)](https://nodejs.org/)
[![vibeproofed](https://img.shields.io/badge/%F0%9F%9B%A1%EF%B8%8F-vibeproofed-3fb950)](https://github.com/BubblyWolf/vibeproof)

---

## ⚡ The problem

AI writes most code now — and it breaks in two ways nobody has a good tool for:

1. **"Fix-one-break-ten."** The AI fixes one thing and silently breaks ten others. It's the #1 complaint of AI coding, and it's caused real production disasters.
2. **"It works, I don't know why."** At 2am you're debugging code you never wrote and never understood.

`vibeproof` builds a **code knowledge graph** of your project and uses it to solve both — locally, free, no account.

```bash
npx vibeproof init       # set up config + a pre-commit guard hook
npx vibeproof map        # understand it   (graph + risk hotspots)
npx vibeproof baseline   # capture what it currently does
npx vibeproof guard      # tell me exactly what an AI change broke
npx vibeproof context "checkout flow" --budget 8000   # token-smart context for your AI
```

---

## 🧠 One graph, four powers

| Command | What it does | The pain it kills |
|---------|--------------|-------------------|
| **`map`** | Builds a knowledge graph → an interactive understanding map with risk hotspots | "I don't understand my own code" |
| **`baseline`** | Snapshots what your app currently does (HTTP + function outputs) | — |
| **`guard`** | Diffs behavior vs. baseline → exactly what changed **+ the graph blast-radius** | **"fix-one-break-ten"** |
| **`context`** | Extracts only the relevant slice of code within a token budget | **"ran out of tokens mid-project"** |

`map` prints a terminal dashboard and a Markdown report that scale to projects of any size:

```
🛡️  vibeproof — code map
────────────────────────────────────────────────
1205 files · 16202 functions
Risk: 133 high · 370 medium · 702 low

⚠️  Top risk files (your refactor/test priorities):
  [HIGH] src/actions/attendance.ts  — Large file (2534 lines)
  [HIGH] src/actions/co-po-attainment.ts  — Large file (1512 lines)
  ...
```

For small, well-connected codebases it also writes an interactive HTML graph (use `--graph` to force it on bigger ones):

![vibeproof code map](docs/code-map.png)

---

## 🎯 See it catch a regression (real output)

From the [demo app](examples/demo-app/): capture a baseline, change a tax rate (as an AI might), then run `guard`:

```
Behavior changes detected:
~ src/pricing.mjs:tax#0
    8 -> 10
~ src/pricing.mjs:total#0
    19.44 -> 19.8

Changed files:
  src/pricing.mjs

Potentially affected (depend on the above):
  src/cart.mjs            <- blast radius: cart depends on pricing

2 change(s), 1 unchanged.   (exit code 1 -> CI fails)
```

One change to `tax` cascaded into `total`, and `vibeproof` flagged that `cart` could be affected — **before** it bit you. Try it yourself in [`examples/demo-app/`](examples/demo-app/).

---

## 🚀 Quickstart

**Requires:** Node.js ≥ 18.

```bash
# In your project
npx vibeproof init          # writes vibeproof.config.json + installs a pre-commit hook
npx vibeproof baseline      # capture current behavior (configure what to capture in the config)
git add .vibeproof/baseline.json && git commit -m "chore: vibeproof baseline"
```

Now every commit runs `guard` automatically. If an AI edit changes behavior, the commit is blocked until you confirm (re-baseline) or fix it.

Open the visual map any time:

```bash
npx vibeproof map           # writes .vibeproof/map.html — open it in a browser
```

---

## 🔍 Understand a codebase you didn't write

```bash
npx vibeproof map --explain     # optional: plain-English summaries (bring your own LLM key)
```

`map` alone gives you the graph, risk hotspots (big / complex / untested / highly-depended-on files), routes, and dependencies — all from static analysis, no API needed. Add `--explain` with any OpenAI- or Anthropic-compatible endpoint for one-line summaries of every file (incremental: only changed files are re-summarized, so it stays cheap).

```bash
export VIBEPROOF_LLM_BASE_URL="https://api.your-llm.com"
export VIBEPROOF_LLM_API_KEY="sk-..."
export VIBEPROOF_LLM_MODEL="your-model"
export VIBEPROOF_LLM_FORMAT="openai"   # or "anthropic"
```

---

## 🪙 Stop running out of tokens

```bash
npx vibeproof context "the auth flow" --budget 8000
```

Instead of pasting your whole repo into Cursor/Claude (and hitting the token wall), `context` walks the graph, grabs **only the relevant slice** — the matching files plus what they depend on — and emits a compact, budget-bounded context pack to paste. Your AI gets exactly what it needs, nothing it doesn't.

---

## 🗺️ Repo layout

```
vibeproof/
├── src/
│   ├── cli.ts            # the CLI (commander)
│   ├── graph/            # the code knowledge graph engine (parse, build, risk)
│   ├── report/           # map renderers (interactive HTML + Markdown)
│   ├── baseline/         # behavior capture (http + functions, redaction)
│   ├── guard/            # behavior diff + graph blast-radius
│   ├── context/          # token-budgeted context packs
│   ├── explain/          # optional LLM summaries (BYO key)
│   └── commands/         # init / map / baseline / guard / context
├── examples/
│   ├── demo-app/         # a tiny app to try the full flow
│   └── github-workflow.yml
└── docs/                 # walkthrough, launch, code-map image
```

Export the graph for your own tools (Neo4j, Obsidian, graph viewers): `npx vibeproof map --export graph.json`.

---

## 🤝 Contributing

Issues, ideas, and PRs welcome — this is a project for the vibe-coding community. See [CONTRIBUTING.md](CONTRIBUTING.md). All contributions run through CI (lint, typecheck, tests).

## 📄 License

MIT © 2026 [Chitranjan Jegadeesan](https://github.com/BubblyWolf)

---

*If `vibeproof` saves you from a 2am "what broke?" — give it a ⭐ and tell me what it caught.*
