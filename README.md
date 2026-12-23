# Well, Damn

A multiplayer pixel art bullet-hell RPG for the browser, inspired by Realm of the Mad God. It will live at `well-damn.pl`.

**Status:** milestones M3 and M4 in progress. Players can register, log in, create up to three characters and meet in the town of Wellrim. The well next to them leads to the Outlands, for now a small test meadow with the first monsters.

**Single-player demo:** https://mautyn.github.io/DAMN/ runs entirely in the browser and keeps the characters there. What is done and what comes next is at https://mautyn.github.io/DAMN/plan.

![Start page](docs/images/ui-login.png)

| Document | Contents |
|---|---|
| [docs/GDD.md](docs/GDD.md) | Design: world, classes, items, combat, ranking, UI, art style |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technology, server, protocol, database, deployment |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Setting up the server and the domain |
| [docs/PLAN.md](docs/PLAN.md) | Milestones M0–M8, tasks and requirement coverage |

## Running locally

You need Node.js 22.18 or newer and pnpm 10.

```bash
pnpm install
```

```bash
pnpm dev
```

The game then runs at http://localhost:5173.

No database has to be installed: the server uses PGlite and keeps the accounts in `apps/server/.pglite`. Delete that directory to start over. To use PostgreSQL 15 or newer instead, set `DATABASE_URL` before starting the server. Safari does not accept the login cookie over plain HTTP, so use another browser locally.

| Command | What it does |
|---|---|
| `pnpm art` | builds the atlas and the preview `packages/art/preview.png` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | code checks and tests |
| `pnpm sim` | prints the combat balance report and what is outside the agreed ranges |
| `pnpm load` | plays with 100 bots at once and measures the server, see docs/ARCHITECTURE.md |
| `pnpm build`, then `pnpm e2e` | browser tests against the production build |

## Art

![All sprites](docs/images/sprites.png)

Sprites are text files in `packages/art/sprites`. The format is described in `packages/art/src/format.ts` and the palette in `packages/art/src/palette.ts`. The font is `packages/art/sprites/ui/font.glyphs`, described in `packages/art/src/font.ts`. With `pnpm dev` running, http://localhost:5173/gallery.html shows every part of the interface.
