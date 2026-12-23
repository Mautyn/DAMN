# Working in this repository

- **Everything in the repository is in English**, even when the request is written in another language: code, comments, tests, sprite names, in-game text, docs, commit messages, branches, pull requests and issues. Reply to the user in the language they write in.
- The design lives in `docs/GDD.md`, the technical decisions in `docs/ARCHITECTURE.md`, the work breakdown in `docs/PLAN.md`. Update them in the same pull request when a change makes them untrue.
- The repository is public. Never commit secrets.
- All art is made here as `.sprite` text files in `packages/art/sprites`. Never add third-party assets.
- Before pushing, run `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm e2e`.
- Changes reach `main` in batches: one pull request with the label `batch` joins several finished ones. CI runs the browser tests only there, so run `pnpm e2e` yourself before handing over a single change.
