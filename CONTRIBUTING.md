# Contributing to vibeproof

Thanks for your interest! vibeproof is a community tool for people who build with AI. Issues, ideas, and PRs are all welcome — beginners included.

## Development setup

```bash
git clone https://github.com/BubblyWolf/vibeproof.git
cd vibeproof
npm install
npm run build      # compile TypeScript to dist/
npm test           # run the vitest suite
npm run typecheck  # type-only check
```

Run the CLI locally during development:

```bash
npm run dev -- map .        # tsx runs src/cli.ts directly
# or, after building:
node dist/cli.js map .
```

## What runs on every PR

CI checks must pass:
- `npm run typecheck` — strict TypeScript
- `npm test` — the vitest suite
- `npm run build` — compiles cleanly

Please add or update tests for any behavior you change.

## Pull requests

- Keep PRs focused — one concern at a time.
- Use clear, conventional commit messages (e.g. `fix(guard): ...`, `feat(context): ...`).
- Describe what you changed and why; link any related issue.

## Ideas we'd love help with

- More language parsers (Python, Go) for the graph engine
- A real tokenizer for `context` (currently a char/4 heuristic)
- Richer HTTP capture (auth flows, multi-step)
- Better call-graph resolution

## Code of conduct

By participating you agree to our [Code of Conduct](CODE_OF_CONDUCT.md). Be kind.
