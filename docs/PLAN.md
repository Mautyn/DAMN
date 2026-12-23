# Work plan

The board at `/plan` shows this to players in short, see [ARCHITECTURE.md](ARCHITECTURE.md#the-plan).

Each task is a separate issue with a scope and completion criteria. Milestones are ordered so that something can be run and checked after each one. Balance is measured from M3 on, not just before launch.

## M0 Foundations

**Outcome:** An empty game runs at well-damn.pl and every merge deploys itself.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#1](https://github.com/Mautyn/DAMN/issues/1) | Repository skeleton and CI | infra | – |
| [#2](https://github.com/Mautyn/DAMN/issues/2) | Palette, grid and reference sprites | design, art | – |
| [#3](https://github.com/Mautyn/DAMN/issues/3) | Tool that builds the atlas from text files | art, infra | [#1](https://github.com/Mautyn/DAMN/issues/1), [#2](https://github.com/Mautyn/DAMN/issues/2) |
| [#4](https://github.com/Mautyn/DAMN/issues/4) | Deployment to well-damn.pl | infra | [#1](https://github.com/Mautyn/DAMN/issues/1) |

## M1 Combat prototype

**Outcome:** Several players walk a shared map and fight monsters.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#5](https://github.com/Mautyn/DAMN/issues/5) | Server loop and protocol | server | [#1](https://github.com/Mautyn/DAMN/issues/1) |
| [#6](https://github.com/Mautyn/DAMN/issues/6) | Movement, camera and collisions | client, server | [#5](https://github.com/Mautyn/DAMN/issues/5), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#7](https://github.com/Mautyn/DAMN/issues/7) | Shooting and projectiles | client, server | [#6](https://github.com/Mautyn/DAMN/issues/6) |
| [#8](https://github.com/Mautyn/DAMN/issues/8) | Monster behaviour | server | [#7](https://github.com/Mautyn/DAMN/issues/7) |

## M2 Accounts and characters

**Outcome:** Registration, 3 character slots and persistent progress.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#9](https://github.com/Mautyn/DAMN/issues/9) | Database and migrations | server | [#1](https://github.com/Mautyn/DAMN/issues/1) |
| [#10](https://github.com/Mautyn/DAMN/issues/10) | Registration and login | server, client | [#9](https://github.com/Mautyn/DAMN/issues/9) |
| [#11](https://github.com/Mautyn/DAMN/issues/11) | Three character slots | client, server | [#10](https://github.com/Mautyn/DAMN/issues/10) |
| [#12](https://github.com/Mautyn/DAMN/issues/12) | Saving progress | server | [#11](https://github.com/Mautyn/DAMN/issues/11) |

## M3 Classes, levels and items

**Outcome:** 6 classes, levelling, loot and the first full balance test.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#13](https://github.com/Mautyn/DAMN/issues/13) | Stats, combat formulas and XP | server, balance | [#8](https://github.com/Mautyn/DAMN/issues/8), [#12](https://github.com/Mautyn/DAMN/issues/12) |
| [#14](https://github.com/Mautyn/DAMN/issues/14) | Six classes and their attacks | server, client, balance | [#13](https://github.com/Mautyn/DAMN/issues/13) |
| [#15](https://github.com/Mautyn/DAMN/issues/15) | Art for the six classes | art | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#16](https://github.com/Mautyn/DAMN/issues/16) | Class items | server, client | [#14](https://github.com/Mautyn/DAMN/issues/14) |
| [#17](https://github.com/Mautyn/DAMN/issues/17) | Equipment, items and loot | server, client | [#14](https://github.com/Mautyn/DAMN/issues/14) |
| [#18](https://github.com/Mautyn/DAMN/issues/18) | Balance simulator | balance, infra | [#14](https://github.com/Mautyn/DAMN/issues/14), [#17](https://github.com/Mautyn/DAMN/issues/17) |

## M4 Town and Outlands

**Outcome:** The town, the vault and an open world with difficulty zones.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#19](https://github.com/Mautyn/DAMN/issues/19) | Wellrim | art, client, server | [#12](https://github.com/Mautyn/DAMN/issues/12), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#20](https://github.com/Mautyn/DAMN/issues/20) | Teleport and travel between locations | server, client | [#19](https://github.com/Mautyn/DAMN/issues/19) |
| [#21](https://github.com/Mautyn/DAMN/issues/21) | Vault | server, client, art | [#17](https://github.com/Mautyn/DAMN/issues/17), [#20](https://github.com/Mautyn/DAMN/issues/20) |
| [#22](https://github.com/Mautyn/DAMN/issues/22) | Outlands generator and difficulty zones | server | [#20](https://github.com/Mautyn/DAMN/issues/20), [#13](https://github.com/Mautyn/DAMN/issues/13) |
| [#23](https://github.com/Mautyn/DAMN/issues/23) | Art for zones and monsters | art | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#24](https://github.com/Mautyn/DAMN/issues/24) | Parties | client, server | [#22](https://github.com/Mautyn/DAMN/issues/22) |

## M5 Dungeons and bosses

**Outcome:** 3 dungeons with bosses, guaranteed rewards and item sets. Ten more dungeons, two for each zone, came later, and then the rites of all bosses.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#25](https://github.com/Mautyn/DAMN/issues/25) | Dungeon generator and portals | server | [#22](https://github.com/Mautyn/DAMN/issues/22) |
| [#26](https://github.com/Mautyn/DAMN/issues/26) | Sunken Crypt: Drowner King | server, art, balance | [#25](https://github.com/Mautyn/DAMN/issues/25), [#17](https://github.com/Mautyn/DAMN/issues/17) |
| [#27](https://github.com/Mautyn/DAMN/issues/27) | Striga’s Nest: Striga Mother | server, art, balance | [#26](https://github.com/Mautyn/DAMN/issues/26) |
| [#28](https://github.com/Mautyn/DAMN/issues/28) | Bottom of the Well: Bies of the Well | server, art, balance | [#26](https://github.com/Mautyn/DAMN/issues/26) |
| [#29](https://github.com/Mautyn/DAMN/issues/29) | Collector items and synergies | server, client | [#26](https://github.com/Mautyn/DAMN/issues/26) |

## M6 Death and ranking

**Outcome:** Death penalties, points and a shared board.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#30](https://github.com/Mautyn/DAMN/issues/30) | Death and luck | server, client | [#19](https://github.com/Mautyn/DAMN/issues/19), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| [#31](https://github.com/Mautyn/DAMN/issues/31) | Points and the ranking board | server, client | [#17](https://github.com/Mautyn/DAMN/issues/17), [#30](https://github.com/Mautyn/DAMN/issues/30) |

## M7 UI, sound and polish

**Outcome:** A complete pixel art interface, music, effects and settings.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#32](https://github.com/Mautyn/DAMN/issues/32) | UI library and pixel font | art, client | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#33](https://github.com/Mautyn/DAMN/issues/33) | HUD and all screens | client, art | [#32](https://github.com/Mautyn/DAMN/issues/32), [#31](https://github.com/Mautyn/DAMN/issues/31), [#16](https://github.com/Mautyn/DAMN/issues/16) |
| [#34](https://github.com/Mautyn/DAMN/issues/34) | Music and sound effects | client | [#7](https://github.com/Mautyn/DAMN/issues/7) |
| [#35](https://github.com/Mautyn/DAMN/issues/35) | Settings | client | [#32](https://github.com/Mautyn/DAMN/issues/32), [#34](https://github.com/Mautyn/DAMN/issues/34) |

## M8 Balance and launch

**Outcome:** The game is balanced, load-tested and secured.

| Issue | Task | Area | Depends on |
|---|---|---|---|
| [#36](https://github.com/Mautyn/DAMN/issues/36) | Full balance test | balance | [#18](https://github.com/Mautyn/DAMN/issues/18), [#27](https://github.com/Mautyn/DAMN/issues/27), [#28](https://github.com/Mautyn/DAMN/issues/28), [#29](https://github.com/Mautyn/DAMN/issues/29), [#31](https://github.com/Mautyn/DAMN/issues/31) |
| [#37](https://github.com/Mautyn/DAMN/issues/37) | Load tests and optimisation | infra, server, client | [#24](https://github.com/Mautyn/DAMN/issues/24), [#28](https://github.com/Mautyn/DAMN/issues/28) |
| [#38](https://github.com/Mautyn/DAMN/issues/38) | Security, backups and legal documents | infra, server | [#4](https://github.com/Mautyn/DAMN/issues/4), [#10](https://github.com/Mautyn/DAMN/issues/10) |
| [#39](https://github.com/Mautyn/DAMN/issues/39) | Closed tests and launch | infra | [#36](https://github.com/Mautyn/DAMN/issues/36), [#37](https://github.com/Mautyn/DAMN/issues/37), [#38](https://github.com/Mautyn/DAMN/issues/38), [#33](https://github.com/Mautyn/DAMN/issues/33), [#35](https://github.com/Mautyn/DAMN/issues/35) |

## Requirement coverage

| Requirement | Tasks |
|---|---|
| 6 classes with their own traits | [#14](https://github.com/Mautyn/DAMN/issues/14), [#15](https://github.com/Mautyn/DAMN/issues/15) |
| A dedicated, time-limited class item | [#16](https://github.com/Mautyn/DAMN/issues/16) |
| Progress through levels | [#13](https://github.com/Mautyn/DAMN/issues/13) |
| Better equipment from stronger monsters | [#17](https://github.com/Mautyn/DAMN/issues/17) |
| Basic, rare and collector items (5%) | [#17](https://github.com/Mautyn/DAMN/issues/17), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| Town, teleport and healing | [#19](https://github.com/Mautyn/DAMN/issues/19), [#20](https://github.com/Mautyn/DAMN/issues/20) |
| An open world that gets harder with distance | [#22](https://github.com/Mautyn/DAMN/issues/22), [#23](https://github.com/Mautyn/DAMN/issues/23) |
| Dungeons, bosses, rewards and the way back | [#25](https://github.com/Mautyn/DAMN/issues/25), [#26](https://github.com/Mautyn/DAMN/issues/26), [#27](https://github.com/Mautyn/DAMN/issues/27), [#28](https://github.com/Mautyn/DAMN/issues/28), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| Balance testing | [#18](https://github.com/Mautyn/DAMN/issues/18), [#36](https://github.com/Mautyn/DAMN/issues/36) |
| Monster detection and pursuit | [#8](https://github.com/Mautyn/DAMN/issues/8) |
| A consistent theme and pixel art | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3), [#32](https://github.com/Mautyn/DAMN/issues/32) |
| A browser game that saves progress | [#1](https://github.com/Mautyn/DAMN/issues/1), [#12](https://github.com/Mautyn/DAMN/issues/12) |
| 3 character slots | [#11](https://github.com/Mautyn/DAMN/issues/11) |
| Death penalty, chance never 0% | [#30](https://github.com/Mautyn/DAMN/issues/30) |
| Ranking with an equipment bonus | [#31](https://github.com/Mautyn/DAMN/issues/31) |
| Playing together in town, the world and on bosses | [#5](https://github.com/Mautyn/DAMN/issues/5), [#19](https://github.com/Mautyn/DAMN/issues/19), [#24](https://github.com/Mautyn/DAMN/issues/24) |
| No PvP | [#7](https://github.com/Mautyn/DAMN/issues/7) |
| Login and registration | [#10](https://github.com/Mautyn/DAMN/issues/10) |
| UI, music, effects and settings | [#32](https://github.com/Mautyn/DAMN/issues/32), [#33](https://github.com/Mautyn/DAMN/issues/33), [#34](https://github.com/Mautyn/DAMN/issues/34), [#35](https://github.com/Mautyn/DAMN/issues/35) |
| Storage shared between characters | [#21](https://github.com/Mautyn/DAMN/issues/21) |
| Other players’ projectiles hidden | [#7](https://github.com/Mautyn/DAMN/issues/7), [#35](https://github.com/Mautyn/DAMN/issues/35) |
| Deployment to well-damn.pl | [#4](https://github.com/Mautyn/DAMN/issues/4) |
