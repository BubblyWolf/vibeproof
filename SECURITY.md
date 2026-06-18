# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security vulnerabilities.

Report them privately through GitHub:

1. Go to the **[Security tab](https://github.com/BubblyWolf/vibeproof/security)** of this repository.
2. Click **"Report a vulnerability"** (GitHub Private Vulnerability Reporting).
3. Include a description, affected versions, and reproduction steps.

You'll get a response as soon as possible, handled confidentially.

## Notes on how vibeproof handles your code and keys

- vibeproof runs **locally** and does not send your source code anywhere by default.
- The optional `--explain` feature sends small per-file prompts to the LLM endpoint **you** configure via `VIBEPROOF_LLM_*` environment variables. It is opt-in and off unless you set those variables. Your API key is read from the environment and never written to disk by vibeproof.
- The `baseline`/`guard` features execute your app's own functions/endpoints to capture behavior. Only run vibeproof on code you trust, as you would with your test suite.

Thanks for helping keep the project and its users safe. 🙏
