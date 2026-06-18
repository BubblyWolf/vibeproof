# vibeproof Examples

## GitHub Actions Workflow

Copy [`github-workflow.yml`](./github-workflow.yml) into `.github/workflows/vibeproof.yml` in your repository.

**Prerequisite:** You must have committed a `.vibeproof/baseline.json` to your repo. Generate it locally first:

```bash
npx vibeproof baseline
git add .vibeproof/baseline.json
git commit -m "chore: add vibeproof baseline"
```

The workflow will run `npx vibeproof guard` on every pull request and push to `main`, failing the build if behavior has drifted from the committed baseline.

## Pre-commit Hook

Run `vibeproof init` in your project to automatically install a git pre-commit hook:

```bash
npx vibeproof init
```

This hook will block commits that change captured behavior, prompting you to re-baseline if the change is intentional:

```bash
npx vibeproof baseline
git commit -m "chore: update vibeproof baseline"
```

## README Badge

Add this markdown to your `README.md` to show that your project is vibeproofed:

```markdown
[![vibeproofed](https://img.shields.io/badge/%F0%9F%9B%A1%EF%B8%8F-vibeproofed-3fb950)](https://github.com/BubblyWolf/vibeproof)
```

Or use the helper from the init command output:

```bash
npx vibeproof init
# The badge markdown is printed in the "Next steps" section
