# Well, Damn

Przeglądarkowe, wieloosobowe bullet-hell RPG w pixelarcie, inspirowane Realm of the Mad God. Docelowy adres: `well-damn.pl`.

**Stan:** etap M0. Działa strona startowa połączona z serwerem, rozgrywki jeszcze nie ma.

| Dokument | Zawartość |
|---|---|
| [docs/GDD.md](docs/GDD.md) | Design: świat, klasy, itemy, walka, ranking, UI, styl graficzny |
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | Technologie, serwer, protokół, baza danych, deploy |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Uruchomienie serwera i domeny |
| [docs/PLAN.md](docs/PLAN.md) | Etapy M0–M8, zadania i pokrycie wymagań |

## Uruchomienie lokalne

Potrzebny jest Node.js 22.13 lub nowszy i pnpm 10.

```bash
pnpm install
```

```bash
pnpm dev
```

Gra działa wtedy pod adresem http://localhost:5173.

| Polecenie | Działanie |
|---|---|
| `pnpm art` | buduje atlas i podgląd `packages/art/podglad.png` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | kontrola kodu i testy |
| `pnpm build`, potem `pnpm e2e` | testy w przeglądarce na wersji produkcyjnej |

Grafiki to pliki tekstowe w `packages/art/sprites`. Format opisuje `packages/art/src/format.ts`, a paletę `packages/art/src/palette.ts`.
