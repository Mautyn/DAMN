# Well, Damn

A multiplayer pixel art bullet-hell RPG for the browser, inspired by Realm of the Mad God. It will live at `well-damn.pl`.

**Status:** milestone M1 in progress. Players can join a shared test meadow, walk with WASD between trees, see each other and shoot motionless monsters with the mouse. Nothing fights back yet.

![Start page](docs/images/start.png)

| Document | Contents |
|---|---|
| [docs/GDD.md](docs/GDD.md) | Design: world, classes, items, combat, ranking, UI, art style |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technology, server, protocol, database, deployment |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Setting up the server and the domain |
| [docs/PLAN.md](docs/PLAN.md) | Milestones M0–M8, tasks and requirement coverage |

## Running locally

You need Node.js 22.13 or newer and pnpm 10.

```bash
pnpm install
```

```bash
pnpm dev
```

The game then runs at http://localhost:5173.

It does not need a database yet. To apply the migrations to a local PostgreSQL 15 or newer, set `DATABASE_URL` before starting the server. The tests use PGlite and need no database.

| Command | What it does |
|---|---|
| `pnpm art` | builds the atlas and the preview `packages/art/preview.png` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | code checks and tests |
| `pnpm build`, then `pnpm e2e` | browser tests against the production build |

## Art

![All sprites](docs/images/sprites.png)

Sprites are text files in `packages/art/sprites`. The format is described in `packages/art/src/format.ts` and the palette in `packages/art/src/palette.ts`.
