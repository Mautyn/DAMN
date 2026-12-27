# Architecture

## Technology

| Part | Choice | Reason |
|---|---|---|
| Language | TypeScript everywhere | client and server share formulas and types |
| Repository | pnpm workspaces | one PR covers client, server and data |
| Rendering | PixiJS + Vite | fast drawing of thousands of sprites through WebGL |
| Server | Node.js, WebSocket (`ws`) | persistent connection, our own game loop |
| Database | PostgreSQL | accounts, characters, items and ranking in transactions |
| Tests | Vitest, Playwright, PGlite | logic, the database schema and full flows in a browser |
| Deployment | Docker Compose + Caddy on a VPS | automatic HTTPS, simple operation |

The game needs a process that runs all the time and WebSockets, so **ordinary web hosting (PHP, static) is not enough**.

## Layout

```
apps/client      the game in the browser, UI, sound
apps/server      game loop, world instances, account API
apps/demo        the client and the server in one page, for GitHub Pages
packages/shared  formulas, protocol, class, monster and item data
packages/art     pixel art sources and the atlas builder
tools/sim        balance simulator
tools/load       load tests with bots
infra            Docker Compose, Caddy, deployment, backups
```

Class, monster, item and drop data are files in `packages/shared`, validated by a schema at build time. A balance change does not require a logic change.

## The interface

The game world is drawn by PixiJS. Windows, forms and the HUD are HTML above it, so typing, password managers, keyboard focus and screen readers work without our own code.

- `apps/client/src/ui/ui.css` styles every `<button>` and `<input>`, so none can look native. `components.ts` creates icons, bars, ratings, slots and item descriptions. Every component can be seen at `/gallery.html` under `pnpm dev`; that page is not in the production build.
- The character select is drawn by Pixi (`campScene.ts`) with texts and buttons in HTML above it (`characters.ts`). Both take their places from `campLayout.ts`, which fits the camp to the screen.
- One art pixel is `--px`, the same whole-number scale as in the scenes. The smallest screen is 320 × 200 art pixels. Sizes are always `calc(N * var(--px))`.
- `pnpm art` turns `packages/art/sprites/ui/font.glyphs` into a TrueType font, and the palette and window frames into CSS variables. The font is on whole pixels only at 12 px or its multiples, multiplied by `--px`.
- The picture of an item in each tier is made by `pnpm art` as well. A `trim` in the `.sprite` file marks the pixels that change, and `packages/art/src/tiers.ts` has the colours and makes the frames `sword-1-0` to `sword-15-0`, only for tiers that exist. Weapons have `parts` instead, which mark the blade, the fittings, the grip and the string. `packages/art/src/weapons.ts` lists the material of every tier, paints the parts in its colours and adds what belongs to it, such as spikes, drops or a glow. A new model with more than one tier needs a trim or, if it is a weapon, parts; a test checks that all its tiers differ by at least 3 pixels, and those of a weapon by at least 40% of its pixels.
- Settings (`settings.ts`) are kept in `localStorage`, so they belong to the browser and not to the account. A task that adds a key adds it to `DEFAULT_KEYS` and to the labels in `settingsWindow.ts`.
- The scene behind the login form is composed for 480 × 270 art pixels. `loginLayout.ts` fits it to the screen, `loginBackdrop.ts` paints what does not move once per resize, with `Picture`, and `loginScene.ts` moves the rest in a loop of 4 s.
- `characterWindow.ts` computes the stats with the same `equippedStats` as the server. Dragging and double clicks on items are in `inventory.ts`. A double click sends the same messages as dragging the item where it belongs.
- The hints for a first character (`hints.ts`) remember in `localStorage` which are done, for the character played last. What a new hint waits for and how it ends belongs there too.
- `pnpm art` draws a border of one pixel around every tile in the atlas, in the colours of its edge. Pixi rounds the corners of tiles to a slightly different grid when it caches the ground as a texture, so on some screens the graphics card reads a hair outside a tile. Without the border that was a dark line across the ground.
- `e2e/screens.spec.ts` opens every screen in four sizes and checks that nothing sticks out. A new screen belongs there.
- Forms turn off the browser's own validation messages and show the server's instead.

## The server decides everything

The client sends intentions only: direction, aim, item use. The server computes movement, hits, loot, XP and points.

- Loop: 20 ticks per second. The client renders at 60 fps. After a stall longer than 5 ticks the lost time is dropped.
- Walking consists of steps of one tick. The client sends each step it takes and predicts it with the same code as the server (`packages/shared/src/movement.ts`). A snapshot says how many steps it includes, so the client repeats the later ones from there and smooths out any difference.
- The server allows one step per tick on average. After a network hiccup a player can catch up on at most 5 steps, so a modified client cannot walk faster or through walls.
- Other players are interpolated and drawn 2 ticks (100 ms) in the past.
- The server sends the tile map when a player enters an instance, with runs of equal tiles shortened: about 250 KB for the Outlands. The client draws only the part on the screen.
- Projectiles: a shot is a trajectory (start, angle, speed, range, motion) that ends at the first wall, computed by the same code on both sides (`packages/shared/src/projectile.ts`). The server sends it once, as a "fired" event. The client replays the flight, and the server alone decides hits.
- The motions are data too: `COURSES` in the same file describes each with a change of speed, a swing, a bend and a return, which can be combined. A new one is one more entry there and in `Motion`, and a weapon or an attack uses it in its `motion` field. A curve is flown as a chain of short straight lines, so walls and hits are exact on it. What a projectile looks like is `apps/client/src/looks.ts`.
- The client takes a monster that is gone from the snapshot, but was near enough to be seen, for dead. From this come both the sound and the blocks it breaks into.
- Particles are bursts of plain blocks. What a burst looks like is data (`Burst` in `apps/client/src/burst.ts`, those of fights in `bursts.ts`), and where each block is at a given age is a pure function. `particles.ts` draws them from a pool with a limit, so a large fight costs no more than a small one. Directions are those of the world, so they stay right when the camera turns. `fightParticles.ts` decides what bursts when, from what the client knows anyway, so the protocol has no messages for it.
- The server tells a player which monsters that player has just hurt (`struck`), and the client flashes them (`hitFlash.ts`). Neither the impact that the client draws nor the HP in the snapshot would do: the first is only a guess, and one step of the second is more than a hit takes from a boss. The player's own flash follows the exact HP in the snapshot. The same message throws the monster back. That only moves its picture: `heldAt` in `worldScene.ts` draws it where it was hit for 0.05 s and then lets it catch up, while projectiles go on hitting it where it really is.
- The player's own shots appear at once, without waiting for the server. The server fires each one from where the steps sent before it lead and limits the rate like it limits steps, so a modified client cannot shoot faster.
- A player's projectile is checked only against monsters and a monster's only against players, so players cannot hurt each other. A player without HP is marked as dead, does nothing more, and is moved to town after that tick, the same way as by the teleport.
- The formulas of combat and levelling are pure functions in `packages/shared/src/formulas.ts`, the stats of each class are a table in `stats.ts` and its weapon is one in `weapon.ts`. `apps/server/src/combat.ts` applies them to the world. Stats are never stored: both sides compute them from the class, the level and the equipment, and the client needs them to predict its own walking and fire rate.
- Class items are data in `packages/shared/src/classItem.ts` and work in `apps/server/src/effects.ts`. The client only asks to use one at a spot. Using one takes mana from the player, and the cooldown is too short to be worth remembering for characters that left.
- Potions are data in `packages/shared/src/potion.ts` and work in `apps/server/src/potions.ts`. They are not items: `player.progress` has two numbers, saved with the rest of the progress. On the ground a potion is a drop like an item, but the server picks it up by itself when the player walks over it. The client asks to drink one with `drink`.
- A monster about to attack is announced with `windup`, which lists the monsters near the player that begin their warning and those that were stopped. The attack itself (`fired`) ends a warning. How long it lasts is `windupOf` in `packages/shared/src/monster.ts`, and the server counts it as the last part of the pause before the attack.
- Class items have two messages besides the snapshot, sent only when something changes: `effects` lists those at work near the player, and `status` has the player's own cooldown and the multipliers of speed and fire rate that the client predicts with. What an effect looks like is the table in `apps/client/src/effectLooks.ts`, and `effectParticles.ts` moves its pictures.
- What a class item does in one moment, such as a blade, a thrown stone or an explosion, comes to the client as the message `feat`, and `apps/client/src/feats.ts` shows it: its table of bursts and `piecesOf` say what each looks like. A special gives it the colours of its own look. The blink is not predicted: the server moves the player, and the prediction smooths the difference out, which looks like a dash. `fans` in `status` says that the item changes the next attack, which both sides do with `fanOf`. The client counts the stones around a Welldigger itself: `raise` brings all of them, and every spot in `hurl` is one less.
- What rare and collector class items add is the table `SPECIALS` in `packages/shared/src/special.ts`, which also writes their descriptions. An item names its entry in `special`. Every entry has one of a few kinds (`bolts`, `freeze`, `heal` and so on), which `apps/server/src/effects.ts` carries out, so a new item of a known kind needs only data: an entry there and a look in `effectLooks.ts`. `effects` carries the special, because it changes the look, and the message `strikes` says once where the monsters are that it has just struck.
- What an item is worth follows from its power, `powerOf`: its tier and some more for its rarity. `traitOf` turns a row of `itemModels.ts` into the trait of one tier, with its text, so descriptions never have to be changed by hand. Monsters keep up with the usual basic items through `toughness` and `fierceness` in `formulas.ts`, which use the same `tierDamage` as weapons: changing what a tier is worth does not change fights with basic items.
- The bonuses of sets are the table `SETS` in `packages/shared/src/itemModels.ts`. They are traits like those of single items, so whatever reads the traits of the equipment gets them too, and nothing remembers which bonuses work. A new set needs an entry there, its parts in the same file and `set` in the `Species` of its boss. The wave of the Drowned Crown is announced once by the message `wave`.
- What a monster is like (speed, ranges, attack pattern) is data in `packages/shared/src/monster.ts`. How it behaves is `apps/server/src/monsters.ts`. Members of a group share the set `group`, through which one of them rouses the others. A monster walks straight when it can and otherwise searches for a way around the walls 4 times per second.
- The runaway treasurer is `apps/server/src/treasurer.ts`: when he comes to a player, where he runs and when he gets away. `player.untilTreasurer` counts only in the Outlands and is not saved. A monster with 0 health in a snapshot is getting away, which the client shows as its attack animation and not as a death.
- Which way a monster looks is decided by the client alone, in `facing.ts`. A sprite is drawn looking right or straight ahead; one that looks left has to be listed there. `heroOutline.ts` draws the rim and the silhouette of the player's own character from the pixels of the pictures in front of it.
- Monsters are drawn 2 ticks in the past, but their projectiles as soon as the server reports them, because the player dodges in the present.
- The cat of the town is not in the protocol. What it does is a pure function of the clock and the map (`apps/client/src/catLife.ts`), so all players whose clocks are right see the same. It finds its places by tile, so the town can change freely. `PERCHES` says where on the picture of an object it lies, and a test checks that against the sprite.
- The client receives only objects near its screen (22 × 15 tiles in each direction from the player). The server looks for them, and for the monsters a projectile can hit, in a spatial grid.
- An idle monster with no player within 26 tiles stands still and only heals, if it is hurt. See [Load tests](#load-tests) for what that gives.
- Projectiles of monsters are always sent. Other players' are left out unless the client asks for them with `showProjectiles`, which the client sends again on every entry when the setting is on.
- A binary protocol with a version number, defined in `packages/shared/src/protocol.ts`. An incompatible client is asked to refresh.
- Every tick each player gets a full snapshot: 41 bytes about the player (position, level, XP, HP, mana, potions, luck and the teleport) and 10 bytes per nearby object. The HP of other players is never sent, and the byte it would take says their class. A client that cannot keep up skips snapshots and loses nothing but the "fired" events of that tick, because the next snapshot is complete.
- All messages of one tick to a player go to the system in one write. Separate writes took half of the time of a tick.
- An invalid message, or a valid one at the wrong moment, closes only the connection that sent it.

## The balance simulator

`pnpm sim` runs `tools/sim`. It imports the code of the server and calls `Instance.tick()` as fast as it can, so a change of the rules or of the data changes the report by itself. Nothing there is part of the game.

- `bot.ts` plays through the same queues as a client. It reacts late, overlooks some projectiles and aims with an error, all set in `AVERAGE`. `BEGINNER` does all of that worse. It walks around walls and out of the parts of an arena that hurt.
- `duels.ts` fights every regular monster on every level on which it lives, `battles.ts` fights groups, whole lairs on the real map and bosses, also with a party, and `journey.ts` plays one character from level 1 to 50 with only the loot it finds, against what the real map has on each level.
- `ranges.ts` holds the agreed ranges. Leaving them is a warning in CI, not a failure.
- Every fight has a fixed seed, so the report changes only when the game or the bot does.

## Load tests

`pnpm load` starts the real server in its own process and 100 bots in another. The bots play over WebSockets like the client: they walk, shoot, use class items and potions, pick things up, die and come back. 60 of them are in one copy of the Outlands, 24 fight the three bosses and 16 stay in town. Set `DATABASE_URL` to an empty PostgreSQL database, as in production, because PGlite runs inside the server and slows it down. The command fails when fewer than 95% of the ticks fit in 50 ms or when a bot is disconnected. CI only runs a small test of the tool, because its machines are too uneven to measure time.

`pnpm build`, then `pnpm load browser` measures the page itself: one browser in a fight of 60 players, with everyone's projectiles, and the demo.

The server was measured on 2026-12-23 and the page on 2026-12-22, on a 2.3 GHz cloud machine with 4 cores and PostgreSQL 16:

| Server, 100 players | Median tick | 95% | 99% | Longest |
|---|---|---|---|---|
| 60 all over the two hardest zones, 370 to 610 projectiles | 8.3 ms | 13.0 ms | 18.1 ms | 21.6 ms |
| 60 in one endless fight | 7.3 ms | 11.5 ms | 17.4 ms | 19.4 ms |

The server used a quarter of one core and 200 MB, and sent each player 3 to 19 KB per second.

| Work of the page for one frame, of the 16.7 ms there are | Median | 95% | 99% |
|---|---|---|---|
| In a fight of 60 players | 3.4 ms | 5.4 ms | 7.4 ms |
| The same, processor slowed 2 times | 8.0 ms | 12.4 ms | 14.6 ms |
| The same, processor slowed 4 times | 17.9 ms | 26.3 ms | 35.7 ms |
| Demo in the Outlands | 1.0 ms | 1.6 ms | 2.1 ms |
| Demo, processor slowed 4 times | 5.0 ms | 8.1 ms | 9.8 ms |

In the demo a tick of the server, which shares the page with the client, adds 0.6 ms, or 3 ms on the slowed processor.

Not checked yet, because it needs the real thing:

- The frame rate with a graphics card. The test machine has none and draws with the processor, so it reached 60 fps only in the demo. The page leaves the card little to do: a few draw calls per frame.
- The VPS: its processor, which may be shared with others, Caddy with HTTPS in front of the server and the database on the same machine.
- The internet: delay, lost packets and slow connections of players.
- Many hours of play without a restart.

## Sound

Everything is in `apps/client/src/audio`. There are no sound files: `synth.ts` computes the samples.

- A track in `music.ts` is text: chords, a melody and patterns for bass, arpeggio and drums. It is computed once, in a worker, into a loop of about a minute. An effect in `effects.ts` is a few notes, computed when it is first heard.
- The browser only plays back finished samples, so a slow frame cannot tear the sound. Each effect has a limit of copies at once, the cries of all monsters share one, and so do their deaths, and a compressor keeps the sum below the maximum, so a large fight does not crackle.
- `combatSounds.ts` has the sounds of a fight. TypeScript demands one for every class, feat and kind of special.
- In front of the volume of the music and of the effects there is another one, which goes down for a moment when an effect with `duck` starts. Effects with `isUrgent`, such as warnings, go around it.
- An effect with `variants` is computed in several versions with other noise. `weight` lets a heavier hit ignore the `gap` of a lighter one.
- A test measures the loudness of the rewards with `loudness.ts`, so their order cannot change by accident.
- The audio output is created by the first click or key press, because browsers forbid sound before it.
- `worldSounds.ts` derives hits and deaths of monsters, hits of the player, the heartbeat and new levels from the snapshots, warnings from `tiles`, and the bags that fall from new entries in `drops`, so the protocol has no messages for sound. An effect is quieter and to the side when it happens farther away.
- `monsterVoices.ts` has a sound of being hurt and one of dying for every monster. TypeScript demands both for a new one. Leaders and minions have the voice of their regular monster, made deeper or higher by `resize`.
- `setVolume` follows the settings.

## Instances

The town, vault, Moot Hall, Outlands and dungeons are separate instances in one process. Going through a portal moves the player between them without dropping the connection. Everyone who joins lands in the town, and when a copy is full (60 players) another one opens. The kinds of locations are in `packages/shared/src/location.ts`, which also says where nobody can shoot. The server tells the client the kind when a player enters, and the client picks the music and the darkness by it. One process is enough to start with. The goal is 100 concurrent players, which [bots](#load-tests) have verified.

`apps/server/src/outlands.ts` generates the Outlands from a fixed seed, in under half a second when the first player goes there. Every copy has the same map, so a portal can lead to the same place in another copy. The ground follows the zones of `packages/shared/src/zone.ts` with ragged borders, and whatever nobody can walk to is filled in, so every walkable tile can be reached. The same file places about 6300 monsters, some of them in groups and the mighty ones each on its own, by the levels and kinds in `zone.ts`, with visitors from the neighbouring zones. `START_LOCATION=outlands` starts a server whose players land there at once, which is how the end-to-end tests of combat run. Any other name from `location.ts` works too, for example `START_LOCATION=crypt`.

`apps/server/src/roads.ts` plans the roads as lines of points with random bends and widths, tries again until none of them comes near a lair, and paves them with the tile `road`. Noise makes their edges ragged and leaves patches of ground in them, but never within `CORE` of the middle, so a road has no gaps. Players move with `stride` of `packages/shared/src/movement.ts`, on the server and in the prediction alike. On a road it takes an ordinary step and a half one per tick, because a single longer one could jump over a wall. Monsters use `walk`, so roads do not matter to them.

### Lairs

- `apps/server/src/lairs.ts` has the drawing, the look, the number and the miniboss of the lairs of each zone, plans where they stand and builds them on the map of the Outlands. `outlands.ts` clears a way to those that a thicket closes off.
- `Lairs` in the same file remembers for one copy of the Outlands which lairs are cleared and when killed guards of the others return. When a copy closes, `World` keeps its cleared lairs for the next copy it opens within `MEMORY_TICKS`.
- The chest is a tile of the map. The message `chests` lists the open ones and is sent only when that changes. The loot consists of ordinary drops.
- `phases` of a species in `monster.ts` are its other patterns by the HP left. `turn` and `fixed` of an attack make spirals and crosses. Bosses can use the same.

### Wells that overflow

- `apps/server/src/overflow.ts` has everything: when and where a well opens, its waves, who takes part and how the ground gets back to what it was. An `Instance` has them only after `allowOverflows()`, which `World` calls for the Outlands, so other places and the simulator stay as they are.
- Each player counts down to the next well in `calm`, also across copies of the Outlands. It is not saved.
- The well, the water and the chest are changed tiles, see `Changes`. The message `overflow` says where the nearest well is and in which stage. From it come the notice, the mark on the minimap and the sounds.
- Its monsters have `overflow` in their `Spawn` and do not come back. The waves of each zone are the table `WAVES`. `againstWell` in `tools/sim/src/battles.ts` plays them.

### Dungeons

- Which dungeons exist, their zones, levels, monsters and bosses, and which monster opens each of them, is in `packages/shared/src/dungeon.ts`. Each is a `Location` of its own, so names and music work as for any other place.
- `apps/server/src/dungeon.ts` generates a new layout for every copy: a way that never crosses itself through a 5 × 5 grid of cells, branches in the cells that are left, at most one room in each cell, and corridors that turn only on the borders between cells, so they never cut through another room. A test checks 1000 layouts of each dungeon.
- The rooms are drawn with letters in `apps/server/src/rooms.ts`. The ground, the walls and the scenery that fill them are a table in `dungeon.ts`. A new kind of wall also has to be opaque in `apps/client/src/exploration.ts`.
- A spawn with `isBoss` opens the way out where it dies. Those it summons do not have it.
- The fight with a boss is `BossFight` in `apps/server/src/arena.ts`, for every dungeon alike: the gate, the HP for a party, the water, the wells and the helpers. Its room is `arena` in the table of `dungeon.ts`. Helpers have `isHelper` in their `Spawn`, so changes to the regular monsters of a dungeon leave the fight with its boss alone. Which phases, water, wells and helpers a boss has is data in `packages/shared/src/monster.ts`, so another boss needs only a `Species` and a sprite. An attack with `charge` makes the boss run first: `monsters.ts` moves it, and `BossFight` draws the lane on the floor and hits whoever is on it.
- The map of an instance can change during play. `Changes` remembers which tiles did, and the client gets them in `tiles`: only the new ones, or the whole map again after a reconnection. The music of a boss plays for as long as there is a gate on the map.
- Wells are tiles of the arena, `w` in its drawing. What bursts out of them belongs to the boss, wherever it stands. A phase has either water, wells or charges, because all of them change the same floor.
- `apps/server/src/arena.test.ts`, `nest.test.ts` and `well.test.ts` play whole fights with a player who dodges (`arenaBot.ts`), one for every class and one for a party. `bosses.test.ts` does it for the ten bosses of the other dungeons, with a warrior and a mage. A change of balance that makes the boss impossible fails there.

- The part of a phase in which nobody can hurt the boss is a `Rite`: a list of casts with times in `packages/shared/src/rites.ts`, one entry for each phase. `RiteRun` in `apps/server/src/rite.ts` runs it for `BossFight`, which starts the phase itself only afterwards, and `Monster.stance` says that the boss is warded or spent. A new kind of attack is a new `Cast`. What it puts on the floor is a tile, so clients need nothing but `tiles`, and the message `rite` only says which name, bar and look to show. `leastHp` keeps strong players from skipping a rite.
- `affliction` of an attack travels with its projectile. `apps/server/src/afflictions.ts` keeps what ails each player, and the message `afflictions` tells only that player. The changed speed goes through `status`, like that of class items, so the client predicts its steps right.
- A dungeon has a secret boss when its entry in `DUNGEONS` has a `secret` and its look in `apps/server/src/dungeon.ts` a `secretArena`. Nothing else is needed: the generator adds the room, its cracked wall and the objects to touch, and `Instance.openSecret` breaks the wall, brings the boss and starts a second `BossFight`. The condition is `touch` (objects that turn from one tile into another with `interact`) or `elites`. The client finds out from the changed tiles (`apps/client/src/secrets.ts`).
- What lies below the dungeons of the Blacklands is in `packages/shared/src/descent.ts`, and the curses in `curse.ts`. An `Instance` with a `descent` holds back the loot of its boss in `player.progress.reward` and opens portals that carry the `Descent` of the next level. `World.travel` pays the reward out, see [Saving progress](#saving-progress). Curses that weaken players are in `player.curses`, which `combat.ts`, `effects.ts` and `potions.ts` read, those of monsters are applied by the generator, and the darkness by the client. The message `descent` tells a player all of this, only when it changes.
- `apps/client/src/exploration.ts` knows which tiles of a dungeon somebody of the party has seen. The scene and the minimap leave the others dark, and monsters on them are not drawn. It works for every dungeon by itself. The server still sends the whole map, so a modified client could show it. That spoils only the player's own surprise.

### Death

- Kill points and the equipment bonus are in `packages/shared/src/ranking.ts`, and `rewardKill` adds them. The board is `GET /api/ranking` (`apps/server/src/ranking.ts`), which reads the database, so it is as old as the last save.
- The price of death and the way luck comes back are in `packages/shared/src/death.ts`. `Instance` takes the price at the moment of death, and `rewardKill` gives luck back for every monster of the rank `boss`, so a new boss needs nothing more.
- `player.death` holds what the death screen shows. The message `died` is sent right before `entered` and repeated after a reconnection, until the client answers with `arrived`.
- `player.combat` counts down the ticks for which a player still counts as fighting. The game looks at it when a player leaves, whatever the reason, because a modified client can close the connection with any code.

### Nemesis

- `packages/shared/src/nemesis.ts` has the rules and numbers: who can become one, its strength, its names and what revenge gives back. Its loot is the entry `nemesis` of `LOOT` in `apps/server/src/loot.ts`.
- `player.progress.nemesis` is only a record: kind, level, place, name, kills and what they cost. It is saved with the rest of the progress, in the column `nemesis` of `characters`, as JSON.
- `Nemeses` in `apps/server/src/nemesis.ts` turns the record into a monster in the copy of the Outlands where the player is. The idle monster with that home gets the `crown`, and if nobody lives there a guest comes, which leaves with the player. A new version of the map may have something in that place, so a guest looks for free ground nearby.
- The message `nemesis` has the player’s own and the crowned monsters nearby. It is sent only when that changes. The own one becomes null only through revenge, from which the client makes its announcement.
- The simulator clears the nemesis before every fight, because it would join the next one.

### Parties

- `apps/server/src/parties.ts` keeps parties and invitations in memory. They are not saved, because a party ends when its players leave the world.
- `World.copyOf` first looks for the copy where someone from the traveller's party is. It may then go over 60 players, by 7 for each party at most.
- `players` lists the names of everyone in an instance and is sent only when someone comes or goes. The client shows them as nicknames and as those who can be invited.
- `party` has the members with their positions, the invitations and who has been invited. It is sent every 5 ticks while there is any of that, and the client replaces what it knew, so nothing has to be repeated after a reconnection. It says nothing about HP.
- The camera turns only in the client: `apps/client/src/view.ts` turns points of the world into places on the screen and back, and the server knows nothing about it. The ground is one texture that turns as a whole, so there are no gaps between tiles. Everything upright is placed again whenever the camera turns. A large object and a boss turn around the middle of the space they take, `sizeOf` in `packages/shared/src/map.ts` and `hitRadius`, so that their pictures stay where they are solid and where they get hit.
- A direction to walk in is rounded on its way to the server, so the client predicts its steps with the rounded one, see `sentDirection`.
- `apps/client/src/mapPicture.ts` knows what is on the map and paints any part of it at any scale, both for the minimap (`minimap.ts`) and for the big map (`mapWindow.ts`). It draws one pixel per tile from the map the client already has. The pixels are written all at once: a rectangle for each of the million tiles of the Outlands would take over half a second.

### Daily missions

- The missions, their goals and what each grade pays are tables in `packages/shared/src/quest.ts`. A new mission is one more entry in `QUESTS`. `questsFor` picks three by the day and the level, with a hash instead of chance, so everyone of that level gets the same ones.
- The state is `player.progress.quests`, so it is saved with the XP, and a reward together with the note that it has been collected. In the database it is the column `quests` of `characters`, as JSON.
- `apps/server/src/quests.ts` gives new missions when the day changes, counts kills and pays. A new kind of reward is added in `claimQuest` and in `createReward` of `apps/client/src/quests.ts`.
- The client gets all missions in `quests` after every change and asks for a reward with `claimQuest`, which works only next to the reeve.

### Travelling

- Where wells lead, how close a player must stand and how long the teleport charges is in `packages/shared/src/travel.ts`. The client uses the same code for the prompt next to a well, and `apps/server/src/travel.ts` checks every request again.
- The client asks with `interact` or `teleport`. The player object moves to the other instance as it is, so nothing about the character is lost, and the server sends `entered` again with the new map.
- The client answers every `entered` with `arrived`. Until then the server ignores its actions, because they were meant for the previous place.
- A well that opens during play is a `Portal` in `apps/server/src/world.ts`. The client hears about those near the player in `portals`, sent only when something changes. The first player who enters one creates the dungeon behind it, and the others follow to the same copy.
- `player.origin` remembers where a player entered a dungeon. The way out leads there, to another copy of the Outlands if the original has closed, because all copies have the same map.
- The teleport to a player is the same charge, `player.teleport`, with the other one in `player.follows`. The client asks with `follow`, and `apps/server/src/travel.ts` has all the rules. The player stays in the instance, so there is no new `entered`: the next snapshot has the new position, and the prediction shows so long a jump at once. `player.arrival` hides whoever has just come from monsters.
- `whereabouts` tells everyone in the Outlands twice per second where the others are. It has their IDs, positions and levels, and `players` has the names.
- Every snapshot says how much of the teleport is left. It goes on when the connection breaks. Death stops it, and so does a step the server receives after the request.

A map is one byte per tile, `Tile` in `packages/shared/src/map.ts`. An object larger than a tile is given by its bottom middle tile, and the rest of the space its picture takes is a footprint, so that nobody can hide behind it. The town is drawn with letters in `apps/server/src/town.ts`. The rings around its well and the garlands between its lamps are not tiles: `apps/client/src/townDecorations.ts` finds where they belong on the map. `vaultDecorations.ts` and `hallDecorations.ts` do the same for what lies on the floor and hangs on the walls of the vault and the Moot Hall. The former also draws the slanted walls of the vault, which tiles cannot have. The darkness (`apps/client/src/townNight.ts`) is a texture a little bigger than the screen, drawn again when the camera turns or leaves it, with light around lamps, fires, windows and wells, and a coloured glow over the brightest of them.

## Data

- `accounts`: email and when it was confirmed, nickname, password hash, role, the coins and purchases that deleted characters have left, whether it has never had a character (`newcomer`)
- `sessions`: login tokens
- `account_tokens`: links sent by email
- `characters`: account, slot 1–3, name, class, level, XP, points, luck, potions, deaths, defeated bosses, the last place, the daily missions, coins, the nemesis, purchases, the dye worn, whether it is the first one of its account (`newcomer`)
- `items`: unique ID, definition, owner (account, and the character unless in storage), place (equipped, backpack, storage) and slot
- `elixirs`: how many elixirs of each stat a character has drunk
- `item_log`: history of drops and transfers, for detecting duplicates

An item is one row with one place, and database constraints allow one item per slot, so an item cannot be in two places. Transfers are transactions. A trigger writes `item_log`.

### Items

- The chest of the vault is the storage of the account. Its 216 slots, of which the last three pages have to be bought, are the positions that follow those a character carries, so one `inventory` message lists both and `moveItem` moves between them. The server refuses such moves outside the vault. An account plays one character at a time, so the copy loaded with the character stays true.
- What items exist and what they do is a table in `packages/shared/src/itemModels.ts`. The database stores only the ID of the definition, so an ID must never change. A definition unknown to the running version keeps its place and is left alone.
- `apps/server/src/loot.ts` rolls the loot. A drop lives in the memory of the server, in `player.drops`, and gets its database ID at once. It is lost when the server stops. Bags exist only in the client: `bags.ts` puts drops on exactly the same spot together, so the server only has to leave them there.
- `apps/server/src/items.ts` moves items. Each change reads the items of the character, changes them with one statement and reads them again. Changes of one account wait for each other, and so does loading a character. While one is running, the game ignores further requests of that player.
- Picking up inserts a row with the ID of the drop, so repeating it cannot make a second item. Dropping deletes the row before the item appears on the ground: a crash in between loses it but never doubles it. `swapDrop` does both: one statement deletes the row of the old item and inserts the new one.
- What a boss or a miniboss always leaves follows from `difficulty` in its `Species` (`monster.ts`): `BOSS_ELIXIRS` in `apps/server/src/loot.ts` has the stats and the chance of a second elixir for each difficulty. A new boss needs only that one field, and a test fails without it.
- Elixirs (`packages/shared/src/elixir.ts`) lie in `items` like equipment, but are not in `ITEMS`: `carriableOf` finds both. Drinking one deletes its row and counts it in `elixirs` in a single statement. `player.elixirs` is a copy of that, like `player.items`, and is not part of `player.progress`, so a save can never overwrite it. The client gets it in the message `elixirs` and computes the stats with it.
- The server sends `inventory` and `drops` in full after every change, so the snapshot does not grow. The client computes its speed, fire rate and weapon from the same functions as the server.

Production uses PostgreSQL. Without a configured database the server falls back to PGlite, which the production image does not contain, so there a missing configuration stops the start.

The server applies pending migrations (`apps/server/src/db/migrations.ts`) in one transaction before it starts listening, so a failed one stops the deployment. A rollback restores the previous image but not the previous schema: each migration must leave the database usable by the version before it.

### Saving progress

- The level, XP, points, luck, potions, deaths, defeated bosses and daily missions of a character in play live in memory, in `player.progress`, and game rules change them there. `apps/server/src/progress.ts` writes them to the database every 30 s, when the player leaves and before the server stops.
- XP that is enough for the next level when a character is loaded becomes levels, so making levels cheaper takes nothing away.
- Coins belong to the account, but each character keeps its own part in `player.progress.coins`: what it has earned minus what it has spent. So they are saved together with what they are a reward for, and two characters of an account never overwrite each other's number. The balance is the sum, `coinsOf` in `apps/server/src/coins.ts`, and `grantCoins` there is the only way to get more. The part of the other characters is a copy in `player.otherCoins`, read when the player enters. The client gets the balance in the message `coins`.
- What is bought once, dyes and pages of the chest, works the same way: IDs from `WARES` (`packages/shared/src/shop.ts`) in `player.progress.unlocks`, those of the other characters in `player.otherUnlocks`, and both together in the message `unlocks`. `apps/server/src/shop.ts` takes the coins and gives the goods in one change of the progress, so one statement saves both. A ware travels as its place in the list, so new ones go to the end, and an ID must never change.
- Dyes are not sprites. `apps/client/src/dyes.ts` replaces the shades of the clothes in the frames of a class when somebody wears one.
- After an event too important to wait (a new level, death, changing location) the code that causes it sets `player.mustSave`, and the character is saved after that tick. A crash of the server loses at most 30 s of the rest.
- `player.progress.reward` is what a boss has left and the player has not picked up: held by the well, or on the ground afterwards. It is saved right after the death of the boss, and `World.join` puts what is left at the feet of the character. Each item has its future ID in `items` from the start. A crash between picking one up and saving the progress would leave it in both places, so `ItemStore.unclaimed` leaves out every ID that `items` or `item_log` knows. `item_log` must therefore keep the items of saved rewards.
- Other items are not part of `player.progress`. Every change of an item is written to the database when it happens, in a transaction.
- Saves of one character never overtake each other. One that fails is repeated every 30 s, and until it succeeds the character cannot enter the game again, because it would start from an older state.

### The plan

`/plan` is a page of its own (`apps/client/plan.html`, `src/plan.ts`) with a board of what is proposed, queued, in progress and done. It does not load the game and only shares the login with it.

- The team's cards are in `apps/server/src/planTasks.ts`, so they change with the code and are the same in the demo. **To add an idea, add an entry with the status `proposed`.** Whoever starts or finishes a task changes its status in the same pull request.
- What players suggest is in the table `proposals`, and all reactions in `plan_reactions`, one per account and card. The ID of a proposal's card is `p` and its number.
- The API is `GET /api/plan`, which needs no login, and `POST /api/plan` (title, text), `/api/plan/react`, `/api/plan/move` and `/api/plan/delete`. Players suggest and react, admins move and delete any proposal, and authors can delete their own until it is accepted. The team's cards move only in the file.
- An account can suggest 10 changes and react 300 times in an hour.

### One game per account

- An account can have one game at a time. The newest window wins: the older one is closed with code 4409 and does not reconnect. Entering with the same character continues the running game, and with another one ends it, unless the first one is fighting.
- When a connection breaks without a goodbye, the character stays in the world for 30 s, where monsters can still attack it. A player who comes back in that time continues from the same place. Closing or refreshing the page and logging out take the character out at once, but in a fight it stays for the same 30 s. In a dungeon or in a party all of that takes 120 s, and closing or refreshing the page keeps the character even without a fight, so that the dungeon and the party are still there. Meanwhile `player.isAway` is set: monsters ignore the character unless it is fighting (`isWaiting`), and its items on the ground do not expire. In the demo the server lives in the page, so a refresh is a restart: the reward survives it, the dungeon does not.
- So several characters of an account can be in the world for a moment, but only one is played. The others cannot touch their items, and read the shared chest and coins again when their player comes back to them.
- In the game the client hears from the server 20 times per second, so after 5 s of silence it opens a new connection instead of waiting for the browser to notice. It enters the game again by itself, also after a restart of the server, but then at the starting point.

## Security and personal data

- Passwords: argon2id, computed in a worker thread so that the game loop does not wait for it.
- Session: a random token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie, valid for 30 days. The database holds only its hash.
- A password has 8 to 128 characters and is not one of the most common ones, only digits, or the player's own email or nickname. There are no rules about capital letters and signs, because they make passwords worse.
- The current password is needed again to change the password or the email and to delete the account. A new password logs out all other browsers.
- Emails go through any SMTP server (`apps/server/src/mailer.ts`). A link holds a random token after `#`, so it never reaches a log. The database holds only its hash. A link for a new password works once, for an hour, and one for confirming an address for 72 hours. Asking for a new password gets the same answer whether or not the address has an account. Without a mail server these requests are refused and everything else works.
- An unconfirmed address does not limit the player, the account window only says so.
- Roles are `player` and `admin`, in `Session.role`. Only a database query makes someone an admin, see `docs/DEPLOY.md`.
- The admin panel sends the message `admin` with an order and a number (`packages/shared/src/admin.ts`), which `apps/server/src/admin.ts` carries out on the admin's own character. The server checks the role of the session for every order and disconnects anyone else. The client shows the panel only after the server has sent its own `admin`. The role is read when the connection opens.
- Every response has a `Content-Security-Policy` that allows only our own files: no scripts or styles written in HTML. A WebSocket whose `Origin` is another host is refused.
- The account API is `POST /api/register`, `/api/login` and `/api/logout`, `/api/forgot`, `/api/reset` and `/api/confirm` for the links, `GET /api/account`, and `POST /api/account/password`, `/email`, `/confirm` (sends the link again), `/logout-others` and `/delete`, with JSON bodies. Logging out also closes the game connections of that session.
- The character API is `GET /api/characters` (with the progress and the equipped items), `POST /api/characters` (slot, class, name) and `POST /api/characters/delete` (ID and name), all for the account of the session. The database allows one character per slot, so an account has three at most.
- To enter the game a client names one of its characters, and may act once the server has answered with `entered`. Naming any other closes the connection with code 4404, and so does deleting the character in play.
- A WebSocket without a valid session is closed with code 4401 after its first message, and the client shows the login form.
- Limits, kept in memory: 30 login and registration attempts per address in 15 minutes, 100 login attempts per account, 10 new accounts per address and 30 new characters per account in an hour, 5 links per email address in an hour, and 10 confirmations with the current password per account in 15 minutes. An IPv6 /64 network counts as one address.
- Still to do: a limit on messages per connection.
- The server validates every message.
- An email address is personal data: we need a privacy policy and terms of service. Players delete their account themselves, with its characters, items and sessions. The item log stays, with nothing but numbers in it.
- No mail delivery service is chosen yet. Until `SMTP_URL` is set on the server, a forgotten password cannot be recovered.
- The repository is **public**: no passwords or keys in the code, only in GitHub Secrets and on the server.

## Deployment to well-damn.pl

1. A PR runs lint, types, tests, the build and a full trial deployment on Docker. The browser tests, which take most of the time, run only on a PR with the label `batch`, which joins several finished changes. On `main` they run too, unless they have passed on the merged PR for exactly the same files.
2. A merge to `main` builds a Docker image for x86 and ARM and publishes it to GHCR.
3. GitHub Actions deploys the image to the VPS over SSH and checks `/health`. If the new version does not start, the previous one is restored.
4. Before stopping, the server saves characters and closes the connections with code 1012, so players see that it is restarting and return by themselves.
5. A daily database backup leaves the VPS. Restoring it is tested before launch.

The one-time setup is described in [DEPLOY.md](DEPLOY.md).

### Demo on GitHub Pages

GitHub Pages serves only files, so `apps/demo` runs the server code in the player's browser: the same world, character API and migrations, with PGlite in memory instead of PostgreSQL. A local stand-in replaces the WebSocket and `fetch('/api/…')`, so the client does not know the difference, and game changes reach the demo by themselves.

- `?admin` at the end of the address makes the player of the demo an admin. Everyone plays alone there, so it can hurt nobody.
- There is one player and no login. Characters stay in that browser and never move to the real game.
- Server code that the demo uses must not need Node.js at run time. The build or `e2e/demo.spec.ts` fails if it does.
- The rows of all tables are saved as JSON in IndexedDB every 2 s. The next visit applies the migrations they were saved with, inserts them and then applies the newer migrations. The history of items is left out, because it only grows and saving it made long games stutter.
- The first visit downloads about 10 MB, mostly PGlite.
- Only one tab can be open, because two would overwrite each other's saves.
- `/DAMN/plan` works the same way with a save of its own, so it can be open next to the game. Suggestions and reactions there are seen only in that browser.

### State of the domain (2026-12-22)

- DNS is hosted at nazwa.pl. `well-damn.pl` and `www` point to `85.128.243.47`.
- The HTTPS certificate at that address does not cover `well-damn.pl`. Once the domain points to the VPS, Caddy will issue its own.
- The `MX` record points to `well-damn.pl` itself, so changing the `A` record also redirects mail to the VPS. If the domain has mailboxes, `MX` must first be set to the nazwa.pl mail server.
