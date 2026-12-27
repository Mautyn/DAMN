# Game design: Well, Damn

The numbers in this document are **starting values**. They come from a simple model and are checked by the simulator (`pnpm sim`), in which a bot of average skill plays with the real rules. The full balance test of M8 is in section 6. What people make of them is still to be seen.

The ⚑ mark means a decision that was not in the requirements and can be changed.

## 1. Theme ⚑

Grim Slavic dark fantasy with dry humour, built on the domain name: a *well* is also a hole in the ground.

The town of **Wellrim** stands around the Great Well. Someone cursed it, and now monsters from folk tales climb out of every well in the land. Wells are the portals of this world, so every passage between locations looks like one. A player who dies is "fished out" in town.

## 2. Game loop

1. Town: healing, storage, gathering a party.
2. A well leads to the **Outlands**, an open world full of monsters.
3. The farther from the starting point, the stronger the monsters and the better the loot.
4. Wells leading to dungeons open in the Outlands.
5. A dungeon is a path to a boss, the fight, a reward and a portal back to the same spot in the Outlands.
6. Teleport to town and start again.

## 3. Controls

| Action | Default |
|---|---|
| Move | WASD |
| Turn the camera | Q and E, held; Z turns it back to north |
| Aim and shoot | mouse, left button held |
| Class item | space |
| Drink a health potion | F |
| Drink a mana potion | V |
| Teleport to town | R |
| Map, and teleport to a player | M, or a click on the minimap |
| Zoom the map | mouse wheel over it |
| Interact (portal, storage, stalls) | G |
| Stats of the character | I |
| Take an item from a bag | double click on it, or drag it to the backpack or the equipment |
| Equip or take off an item, or drink an elixir | double click on it, or drag it to its slot |
| Move or drop an item | drag it between slots, or onto the game to drop it |
| Next page of the backpack, or of the chest with the mouse over it | Tab, or Shift + Tab for the previous one |
| Take or store an item at once | Ctrl (Cmd on a Mac) + left click on it in a bag or in the chest, or in the backpack while the chest is open |

The camera turns around the player as far as they like, a full turn in five seconds ⚑. A slider in the settings makes it up to three times slower or faster ⚑. The ground turns, and everything that stands on it stays upright: objects, characters, monsters and the fronts of walls. Walking and aiming follow the screen, so W always walks up. The minimap keeps north up, and a pointer on the player shows what is up on the screen.

Keys can be changed in the settings, except Tab, and Escape opens them. Ctrl, Alt and Meta cannot be chosen, because together with them other keys are shortcuts of the browser. A mobile version is outside the first release ⚑.

## 4. Classes

| Class | Role | Weapon | Weapon base | Range (tiles) | Projectile speed (tiles/s) | Shots/s | What sets it apart |
|---|---|---|---|---|---|---|---|
| **Warrior** | melee damage | sword | 31 | 3.5 | 17 | 1.6 | highest damage, has to get close |
| **Welldigger** | tank | pickaxe | 36 | 4.5 | 15 | 1.1 | most HP and defence, projectile pierces targets |
| **Archer** | ranged | bow | 25 | 9 | 22 | 1.6 | longest range and fastest projectiles |
| **Shade** | mobile assassin | daggers | 20 | 5.5 | 20 | 2.2 | fastest movement and fastest attacks |
| **Mage** | area damage | staff | 14 | 8 | 19 | 1.6 × 2 projectiles | high damage, least HP |
| **Herbalist** | support | wand | 28 | 8 | 20 | 1.5 | heals allies, weaker attack |

The weapon base is the damage of one projectile before the formulas below. The healing of the Herbalist is its class item. The two projectiles of the Mage wind around each other, so both can hit one target at any distance ⚑.

Each weapon also flies in its own way ⚑, see [Projectiles](#projectiles): the slash of the Warrior starts fast and slows down, the pickaxe returns to the Welldigger, the arrow flies straight, the dagger of the Shade speeds up, and the leaves of the Herbalist flutter. A returning pickaxe hits each target only once.

### Class looks ⚑

Each class is recognised by its head shape and one main colour, even at the smallest scale. Body width shows the role: only the tank is wide.

| Class | Head | Main colour | Body width (px) |
|---|---|---|---|
| **Warrior** | steel helmet, red plume | red | 10 |
| **Welldigger** | brass helmet, beard | brass and navy | 14 |
| **Archer** | pointed hood | green | 10 |
| **Shade** | deep hood, glowing eyes | grey with a blue scarf | 8 |
| **Mage** | tall bent hat, white beard | purple | 10 |
| **Herbalist** | flower wreath, blond hair | linen with red trim | 8 |

### Class items

Each class has its own slot for an active item. Every use costs mana, and mana alone decides how often it can be used: 1 s after a use the item is ready again, even while its effect lasts ⚑. An effect around the user then lasts longer by its whole duration, but does not get stronger. A new rain of arrows or fire works next to the earlier one. A better tier strengthens the effect but does not change the cost.

| Class | Item | Effect | Duration | Mana |
|---|---|---|---|---|
| Warrior | War Horn | a great blade flies towards the mouse, hurts and stuns monsters; then every attack is a blade that pierces and flies 2.5 tiles farther, +30% fire rate and +15% movement, half of both bonuses for nearby allies | 2 s | 33 |
| Welldigger | Lantern | three stones circle around the user, each stops one projectile and flies back at whoever fired it; draws the attention of monsters | 2 s | 33 |
| Archer | Quiver | a rain of arrows at the target spot, slows by 40%; meanwhile the bow shoots three arrows at once | 2 s | 24 |
| Shade | Cloak | a blink towards the mouse, invisible to monsters; the first attack is five daggers and +75% | 3 s | 26 |
| Mage | Tome | an explosion at the target spot, then burning ground; whatever the item kills explodes too | 2 s | 28 |
| Herbalist | Censer | heals the user and allies within 5 tiles, while thorns hurt and weaken monsters nearby | 4 s | 40 |

Details, all ⚑ until the balance tests:

- **Tiers:** each tier adds a tenth to the bonuses, slowing and healing, from tier 7 on only a fiftieth, and 18% of the tier before to damage, like that of weapons.
- **Every use has to feel strong:** something happens at once (a blade, stones out of the ground, an explosion), it works on many monsters, and each class does it in its own way. The screen never shakes.
- **Every item has to be useful against a boss:** none makes its user stand next to one, where nobody can dodge.
- **The jump** of the Shade (up to 4.5 tiles) ends at the mouse when it is closer, so the mouse next to the character means staying in place. Walls stop it, and it stops the teleport to town like a step.
- **War Horn:** the great blade flies 9 tiles at 20 tiles per second, or up to the first wall. It hurts everything within 1.4 tiles of its middle once, with a base of 40, and stuns for 0.6 s, except bosses and minibosses. As long as the horn works, attacks of the user deal 70% of the usual damage in return for the reach. The bonus reaches allies within 5 tiles at the moment of use, but not the farther attacks. Several horns do not add up: the stronger one wins, and an equal one makes the bonus last longer.
- **Lantern:** draws all monsters within 8 tiles, except those on their way home. A stone also stops what a projectile would do besides the damage. It flies at the monster closest to the shooter, up to 9 tiles away and not through walls, and 0.3 s later hurts everything within 1.3 tiles with a base of 16. Stones left at the end fly at the closest monster, and those left at the next use all fly together at the one closest to the mouse. Without a monster in reach they fall to the ground.
- **Quiver:** up to 9 tiles away, radius 2 tiles, two hits per second with a base of 20. Each attack during the rain has 2 more arrows, and every arrow deals half of the usual damage.
- **Cloak:** an attack ends it. The first attack has 4 more daggers. All of them pierce, and each deals half of the damage with the bonus. A kill with it gives back 15 mana, once for each use. The bonus waits for the first attack, also after the cloak ends. Monsters that chased the player stop and look around, and go home if nobody turns up.
- **Tome:** up to 8 tiles away, radius 2 tiles. The explosion has a base of 45, and the ground then burns once per second with a base of 12. Each monster killed by any of it explodes 0.15 s later with a base of 30 within 1.8 tiles, which can go on from monster to monster, up to 12 times for each use.
- **Censer:** restores 30% of full HP over the whole duration. Once per second thorns hurt the 5 nearest monsters within 4.5 tiles with a base of 26, and each of them gives everyone healed 0.5% of full HP more. For 2 s those monsters take 15% more damage from everyone, bosses too. The strongest weakness counts, they do not add up.
- Arrows and fire come from above, so walls do not stop them. A spot out of range moves closer.
- Class items do not work in town. Death and going to another place end the effect.

### Mana and potions

Details, all ⚑ until the balance tests:

- **Mana** grows with the level, see the table below. Everyone regains 2% of full mana per second. Whatever restores full HP (a new level, a safe place, coming back after death) also restores full mana.
- Full mana is enough for 3 to 4 uses in a row on level 1. Whoever uses the item as soon as it is ready runs out of mana in 3 to 5 s on level 1 and in 6 to 11 s on the highest level. Without potions an item can then be used every 12–17 s on level 1 and every 6–9 s on the highest level, so in the long run no effect lasts more than about half of the time.
- **Potions** are red (health) and blue (mana). A character carries up to 6 of each, apart from the backpack, and starts with 2 of each. They stay with the character after leaving the game.
- A health potion restores 40% of full HP at once and a mana potion 50% of full mana. Between two potions of any kind there is 1 s. A potion that would change nothing is not used up.
- Monsters leave them behind for each participant separately: a regular one with a chance of 8%, a mighty one with 16%, an elite with 60%, the leader of a group with 40%, its small ones with 6%, a miniboss and a boss always. Both kinds are equally likely, and luck does not matter.
- Walking over a potion picks it up. One that does not fit stays on the ground for 2 minutes, like items.

### Stats

HP, MP (mana), ATK (damage), DEF (reduction), SPD (movement, tiles/s), DEX (fire rate), VIT (regeneration).

| Class | HP 1→50 | MP 1→50 | ATK 1→50 | DEF 1→50 | SPD 1→50 | DEX 1→50 |
|---|---|---|---|---|---|---|
| Warrior | 150→1500 | 100→160 | 12→84 | 6→78 | 6.6→8.8 | 10→60 |
| Welldigger | 170→1395 | 100→160 | 12→69 | 8→78 | 6.4→8.5 | 8→48 |
| Archer | 110→950 | 100→180 | 12→84 | 2→38 | 7.0→9.5 | 12→75 |
| Shade | 115→1130 | 100→180 | 11→81 | 3→65 | 7.5→10.2 | 14→85 |
| Mage | 90→900 | 120→240 | 15→104 | 1→36 | 6.7→9.0 | 11→68 |
| Herbalist | 105→791 | 120→240 | 10→80 | 2→25 | 6.8→9.1 | 10→60 |

The stats of level 50 are the **base limit** of a class: levels give no more than that. Only elixirs, see below, and equipment go beyond it.

**Speed and dexterity** have to be felt ⚑: up to level 50 a class becomes about a third faster and shoots 50 to 80% more often than on level 1, and 60 to 110% more often with all elixirs. Before, levels added only 8 to 10% and 18 to 30%, which nobody noticed.

Each level adds the same amount. DEF excludes armour, which gives 2 DEF per tier at first and 6 at the end. Until VIT is tuned, everyone regains 1% of full HP per second ⚑.

### Elixirs ⚑

An elixir gives the character who drinks it a permanent point in one stat. It does not disappear on death. All numbers are starting values:

| Elixir of | Health | Mana | Attack | Defence | Speed | Dexterity |
|---|---|---|---|---|---|---|
| One gives | +10 | +5 | +1 | +1 | +0.1 | +1 |

**Limits:** every class can drink 100 of them in total, most for the stats it lives by. The second table shows the highest stats without equipment, on level 50 with all elixirs.

| Class | Health | Mana | Attack | Defence | Speed | Dexterity |
|---|---|---|---|---|---|---|
| Warrior | 25 | 10 | 25 | 17 | 7 | 16 |
| Welldigger | 35 | 12 | 15 | 20 | 8 | 10 |
| Archer | 14 | 14 | 20 | 12 | 14 | 26 |
| Shade | 14 | 12 | 20 | 12 | 16 | 26 |
| Mage | 14 | 22 | 26 | 10 | 12 | 16 |
| Herbalist | 22 | 26 | 16 | 12 | 12 | 12 |

| Class | HP | MP | ATK | DEF | SPD | DEX |
|---|---|---|---|---|---|---|
| Warrior | 1750 | 210 | 109 | 95 | 9.5 | 76 |
| Welldigger | 1745 | 220 | 84 | 98 | 9.3 | 58 |
| Archer | 1090 | 250 | 104 | 50 | 10.9 | 101 |
| Shade | 1270 | 240 | 101 | 77 | 11.8 | 111 |
| Mage | 1040 | 350 | 130 | 46 | 10.2 | 84 |
| Herbalist | 1011 | 370 | 96 | 37 | 10.3 | 72 |

**Bosses and minibosses** always leave an elixir, in every zone. The harder the fight, the rarer the stat ⚑:

| Difficulty | Who | Always one of | Chance of a second one |
|---|---|---|---|
| Easy | Upir, Werewolf, Straw King, Grave Glutton, Amanita Queen, Drowner King | speed, dexterity | – |
| Hard | Bog Hag, Ash Smith, Elder Oak, Great Weaver, Lantern Keeper, Lady Midday, Striga Mother | attack, defence | 25% |
| Deadly | Bone Priest, Zmey Gorynych, Mother of Nightmares, Koshchei the Undying, Bies of the Well, both secret bosses | health, mana | 40% |

Both stats are equally likely, for the second elixir too. So a deadly boss leaves a single one of health or of mana in 60% of kills, two of health in 10%, two of mana in 10% and one of each in 20%.

**Other monsters** leave them only in the two farthest zones, the Cinderlands and the Blacklands, including their lairs and dungeons. All six are equally likely there.

Every participant gets a roll of their own, and luck does not matter.

| Monster | Blacklands | Cinderlands |
|---|---|---|
| Regular | 1% | 0.5% |
| Mighty | 2% | – |
| Minion | 0.3% | 0.15% |
| Leader of a group | 5% | 2.5% |
| Elite | 10% | 5% |

- An elixir lies in a bag, where it counts as rare, is picked up like an item and takes a slot of the backpack. It can also wait in the chest of the vault for another character of the account.
- Once chosen, its description has the button **Drink**. It works on every level, also before 50, and in every place. One that the class can no longer drink is not used up.
- The character window shows next to each stat how many elixirs of it were drunk and how many there can be, and under the mouse both limits of the stat.
- The balance simulator plays without elixirs, so its numbers are those of a character who has not found any. What they and rare items change is in [Difficulty and equipment](#difficulty-and-equipment-).

### Formulas

- Player damage: `weapon_base × 1.18^tier × (0.5 + ATK / 50)`
- A new tier of any item with damage is always worth 18% ⚑. Before, each added 22% of tier 0, which was only 5% at the end, and nobody noticed.
- Reduction: `max(15% of damage, damage − DEF)`, so no target is immune
- Fire rate: `base × (1 + DEX / 75)`

The weapon bases in section 4 follow from the times to kill in section 6 ⚑. From the quickest killer to the slowest: Warrior, Mage (level with the Warrior at the end), Shade, Archer, Herbalist, Welldigger. The times assume that every projectile hits one target, so the pickaxe catches up when it pierces several.

## 5. Levelling

The maximum level is 50. After that, progress comes from equipment and ranking.

- XP to the next level: `0.3 × L³ + 5 × L² + 32 × L`, rounded. The first level takes 3 kills, the tenth about 19 and the last one about 190 ⚑
- XP from a regular monster: `10 + 5 × level`. Elites, leaders of groups and mighty monsters give more, minions less, see section 6
- Everyone who took part in a fight gets the XP, without splitting it, so playing together pays off ⚑
- Taking part means having hurt the monster, drawn it with the Lantern or healed someone who takes part, since it was last at full health at its spawn point ⚑
- A monster more than 5 levels below the player gives less and less XP and points: 15% less for each further level, 10% at minimum ⚑
- A new level restores full HP and mana ⚑
- A new level is celebrated around the character for about a second: a gold ring on the ground, rising sparks and the words "Level up!". Only the player sees their own ⚑
- The XP of every kill rises above the character for about a second, such as "+15 XP". Kills shortly after each other stand in a column, the newest at the bottom, and those of the same moment are added up. Only the player sees their own, and on the maximum level there is nothing to show ⚑

| Level | 5 | 10 | 20 | 30 | 40 | 50 |
|---|---|---|---|---|---|---|
| Fights won | 16 | 61 | 252 | 640 | 1223 | 2009 |
| Total time | under 1 min | about 2 min | about 14 min | about 40 min | about 1.4 h | about 2.3 h |

The times come from the balance simulator, whose bot fights alone whatever it meets on its own level in the Outlands outside the lairs: single monsters, elites and groups, each of which counts as one fight. They include walking, but not the faster roads, healing and drinking the potions it finds. They are the mean of the classes. People are slower than the bot, above all at the start. The start is meant to be quick and the last levels long ⚑.

## 6. Monsters

| Level | HP | DEF | Projectile damage | XP | Time to kill, 1 on 1 | Hits to kill the player |
|---|---|---|---|---|---|---|
| 1 | 35 | 1 | 7 | 15 | 0.9–1.1 s | 16 (Mage) – 171 (Welldigger) |
| 10 | 102 | 8 | 30 | 60 | 1.2–1.6 s | 18 – 100 |
| 20 | 309 | 19 | 69 | 110 | 1.5–2.2 s | 12 – 47 |
| 50 | 3617 | 111 | 182 | 260 | 1.8–2.9 s | 13 – 44 |

These are monsters of the Outlands. The last two columns assume that nobody misses or dodges and that the player wears basic items of the tier usual for the level, `0.3 × level`, in all four slots.

Formulas: HP `70 × (1 + 0.1 × (L−1) + 0.013 × (L−1)²) × place × rank × items`, damage `(12 + 3.3 × (L−1)) × place × beginning × items`, DEF `0.8 × L × items`. The 70 and the 12 are the designed HP and damage of a typical monster. A species with other values grows in the same proportion.

**Place** decides where the game is hard ⚑. In the Outlands monsters die quickly and come in numbers. Dungeons up to level 10 are about as easy, and from there the difficulty rises with the square of the way to level 44, so most of it is in the three dungeons of the Blacklands. Bosses throw so much at once that they are deadly with less damage:

| Part of the design | Outlands | Dungeon, level 1–10 | 20 | 30 | 39 | 44–50 |
|---|---|---|---|---|---|---|
| HP | 50% | 60% | 65% | 81% | 104% | 120% |
| HP of a boss | – | 80% | 84% | 97% | 116% | 130% |
| Damage | 85% | 85% | 87% | 94% | 103% | 110% |
| Damage of a boss | – | 85% | 86% | 90% | 96% | 100% |

**Regular monsters of the hardest dungeons** ⚑, from level 44 on and also in the levels below them, have only 60% of this HP and deal 120% of this damage, so 72% and 132% of the design. There are many of them on the way to the boss, and it used to take an archer more than 20 hits to kill one that was no danger. Elites, bosses and the helpers that bosses call stay as in the table.

XP does not depend on the place.

**Beginning:** new characters have few items, but meet whole packs of quick monsters. So on level 1 monsters deal 65% of the damage above, in dungeons too, and it grows evenly to all of it on level 20 ⚑.

**Items** ⚑: monsters keep up with the basic items that are usual for their level, tier `t = 0.3 × L` up to 15, so whoever wears those fights as long as before items became stronger, and everything better is a pure gain. HP and DEF are multiplied by `1.18^t / (1 + 0.22 × t)`, which is 0.93 to 1 up to level 16, 1.2 on level 27 and 2.8 on level 50. Damage grows evenly with the tier, up to 23% more on level 50.

**Rank** lowers the HP of the strong ones on every level, so that no fight in the open drags on ⚑: elites and leaders of groups have 60%, minibosses 75%, mighty monsters 80%, and everybody else all of it. Their XP does not change either.

**Pace:** the speeds and pauses in the table of monsters are designed values too ⚑. Monsters walk 12% faster than that. Projectiles fly 25% faster and attacks come 18% more often, but only 6% and 4% for bosses, whose arenas are full of projectiles with gaps to find.

### Difficulty and equipment ⚑

The hardest dungeons are meant for a party, or for someone who has collected rare items and elixirs. Fights won alone, with 3 potions of each kind, the mean of the six classes of the simulator with 32 fights each for basic items, 24 for rare and 8 for collector items:

| Equipment on level 50 | Mother of Nightmares | Koshchei the Undying | Bies of the Well |
|---|---|---|---|
| Basic items, no elixirs | 99% | 91% | 84% |
| Rare items, half of the elixirs | 100% | 100% | 100% |
| Collector items, all elixirs | 100% | 100% | 100% |

The first row has the level of the dungeon and its usual items. A party of four wins all of these fights in every row.

With rare items these bosses are quick work: the Bies takes about 45 s instead of 2 to 3 minutes and 16 to 87% of the full HP of a player, and no class needs a potion. The challenge for such equipment are the [levels below](#deeper-and-deeper-) and the [secret bosses](#secret-bosses-).

**Every class can win** ⚑. Defence is subtracted from each hit, so it is worth far more to whoever already has a lot of it. The Mage, the Archer and the Shade used to lose almost every fight against the last two bosses in basic items and have more HP and DEF on high levels since then. The Warrior and the Welldigger got a little DEF, and the Bies of the Well throws weaker projectiles (11.5 instead of 12). Being faster and shooting more often, see [Stats](#stats), then helped everyone:

| Basic items, fights won | Warrior | Welldigger | Archer | Shade | Mage | Herbalist |
|---|---|---|---|---|---|---|
| Koshchei the Undying, before | 96% | 100% | 4% | 4% | 0% | 88% |
| Koshchei the Undying, now | 100% | 100% | 84% | 81% | 91% | 88% |
| Bies of the Well, before | 0% | 42% | 0% | 0% | 4% | 100% |
| Bies of the Well, now | 44% | 100% | 94% | 78% | 91% | 100% |

**What better items are worth** ⚑ on level 50, against wearing basic items of tier 15 in all four slots. "Survival" is how many hits of a regular monster a player withstands. The rare items are the first of each kind in the tables of section 8:

| All four slots | Warrior | Welldigger | Archer | Shade | Mage | Herbalist |
|---|---|---|---|---|---|---|
| Tier 14, damage | 82% | 82% | 82% | 80% | 79% | 82% |
| Rare items, damage | × 3.9 | × 4.9 | × 3.5 | × 3.2 | × 2.8 | × 3.2 |
| Rare items, survival | × 1.4 | × 1.4 | × 1.1 | × 1.3 | × 1.1 | × 1.2 |
| Curse of the Well, damage | × 5.4 | × 5.7 | × 5.6 | × 5.9 | × 5.8 | × 5.6 |
| Curse of the Well, survival | × 1.7 | × 1.7 | × 1.9 | × 2.3 | × 1.9 | × 1.8 |

Before, one tier was worth 6 to 7% of the damage, rare items 1.4 to 2.3 times the damage, and the set 1.6 times.

### Agreed ranges ⚑

`pnpm sim` lets a bot of every class fight on every level with the code of the server and prints a report. CI runs it too, shows the report in the summary of the run and warns about anything outside these ranges. The ranges are in `tools/sim/src/ranges.ts`.

| What | Range |
|---|---|
| Fights won against each regular monster of the own level | at least 90% |
| Length of such a fight | 0.1–7 s |
| HP it costs on average | at most 30% |
| Hits of a regular monster that kill a player, on paper | 5–180 |
| Everything up to level 50, the mean of the classes | 2–4.5 h |
| Fighting up to level 50, the slowest class against the fastest | at most 2.6 × |
| Everything up to level 20, each class against the mean of all | at most 25% more or less |
| Deaths of a beginner up to level 10 | at most 1 |
| Fights won alone against an elite or a group, without potions | at least 75% |
| Fights won alone in a lair, with 3 potions of each kind | at least 60% |
| Fights won by a party of four against a boss, with 3 potions of each kind | at least 75% |
| Mean tier of the items found on the way against the usual one | from 1.8 below to 2.5 above, because a rare item counts as three tiers more |

Weapons with a short range get their users hit much more often, so the Warrior, the Welldigger and the Shade gain more HP or DEF per level than the others ⚑. For the same reason the aimed fans of elites and minibosses are wide enough for only one projectile to hit someone close by.

The beginner is the same bot with slower reactions, who overlooks more than half of the projectiles and aims worse.

### The full balance test ⚑

The test added groups, lairs, bosses and a beginner to the simulator, which knew only single monsters on open ground before. These numbers changed:

| What | Before | After | Why |
|---|---|---|---|
| Great bies | 290 HP, 14 damage, fans 0.25 rad apart every 1.1 s | 260 HP, 12 damage, 0.3 rad, 1.3 s | the Warrior lost about half of the fights with its group and died about 50 times on the last ten levels |
| Fans of the great toad | 14 damage | 12 | they cost the Warrior about 90% of the HP |
| Werewolf | 850 HP, claws with 12 damage, 0.25 rad apart | 750 HP, 10 damage, 0.3 rad | its lair was harder than those of the next two zones: the Mage won 36% there and the Shade 50% |
| Bone Priest | 12 damage | 10 | the Herbalist won 21% in its lair, the Mage 64% |
| Guards of a lair come back after | 30 s | 90 s | whoever kills slowly and fights by the door met the same guards again and again. Later 3 minutes, like every other monster |
| Shade on level 50 | 50 DEF | 58 DEF | it lost up to 28% of the fights with a zmey |
| Herbalist on level 50 | 74 ATK | 80 ATK | the longest fights with elites, groups and in lairs of the ranged classes |
| Welldigger on level 1 | 10 ATK | 12 ATK | the slowest way to level 20, 22% longer than the mean |

After that a person played the game twice. First they found the monsters too tough for their number, and their levels rising too fast with the distance. That counts for more than the bot, so monsters near the start lost HP, and the levels in the Outlands rise more slowly and mix more, see section 7. Then they still reached monsters that were too strong too soon, so every zone became twice as wide, and the monsters live farther apart. Leaders of groups and other tough monsters still took too long to kill, so they lost HP by rank, see above. The toad went from 120 to 95 HP and the leshy from 110 to 90. In the simulator a fight with an elite is now about 40% shorter, one with a group 17 to 53% and a lair 3 to 46%. The hardest zone lost its small monsters, see [mighty monsters](#mighty-monsters).

Later the same person asked for a faster game with its difficulty in the dungeons. That brought the places, and the pace above, more monsters in the Outlands, and faster players and projectiles.

The result of all of it, for the bot of average skill:

| | Warrior | Welldigger | Archer | Shade | Mage | Herbalist |
|---|---|---|---|---|---|---|
| Time to level 20 | 12 min | 17 min | 14 min | 15 min | 12 min | 15 min |
| Time to level 50 | 1.9 h | 2.5 h | 2.0 h | 2.1 h | 2.6 h | 2.6 h |
| Fights won in the lairs, the worst zone | 100% | 100% | 100% | 100% | 100% | 100% |

- To level 20 no class is more than 25% off the mean.
- The Herbalist spends about 1.9 times as much time fighting as the Warrior up to level 50. The Warrior heals longer, so everything together differs less.
- A beginner reaches level 10 in 2 to 4 minutes without dying.
- Alone and with basic items every class beats the bosses up to level 39 in at least 85% of the tries. Those above are harder, see [Difficulty and equipment](#difficulty-and-equipment-). A party of four wins every time.
- A party of four needs 26 to 112 s for a boss, in spite of the additional HP, and one player 32 to 235 s.
- Regular monsters of the three dungeons of the Blacklands, room by room, alone with basic items of the level and 3 potions of each kind: the bot kills 16 a minute, 9 before they got less HP and more damage. It gets through twelve rooms in 64% of the tries, 52% before. The Warrior got through in only 40%, because it fought from close by, and the Welldigger in 95%. With the attacks that fly farther and the stones instead of protection both get through in about 67%, like the Archer; the other three in 57 to 62%. With rare items and half of the elixirs nearly everyone gets through, as before.
- Not measured: whole dungeons with elites on the way to the boss, and parties outside the arenas.

### Behaviour

1. **Idle:** the monster wanders around its spawn point.
2. **Chase:** a player entered its detection range, 8 tiles by default ⚑.
3. **Fight:** the monster keeps the distance typical of its kind, backing away at 40% of its speed, and shoots its own pattern, as long as no wall is in the way. The first shot comes at least 0.3 s after it gets in range ⚑.
4. **Return:** the player got more than 14 tiles away, or the monster strayed more than 20 tiles from its spawn point. It goes back without stopping or chasing anyone who does not hit it, but keeps shooting at the closest player in range of its attacks, as long as no wall is in the way. It does not charge on the way ⚑.

A monster hit from beyond its detection range chases whoever hit it ⚑. One hit on its way home does the same, but only within half of its leash, or it would run back and forth at the end of it ⚑.

**Healing** is slow, so a monster that got away is still wounded when the player comes back. It starts 5 s after the last hit, only while the monster is idle or on its way home, and restores 2% of full HP per second, which is 50 s from nearly dead to full ⚑. A new fight stops it, and the wounds stay.

**Warning** ⚑: before every attack a monster lights up in yellow, more and more, and holds the first picture of its attack. That takes 0.35 s for those that fight from up to 3 tiles away, whose projectiles arrive almost at once, and 0.2 s for the others. It is a part of the pause between attacks, so nobody attacks less often than before, and attacks in quick succession share one warning. Whatever stuns, holds or pushes the monster stops the attack, and then the warning starts again. Bosses do not have it: they have warnings of their own, see section 7.

**Shots that lead** ⚑: in dungeons, monsters from level 20 on aim every other volley at where the player will be if they keep walking the same way. Before, holding one key to run around them was enough, in the hardest dungeons too. Bosses and their helpers do not do it, nor does anyone in the Outlands. In the simulator someone who only runs in circles around three monsters of the House of Nightmares now loses 2 to 6 times as much HP as someone who dodges, except for the Archer, who kills them before it matters:

| Full HP lost | Warrior | Shade | Mage | Herbalist | Archer |
|---|---|---|---|---|---|
| Running in circles, before → now | 30 → 63% | 23 → 102% | 0 → 10% | 0 → 66% | 0 → 1% |
| Dodging, before → now | 25 → 17% | 56 → 47% | 5 → 5% | 8 → 10% | 2 → 2% |

The give-up range is larger than the detection range so that a monster does not flicker between states at the boundary.

**Drowner:** slow (5 tiles/s), fights from 4 tiles away. Its pattern is two single droplets and then a fan of three ⚑.

**The others** ⚑ differ in speed, distance and pattern:

| Monster | Way of fighting |
|---|---|
| Ghoul | slow, strong single hits from up close |
| Raven | fast and weak, pairs of shots from afar |
| Wolf | runs up and bites quickly |
| Toadstool | hardly moves, rings of slow spores |
| Leshy | tough, wide fans of five |
| Kikimora | tight groups of three |
| Wisp | keeps away, slow projectiles all the time |
| Toad | very tough and slow, fans of four |
| Striga | fast, two claws from up close that close like pincers |
| Noon witch | sickles that come back, then a ray of sun straight ahead |
| Ember skull | rings of sparks |
| Bies | comes close, two fans and a ring |
| Mora | pairs of very fast projectiles from afar |
| Likho | dense fans of weak projectiles that leave little room |

**Minibosses** live only in lairs and in [wells that overflow](#wells-that-overflow-), see section 7.

**Elites** have 2.5 to 4 times the HP of a regular monster and give 4 to 6 times its XP (their designed HP divided by 70 ⚑), see one tile farther and mix fans with rings.

### Groups

Some monsters live in groups of one **leader**, 24 × 24 pixels large, and 3 to 5 **minions**, smaller than any other monster. Each zone but the Blacklands has its own group ⚑.

| Zone | Leader | Minions | The leader's way of fighting |
|---|---|---|---|
| Meadows | great ghoul | lesser ghouls | swipes with both arms, then a ring |
| Deepwood | great wolf | lesser wolves | two double bites and a wide howl |
| Mire | great toad | lesser toads | very wide fans, then a ring |
| Cinderlands | great ember skull | lesser ember skulls | two dense rings, then fire straight ahead |

| | HP | Projectile damage | XP | Basic item | Rare item |
|---|---|---|---|---|---|
| Leader | 1.5 to 2.5 times a regular monster of its kind | 10–14 on level 1 | × 3 | 35% | 1.5% |
| Minion | a third to a half | 5–6 on level 1 | × 0.4 | 4% | – |

- All multipliers are ⚑. A whole group gives as much XP as 4 to 5 regular monsters and takes less time to kill than they do.
- Whoever attacks or meets one of them has the whole group to fight. Each of them gives up and goes home on its own.
- In a fight they keep about a tile apart, so that each can be seen and hit.
- A killed member comes back after 3 minutes, like every monster, but never into a fight that its group is still in ⚑.
- Groups take the place of 6–8% of the regular monsters, and of 12% in the Meadows, where there would be hardly any otherwise. None live within 40 tiles of the starting point ⚑.

### Mighty monsters

In the open part of the Blacklands, the farthest zone, there are no groups, no visitors and none of its small monsters. Only mighty ones live there, 24 × 24 pixels large, each on its own ⚑:

| Monster | Designed HP | Way of fighting |
|---|---|---|
| Great bies | 150 | two fans of five, then a ring |
| Great mora | 115 | two quick volleys of three needles, then a ring that turns |
| Great likho | 135 | wide fans of seven and six that wave, then a ring of eyes |

- They are designed with 1.5 to 2 times the HP of the regular monster they resemble and give 1.7 times its XP. In the simulator a fight with one on level 50 takes 2 to 6 s ⚑.
- Their homes are at least 9 tiles apart, and usually farther than they see, so a player mostly fights one at a time ⚑. There is one per about 260 tiles of ground.
- The elite of the zone, Koshchei, lives among them.
- The bies, the mora and the likho still visit the Cinderlands, and guard the shrines.

### The runaway treasurer ⚑

A stooped old man in a red hood, with a sack of gold bigger than he is. He never fights. Players chase him, and he loses his loot on the way.

- **He comes** to every player after 4 to 7 minutes in the Outlands, counted together from all visits. He appears out of sight and sneaks up. Everyone within 30 tiles shares him, so a party does not meet more of them. He never comes to anyone within 18 tiles of the starting point.
- **He runs** as soon as a player is 7 tiles away or hits him: for 2.5 s at 110% of the speed of the slowest class, and then for 2 s at 35%, out of breath. So every class catches up with him. He runs around what stands in the way, and rather along the zones than into the next one. With nobody within 10 tiles he stands and waits.
- **His sack** loses a piece with every 20% of his HP. A piece is an item like those of a regular monster or a potion, half of the time each, and 3 groats. Whoever kills him gets all four pieces, also with a single hit, and what is left at the bottom: an item of the best tier, a potion, 40 groats, 10% for a rare item and 10% for an elixir where elixirs drop. Groats grow by 10% of these numbers per level. Everyone who hurt him has their own loot.
- **He gets away** 30 s after the first fright, into a hole in the ground, and leaves only the words “Tax free”.
- He has the level of the place where he appears, about 3 times the designed HP of a regular monster, the XP that goes with it and 3 times its points. In a simulation of the chase alone, with nobody else around, every class usually catches him in 7 to 21 s with the usual items of its level.
- His sack jingles as he runs, so he can be heard before he is seen.

### Projectiles ⚑

A projectile has a look and a motion, and any weapon, monster or boss can combine them freely. Speeds are averages, so a motion never changes how long a flight takes.

| Motion | How it flies | Who uses it |
|---|---|---|
| Straight | at an even speed | drowner, wolf, Archer |
| Dart | speeds up to 1.5 times its speed | raven, mora, vodyanoy, Shade |
| Heave | starts 1.5 times as fast and slows down | ghoul, zmey, bies, Warrior |
| Settle | almost stops at the end and hangs in the air | toadstool, toad |
| Weave | a narrow wave, two make a braid | leshy, kikimora, Mage, Herbalist |
| Snake | a wide wave | wisp, likho |
| Swirl | curves to one side, so a ring turns like a wheel | scarecrow, ember skull |
| Cross | neighbours curve towards each other | striga, borovoy, Koshchei |
| Boomerang | there and back along one line | Koshchei, Welldigger |
| Loop | out on one side and back on the other | noon witch |

Members of a group shoot like the regular monster they resemble, and the monsters of a dungeon mostly like the one that opens it. Each species has its own shapes, such as bones, feathers, sickles, thorns, bubbles, tridents, claws, eyes and skulls.

The colour of a projectile fits whoever shoots it. All of them share an almost white core in a vivid ring, and nothing else in the game has these colours, so the brightness says that it hurts, and the shape and the colour say who shoots:

| Colour | Projectiles | Who uses them |
|---|---|---|
| Blood red | fangs, claws, horns | wolves, upir, werewolf, strigas, bies |
| Poison green | slime, thorns, evil eyes | toads, bog hag, leshy, borovoy, likho |
| Water blue | droplets, bubbles, tridents | drowner, vodyanoy, Drowner King |
| Fire orange | sparks, flames | ember skulls, zmey, ash smith, bies |
| Nightmare violet | needles, feathers, spores | mora, raven, Striga Mother, toadstool, borovoy |
| Yellow | bones, sickles, beaks, rays of sun | ghouls, scarecrow, noon witch, kikimora, bone priest |
| Ghostly teal | wisps, skulls | wisp, Koshchei, bone priest, bog hag |

Bosses and minibosses mix a few of them, and then each colour is a different attack.

**Speed:** 5.8 tiles/s at most, while the slowest class moves at 6.4. An automated test guards this rule. A short charge with a visible warning is an allowed exception ⚑.

## 7. World

### Wellrim (town)

- A safe zone: no monsters and no shooting. Entering heals to full.
- Players see each other. The town has the well to the Outlands, the storage building, the ranking board and the [Moot Hall](#moot-hall-and-daily-missions-). The first three stand in front of the place where players enter ⚑.
- It is a 49 × 40 tile clearing in a dead forest. Lamps and lit windows show where people still live. The other houses are boarded up and stand next to a graveyard ⚑.
- A night market fills the square: four stalls, garlands of lights and pennants between the lamps, rings of stones around the Great Well, an inn, a smithy, lindens and flower beds. The whisperer sells potions and the cloth merchant dyes, see [Groats](#groats-); the other two stalls are only decoration ⚑.
- Each stall has its own seller, who looks like none of the classes: a baker in a white kerchief, an old whisperer with potions, a cloth merchant with a big moustache and a gardener in a straw hat. Now and then they hold up their goods ⚑.
- **Groats** ⚑ are the coins of the game. All characters of an account share them, and neither death nor deleting a character takes any away. The top right corner shows how many there are in town, in the vault and in the Moot Hall, where nobody fights, and elsewhere for 3 s after some were earned. See [Groats](#groats-).
- The middle of the square stays free. Flowers and the cat never stand in anyone's way ⚑.
- A ginger cat with a white chest lives in the market. Every 40 seconds it goes somewhere else: to a lamp, or up onto a bench, a stall, the ranking board, a crate or the roof of a house. There it sits, washes itself, lies down or naps, and it stretches before it goes ⚑. All players see it in the same place.
- Teleporting to town works from every location and takes 1.5 s to charge, during which the player can die ⚑. Without the charge, death would hardly ever happen. Walking stops it, and pressing the key again starts it from the beginning. The player can shoot meanwhile ⚑.
- **Teleport to a player** ⚑: in the Outlands, the [map](#12-screens-and-ui) lists everyone else in the same copy, and choosing one teleports there. It works for all players, not only for the party.
  - It charges for 1.5 s like the one to town and ends where the other one is by then. Walking and a fight stop it, and so does the other one's death or departure.
  - It does not start in a fight, which lasts 5 s after the last hit or while a monster chases the player, nor for 10 s after the last one. The teleport to town does, so that remains the way to flee.
  - For 2 s after arriving monsters neither see nor hit the player. Attacking ends that at once.
  - There is no limit of levels: a new character may join a strong one, at its own risk.
  - It does not work in dungeons, where it would lead past the shut doors of the bosses, nor into them.
- The Great Well has a shingled roof with carved ends, a windlass with a bucket, and runes in its wall that glow in turn ⚑. The same picture stands at every permanent well.
- Going through a well takes no time. The well at the starting point of the Outlands leads back to town ⚑.

![Wellrim](images/town.png)

### Vault

A separate location reached from town through a round door that is a well set in a wall ⚑. The chest has 6 pages of 24 slots, up to 9 with those [bought for groats](#groats-), and is shared by all characters on the account, so it is how items move between them.

- The vault is a small hexagonal treasury: the chest on steps with a rug before it, a shelf across from a rack of weapons, old armour, gold and sacks in the light of braziers. The sides balance each other but are not mirror images ⚑. The way back to town is a small hatch in the floor across from the chest ⚑. It is not a well, so that nobody takes it for the way to the Outlands. All of that is only decoration ⚑. It is as safe as the town: no monsters, no shooting, entering heals to full ⚑. Like the town it is shared, so players see each other there, and each sees only the chest of their own account ⚑.
- The interaction key opens the chest next to the player. An item is dragged to and from it. A double click takes one out, Ctrl and a click also put one in, and walking away closes the chest ⚑.
- A click on the numbers below the slots turns the pages, and so does Tab while the mouse is over the chest, also with an item in hand. Ctrl and a click put an item on the open page, or on the first one with room when that page is full ⚑.

### Moot Hall and daily missions ⚑

A big timber house at the edge of the square, with a separate location inside, like the vault. It is as safe as the town. Behind his desk sits the **reeve** of Wellrim, an old man with a ledger, who gives out missions. The interaction key next to him opens the window with them. The mat in front of the door leads back to town.

- Every character gets three missions a day: an easy, a medium and a hard one. They start by themselves, so nobody has to visit the reeve first.
- New ones come at midnight UTC. What was not finished or not collected by then is gone.
- Missions fit the level the character had when it got them. Characters of a similar level get the same ones, so a party can do them together.
- Every monster counts for each participant, by the same rule as XP. A short notice says when a mission is done. The reward waits with the reeve.
- What exists now are missions to kill monsters: of one kind, of one zone (its dungeons count too) or bosses. There are seven for each zone, all in `packages/shared/src/quest.ts`.

**The rewards and the requirements are not agreed yet.** These are placeholders to try the missions with:

| Mission | Example on level 20 | XP, of what the next level takes | Potions | Groats |
|---|---|---|---|---|
| Easy | 12 kikimoras | 10% | 1 health | 60 |
| Medium | 40 monsters in the Mire | 15% | 1 health, 1 mana | 120 |
| Hard | 4 vodyanoys | 25% | 2 health, 2 mana | 240 |

Potions that do not fit lie next to the player.

### Groats ⚑

Groats come from fighting and pay for comfort and looks. Equipment is never for sale, so the best of it still has to be found. **The amounts are a first guess to be tuned after playing.** Each kind of amount is in one table: `COINS` for kills, `QUEST_REWARDS` for missions and `WARES` for prices, all in `packages/shared/src`.

| Killed | Chance | Groats on level 0 | On level 20 | On level 50 |
|---|---|---|---|---|
| Regular monster | 25% | 3 | 9 | 18 |
| Minion | 10% | 2 | 6 | 12 |
| Mighty monster | 50% | 4 | 12 | 24 |
| Leader of a group | 100% | 6 | 18 | 36 |
| Elite | 100% | 10 | 30 | 60 |
| Miniboss | 100% | 40 | 120 | 240 |
| Boss | 100% | 100 | 300 | 600 |

- The amounts grow by a tenth per level of the monster, and those of missions, 20, 40 and 80, by a tenth per level of the character.
- Everyone who took part in the fight gets a roll of their own, and like points the amount shrinks when the monster is far below the level of the player. Groats go straight to the account, so there is nothing to pick up.

| For sale | Where | Price |
|---|---|---|
| Health or mana potion | the whisperer | 25 |
| Dyes Moss, Rowan and Well Water | the cloth merchant | 400 each |
| Dyes Amber and Plum | the cloth merchant | 1,000 each |
| Dye Bone | the cloth merchant | 2,000 |
| Dye Cursed | the cloth merchant | 6,000 |
| Pages 7, 8 and 9 of the chest, in this order | the chest | 1,500, 4,000 and 8,000 |

- The interaction key next to a stall opens its window. Potions go to the character, and nobody carries more of them than otherwise.
- **Dyes** colour the clothes of a character and everyone sees them. A dye is bought once for all characters of the account, and each of them wears one or its usual colours. A dye that looks like the usual colours of a class is not offered to it. Cursed keeps changing its colour.
- Everything costs 24,700 groats without the potions. In the balance simulator, one journey each of four classes to level 50 with the faster game brought about 16,000 to 18,000, without lairs, dungeons and missions. Only about 700 of that comes before level 20, enough for the first dye.

### Outlands (open world)

A 1024 × 1024 tile map with the starting point in the centre. The levels of the monsters depend on the distance from the start:

| Zone | Distance | Levels at the inner border | Levels at the outer border | Mood |
|---|---|---|---|---|
| Meadows | 0–80 | 1 | 2–6 | withered grass, dead trees, graves, the first drowners |
| Deepwood | 80–180 | 2–6 | 9–15 | forest, wolves, leshies |
| Mire | 180–300 | 9–15 | 18–26 | swamps, kikimoras, will-o'-the-wisps |
| Cinderlands | 300–420 | 18–26 | 27–39 | burnt villages, strigas, noon witches |
| Blacklands | above 420 | 27–39 | 40–50, from 600 tiles on | dead ground, bieses; difficulty stops rising here |

- **Levels** rise slowly and evenly. In every place monsters of several levels live side by side, all equally likely, and the range gets wider farther away. So weaker and stronger ones can be chosen anywhere, and neighbouring zones share levels ⚑. The panel shows the range of the place where the player stands.
- **Visitors:** everywhere but in the Blacklands, 30% of the regular monsters come from the zones next to theirs, so about five or six kinds live side by side. They have the levels of the place where they live. Within 40 tiles of the starting point there are none ⚑.

Each zone has its own ground, scenery and monsters ⚑. The names are the sprite names:

| Zone | Ground | Scenery | Monsters | Elite |
|---|---|---|---|---|
| Meadows | grass | dead tree, grave, fence | drowner, ghoul, raven | scarecrow |
| Deepwood | deepwood | spruce, stump, mushrooms | wolf, toadstool, leshy | borovoy, the forest keeper |
| Mire | mire, bog (water) | willow, reeds, sunken skull | kikimora, wisp, toad | vodyanoy, the lord of the swamp |
| Cinderlands | cinderlands | burnt tree, chimney, cinders | striga, noon witch, ember skull | zmey, a dragon |
| Blacklands | blacklands | obelisk, ribs, thorns | great bies, great mora, great likho | Koshchei the Deathless |

**Roads:** on the old paved roads players walk at 150% of their speed. Monsters and shots stay as fast as anywhere else.

- Four roads leave the starting point diagonally. Each forks at the outer border of the Deepwood, so eight reach 60 tiles into the Blacklands ⚑. They wind unevenly, are from 3 to about 11 tiles wide with ragged edges, and have overgrown patches away from their middle. On the minimap they are light lines ⚑.
- The way from the starting point to the Blacklands takes 38 to 51 s by road, depending on the class at level 50, instead of 51 to 61 s in a straight line across the country, where the scenery and the monsters also stand in the way.
- No single monster lives on a road, and lairs are at least 8 tiles away from it ⚑. Those who live beside it still notice whoever passes, but cannot keep up.

Each ground has a matching `-edge` sprite that overlaps the neighbouring ground.

Scenery stands in the way, except low plants: reeds and mushrooms are walked through, and shots fly over them ⚑.

Each zone mixes open ground with thickets: spruce woods, graveyards, the ruins of villages, fields of thorns. The borders of the zones are ragged. The bog is shallow and can be walked through at full speed ⚑. The map is the same for everyone and does not change, so players can learn it ⚑. A hedge of thorns closes it.

![The map of the Outlands](images/outlands.png)

![Zones with their monsters](images/zones.png)

The first monsters live 18 tiles from the starting point, more than they can see, so nobody is attacked on arrival ⚑. Only the corners of the map are 600 tiles away, where the levels stop rising. Monsters also get denser: from one per 120 tiles of ground in the Meadows to one per 100 in the Cinderlands ⚑. In the Blacklands there is only one per 260, but each is mighty ⚑. About 3% of them are elite, none closer than 40 tiles to the starting point ⚑. A killed monster comes back after 3 minutes ⚑. One copy of the world holds up to 60 players, and the next ones go to another copy ⚑.

### Lairs ⚑

Lairs are small buildings of the Outlands that players walk into straight from the map. In each lives a miniboss with four or more guards, and a chest stands at the back. There are 17 of them, spread around the starting point in every zone, always in the same places. The first ones are over 50 tiles from the starting point, so that new players meet weak monsters before the guards ⚑. Closed chests are gold marks on the minimap.

| Zone | Lair | Number | Miniboss | Its phases, by HP left |
|---|---|---|---|---|
| Meadows | chapel | 2 | **Upir**, a vampire | fans and rings; below 50% crosses that turn by half a step |
| Deepwood | hunting lodge | 3 | **Werewolf** | quick claws; below 60% wider ones; below 25% it howls in rings that alternate |
| Mire | round hut | 3 | **Bog Hag** | slow fans; below 65% a spiral of three arms; below 30% four arms, one way and then the other |
| Cinderlands | burnt smithy | 4 | **Ash Smith** | rings with one hole to stand in; below 65% columns of sparks; below 30% both |
| Blacklands | shrine | 5 | **Bone Priest** | aimed volleys and rings; below 70% a turning cross; below 35% alternating rings, volleys and a spiral of five arms |

- The miniboss and its guards have the middle level of the place where the lair stands. A miniboss has 6 to 9 times the HP of a regular monster and gives 8 to 12 times its XP.
- It pauses for 1.2 s when a phase changes. In phases with spirals and crosses it stands still, so that the pattern can be read. It never goes far from its lair. As it heals, it goes back to its earlier phases.
- In the simulator every class of the miniboss's level usually clears a lair alone with 3 potions of each kind, in 6 to 45 s.
- **The chest** opens when the miniboss dies. In front of it everyone who took part, and is still in the Outlands, finds two basic items of the best tier, each with a 5% chance of a rare one on top, and a guaranteed elixir, see [Elixirs](#elixirs-). Like all loot, it is rolled for each player, who sees only their own.
- **Cleared for good:** once its miniboss is dead, nobody returns to a lair and its chest stays open and empty. Guards killed while the miniboss lives return after 3 minutes ⚑. They wait until nobody is inside, but no longer than 5 more minutes.
- That also holds after a visit to town or a dungeon: when a copy of the world closes, the next one that opens takes over its cleared lairs. They are forgotten when nobody has been in the Outlands for 30 minutes, or when the server restarts, which in the demo is a refresh of the page ⚑.

![Lairs](images/lairs.png)

### Wells that overflow ⚑

Something sudden happens in the Outlands: a cursed well bursts out of the ground near a player, monsters pour out of it, and at the end there is a chest. The player decides whether to fight or to walk away, which costs nothing. All numbers are starting values.

1. **The ground trembles** for 3 s where the well will open, 8 to 12 tiles from the player and in sight. A notice, a sound and a lilac mark on the minimap tell everyone within 60 tiles.
2. **Three waves** climb out, 6, 9 and 12 monsters for one player. Most are small and die quickly: the minions of the zone and what lives in the depths, such as drowners, leeches and rusalkas. The elite of the zone leads the last wave. The next wave comes 2.5 s after the death of the last monster, but after 40 s at the latest. With every wave the cursed water spreads. It is harmless.
3. **The Studnik**, the old man of the wells, is the miniboss: 32 × 32 pixels, with a bucket for a helmet and a beard of weed. He splashes in wide fans. Below 65% HP he stands still and turns three arms of water one way and then the other. Below 30% he sends rings with one hole to stand in.
4. **The chest** stands where the well was. It holds the same as the chest of a [lair](#lairs-) of the zone, for everyone who hurt the Studnik. What the Studnik has thrown vanishes when he dies, so it hits nobody after the fight. After 60 s the chest sinks, and the ground is as it was.

- **When:** after 2 to 3 minutes in the Outlands for the first time, and then every 4 to 6 minutes. Only walking and fighting count, so nobody is attacked while away from the keyboard. One well serves everyone within 60 tiles.
- **Where:** on open ground at least 40 tiles from the starting point, away from roads, lairs, other monsters and portals. Never for a player who is by a lair, charges the teleport or has less than 60% HP, nor when the monsters of the place are more than 3 levels above the player or 10 below.
- **Levels:** the middle level of the place, as in lairs.
- **With others:** every player within 20 tiles after the first one, up to five, adds 75% to the number of monsters and 70% to the HP of the Studnik.
- **Walking away:** when nobody has been within 30 tiles for 20 s, the well dries up and its monsters disappear. None of them ever comes back.
- **Balance:** in the simulator, with the quicker game of #148 and 3 potions of each kind, every class of the level of the place wins all of its 8 fights alone, in 21 to 44 s in the Meadows and 52 to 110 s in the Blacklands. There the Warrior and the Shade lose about twice their HP on the way and live on potions and healing, while the bots of the ranged classes are hardly hit.

![A wave, the Studnik, his arms of water and the chest](images/overflow.png)

### Dungeons

Layouts are randomised from prepared rooms: 6 to 8 on the way from the entrance to the boss, and 3 to 5 branches off it, each 1 to 3 rooms long. An elite monster waits at the end of 2 or 3 of the branches ⚑. Up to two more corridors join rooms a second time, which gives another way round but never a shortcut to the boss ⚑. All monsters have the level of the dungeon, and none of them comes back.

**The map is dark until somebody has been there.** On the ground and on the minimap a player sees only the floor up to 12 tiles away and the walls next to it, not what is behind a wall or a corner farther on ⚑. What has been seen stays visible, also what others of the party in the same dungeon have seen. So nobody knows which way the boss is, or whether a branch leads anywhere. A broken connection makes the map dark again.

Every dungeon is about one monster of the Outlands. Only that monster opens a well to it when it dies in its own zone, and the well stays for 60 s. The boss is its lord, and the monsters inside are its servants or kin. They live in that dungeon and nowhere else. Anyone nearby can enter, up to 8 people ⚑. Death and the teleport to town work as everywhere.

There are 13 dungeons: two in the Meadows, two in the Deepwood, and three in each of the other zones.

| Dungeon | Zone | Opened by | Chance ⚑ | Its own monsters | Its own elite |
|---|---|---|---|---|---|
| Ghoul Warren | Meadows | ghoul | 4% | grave worm, gnawer, bone hound | corpse eater |
| Harvest Barn | Meadows | scarecrow | 30% | straw doll, barn rat, rotten pumpkin | thresher |
| Spore Hollow | Deepwood | toadstool | 4% | sporeling, puffball, rot beetle | mould knight |
| Rootwood | Deepwood | leshy | 4% | root crawler, acorn sprite, bark wolf | thorn stag |
| Sunken Crypt | Mire | vodyanoy | 30% | drowned knight, leech, rusalka | catfish |
| Kikimora’s Loom | Mire | kikimora | 4% | spindle spider, cocoon, spinner | web widow |
| Lantern Fen | Mire | wisp | 4% | lost soul, bog pilgrim, fen moth | ferryman |
| Noonday Field | Cinderlands | noon witch | 4% | wheat wraith, locust, burnt reaper | dusk witch |
| Dragon’s Hoard | Cinderlands | zmey | 30% | whelp, salamander, charred knight | wyvern |
| Striga's Nest | Cinderlands | striga | 4% | bat, strix, thrall | elder striga |
| House of Nightmares | Blacklands | great mora | 3% | sleepwalker, night hand, dream eater | night mare |
| Deathless Treasury | Blacklands | Koshchei | 30% | deathless guard, grave hare, iron duck | mimic |
| Bottom of the Well | Blacklands | great bies | 3% | imp, hellhound, cursed digger | chained bies |

The scarecrow, the vodyanoy, the zmey and Koshchei are rare elites, while the others are common. With these chances all wells of a zone open about equally often for the number of monsters killed. A monster that visits another zone opens none there.

Each dungeon is built of what belongs to its lord: the barn of logs and hay, the warren of earth and bones, the hollow and the rootwood of roots, the loom of planks and cobwebs, the field of stubble and sheaves, the hoard of scorched brick and gold, the last two of palace walls, with beds and candles or with golden knights ⚑.

![The first three dungeons, who opens them and who lives there](images/dungeon-monsters.png)

![The other ten dungeons with their monsters and bosses](images/new-dungeons.png)

| Monster | Designed HP | Way of fighting ⚑ |
|---|---|---|
| Drowned knight | 85 | two quick thrusts of a trident, then three tridents at once |
| Leech | 65 | crawls up and bites twice |
| Rusalka | 60 | keeps away and sings in waves of three and two that sway |
| Catfish | 380 | wide fans of six and five bubbles, then a splash all around that turns |
| Bat | 50 | flutters around and bites often |
| Strix | 65 | an owl with the face of a striga: three quick feathers, then a fan of four |
| Thrall | 95 | slow, swings a bone in fans of three from close by |
| Elder striga | 400 | two fans of claws that close, then a wheel of feathers |
| Imp | 60 | three sparks at the player, then six all around |
| Hellhound | 80 | runs up and breathes fire twice |
| Cursed digger | 95 | throws three bones that come back |
| Chained bies | 400 | two layers of horns, then a ring of skulls that comes back |
| Straw doll | 60 | throws a sickle, and a second one that comes back around |
| Barn rat | 55 | runs up, bites twice and catches its breath |
| Rotten pumpkin | 85 | hops about slowly and spits its light in all directions |
| Thresher | 290 | beats with a flail all around, twice, and then straight ahead |
| Grave worm | 80 | hardly crawls, but spits far |
| Gnawer | 60 | a ghoul that is still quick |
| Bone hound | 60 | fetches the bones that it throws |
| Corpse eater | 320 | belches twice, and what it ate flies all around |
| Sporeling | 55 | a toadstool that can run, with spores that hang behind it |
| Puffball | 80 | bursts, swells again and bursts in between |
| Rot beetle | 95 | horns that close like tongs |
| Mould knight | 340 | three cuts of a sword, then the mushroom inside shakes itself |
| Root crawler | 85 | sends thorns along the ground to both sides at once |
| Acorn sprite | 50 | keeps away and throws a handful at a time |
| Bark wolf | 70 | bites, and leaves splinters behind |
| Thorn stag | 350 | lowers its antlers twice, then stamps until thorns come up |
| Spindle spider | 65 | quick needles, and a thread to both sides |
| Cocoon | 95 | cannot go farther than its thread, and struggles |
| Spinner | 65 | pecks like a kikimora, and her spindle comes back |
| Web widow | 390 | weaves a net in the air twice, and bites through it |
| Lost soul | 60 | floats after the player and moans |
| Bog pilgrim | 95 | slow, strikes the mud with a staff |
| Fen moth | 50 | flutters far away and shakes dust from its wings |
| Ferryman | 400 | two strokes of a pole that make waves, then the light of a lantern |
| Wheat wraith | 70 | ears of wheat as sharp as sickles |
| Locust | 50 | never still, bites often |
| Burnt reaper | 95 | swings a scythe slowly, and the embers fly on |
| Dusk witch | 400 | sickles out and back, then the last light of the day in a wheel |
| Whelp | 60 | learns to breathe fire, one puff at a time |
| Salamander | 80 | shakes the embers off its back |
| Charred knight | 100 | cuts twice, then a third, heavier blow |
| Wyvern | 420 | beats its wings, then breathes a wall of fire with a second one in its gaps |
| Sleepwalker | 85 | walks straight ahead with open arms |
| Night hand | 80 | five fingers that close |
| Dream eater | 70 | looks everywhere at once |
| Night mare | 430 | gallops over whoever sleeps, and screams |
| Deathless guard | 95 | thrusts a spear three times |
| Grave hare | 60 | leaps about, too fast for something dead |
| Iron duck | 75 | feathers that are blades |
| Mimic | 460 | snaps shut twice, then throws its gold around |

In the simulator every class of the dungeon's level usually beats each of them alone without potions. The regular ones take 1 to 12 s and the elites 2 to 40 s, and in the Blacklands they are clearly harder than the monsters outside.

![The entrance of a dungeon](images/dungeon.png)

| Dungeon | Zone | Level | Boss | Fight theme |
|---|---|---|---|---|
| Ghoul Warren | Meadows | 4 | **Grave Glutton** | bones, and then its own weight |
| Harvest Barn | Meadows | 5 | **Straw King** | wide swings of a scythe |
| Spore Hollow | Deepwood | 9 | **Amanita Queen** | spores that hang, a floor that breathes |
| Rootwood | Deepwood | 13 | **Elder Oak** | hardly moves, boughs that reach every corner |
| Sunken Crypt | Mire | 15 | **Drowner King** | waves, flooding parts of the arena |
| Kikimora’s Loom | Mire | 20 | **Great Weaver** | nets of needles, runs along her threads |
| Lantern Fen | Mire | 24 | **Lantern Keeper** | floods wherever his light does not reach |
| Noonday Field | Cinderlands | 30 | **Lady Midday** | rays that turn like the hand of a sundial |
| Dragon’s Hoard | Cinderlands | 35 | **Zmey Gorynych** | three heads that breathe in turn, then together |
| Striga's Nest | Cinderlands | 39 | **Striga Mother** | charges, summoning her young |
| House of Nightmares | Blacklands | 44 | **Mother of Nightmares** | leaps between wells, hands from the floor |
| Deathless Treasury | Blacklands | 48 | **Koshchei the Undying** | four phases, one for each layer that hides his death |
| Bottom of the Well | Blacklands | 50 | **Bies of the Well** | three phases, dense projectile patterns |

When the boss dies, rewards appear along with a portal to the spot in the Outlands where the player entered. If that copy of the world no longer exists or is full, the portal leads to the same spot in another one.

Boss HP grows with the number of players: `+70%` for each additional one ⚑.

Rules of every fight with a boss, all ⚑:

- The arena has one door. Bars shut it 4 s after the fight starts, so nobody comes in or walks out until it is over. The teleport to town still works. Whoever stands in the door is pushed inside.
- The players inside when the door shuts are the ones the HP is counted for.
- Nobody can hurt the boss from outside, and the boss does not leave.
- When a boss or a miniboss dies, its projectiles and what they have done to the players are gone at once, so nobody dies after winning.
- When nobody is left inside, the boss is at full HP again, its helpers are gone and the door opens.
- The panel shows its name and HP, with a notch where each phase begins.
- A boss is worth 20 regular monsters of its level in XP, as many as it has times their designed HP.

#### Rites ⚑

Each phase of a boss after the first begins with a rite: for a while nobody can hurt the boss, and all that matters is to survive. The data is in `packages/shared/src/rites.ts`.

1. **Ward.** The boss rushes to the middle of its arena and turns dark, blocks circle it, a bell rings and its HP bar turns grey. The name of the rite and the time left are above it. Whatever hits it says "Immune". Nothing attacks for the first 1.4 s.
2. **Rite.** 5.5–12.5 s of attacks, longer on stronger bosses. They come in the same order every time, so a player can learn them. The water, the wells and the helpers of the phase wait.
3. **Spent.** For 4 s, or 6 s in the case of the Bies of the Well, the boss does nothing and takes 50% more damage. Then the phase begins.

No hit takes a boss below the HP where its next phase begins, so not even the strongest players skip a rite. A boss that heals does not repeat one.

| Boss | First rite | Second rite |
|---|---|---|
| **Grave Glutton** | *It is going to be sick*: lumps of slime that burst where they land | *Dinner is served*: rings of bones that close in on every player, and brambles under their feet |
| **Straw King** | *Threshing*: two long blades that turn one way, then the other | *Burning the stubble*: fire in stripes that swap places, with rings of sparks |
| **Amanita Queen** | *Spore rain*: spores that hang in the air, and a curse on every spot where a player stood | *Fairy ring*: safe with her inside the ring, then outside of it, then inside again, with dread from the corners |
| **Elder Oak** | *The roots wake*: four roots that turn around him, and thorns that snare | *Shaking the crown*: acorns that crack open, between leaves blown from the walls |
| **Drowner King** | *The tide*: walls of bubbles from left and right, each with one way through | *The palace sinks*: water by the walls, in the middle, by the walls, and nooses of frost |
| **Great Weaver** | *The web*: six sticky threads across the arena, crossing needles and ones that snare | *The loom*: warp and weft: walls of needles from all four sides |
| **Lantern Keeper** | *Lights out*: the whole floor floods but for a circle of light that moves | *He counts his lanterns*: four turning beams of wisps, puddles, and wisps that chill |
| **Lady Midday** | *The sundial*: the hand of a dial, and the heat that follows it | *High noon*: everything burns but for two patches of shade, with burning rays from the corners |
| **Zmey Gorynych** | *Three heads, three storms*: fire, frost and stone, each from its own side | *He burns the hoard*: a chequered floor of fire, and embers that burst |
| **Striga Mother** | *Moulting*: nooses of feathers, and claws that snare | *The whole flock*: a wall of feathers from another side every 1.2 s |
| **Firebird** | *It turns to ash*: rings of fire that spread like ripples, and embers that burst | *It rises again*: four turning beams of flames, and fire under every player |
| **Mother of Nightmares** | *Close your eyes*: eyes that sway, and whoever meets them walks the wrong way | *You are still asleep*: a chequered floor of curses, needles from the walls and eyes of dread |
| **Bies of the Well** | *The rope tightens*: four turning beams of horns, and nooses of eyes that chill | *The well has no bottom*: the whole floor is cursed but for two circles that move, with eyes that drain |
| **Chernobog** | *Eclipse*: a shadow turns one way, and the skulls that hide in it the other | *The black sun*: the arena shrinks, and thick rings of skulls have a single hole |

**Koshchei the Undying** has three: *The hare runs*, with bones that jump on from where they land, *The duck takes wing*, with walls of feathers from above and below and eggs that burst, and *The needle*, with three turning beams of needles that drain, thick rings of skulls and curses under every player.

**The floor.** Whatever is about to appear shows for at least 0.7 s first. Defence does not help against any of it.

| Hazard | Warning | What it does |
|---|---|---|
| Water | puddles | as in every flood, 12% of full HP per second |
| Fire | embers | 14% of full HP per second |
| Curse | glowing ground | 14% of full HP per second |
| Brambles | sprouts | 7% of full HP per second, and 35% slower |
| Web | sprouts | 40% slower |

The tiles along a wall glow for 0.9 s where projectiles are about to come out of it.

**Afflictions.** A projectile with a glow around it does something to whoever it hits. The name of the affliction is under the character, which takes on its colour.

| Affliction | Glow | What it does |
|---|---|---|
| Chilled | blue | 35% slower for 2 s |
| Snared | green | no walking for 0.6 s, and not again for 2.5 s |
| Burning | orange | 2.5% of full HP per second for 3 s |
| Drained | violet | 20% of full mana at once |
| Dread | turquoise | walks the wrong way, a little slower, for 1.2 s, and not again for 3 s |

![Six rites](images/rites.jpg)

#### Deeper and deeper ⚑

Below the three dungeons of the Blacklands there is always another one. When the boss dies, its items and elixirs do not fall on the ground: the well holds them as a reward, separately for everyone who fought. Next to the way out, up to three black wells open, and each player chooses:

- **Leave** through the well or by the teleport to town: the whole reward lies at the player's feet on arrival.
- **Go deeper** with the reward still at stake. Each of the three wells leads to another dungeon and has a curse of its own, which stays until the player leaves.

Dying, or leaving a level whose boss is still alive, costs a random half of the reward, rounded up. Death also has its usual price. XP, points, luck and potions come at once, as everywhere. Quitting the game counts as leaving, and a restart of the server costs nothing. The reward is saved with the character: whatever it has not picked up by then lies at its feet when it enters the game again ⚑.

- A deeper level can look like any of the 13 dungeons, with its monsters and boss, but not like the one above it. It is shorter: 4 or 5 rooms on the way, 2 or 3 branches of one room, 1 or 2 elites. It counts as a place of the Blacklands, so elixirs drop there.
- With each level down all monsters are 2 levels higher. The first level counts from the dungeon that a monster opened. From level 52 on every level also gives them 5% more HP and 2% more damage on top of the usual, each time multiplied ⚑, so that the best items meet their match.
- Entering a deeper level restores all HP and mana.
- The chance of a rare item from the boss, and of a part of its set, grows by a quarter of the usual one with each level, up to three times. Below the Bottom of the Well a rare item has 50%, 60%, 70% and so on, and is certain from the sixth level down.
- The reward has at most 20 items. When there are more, basic ones are left behind first.
- A party chooses together by walking into the same well. Whoever chooses another one goes alone.
- There is no last level. Once all curses work, one well is left and only the monsters get stronger.

| Curse | What it does |
|---|---|
| Thirst | potions restore half as much |
| Silence | mana comes back half as fast |
| Darkness | players see 6 tiles far instead of 12 |
| Open Wounds | HP does not come back by itself |
| Frailty | players take 20% more damage |
| Haste | monsters are 20% faster, but not their projectiles |
| the Swarm | no place for a monster is empty, and an elite waits in every branch |
| the Last Breath | a monster that dies bursts into a ring of 8 projectiles, except for bosses |

Every curse, whichever it is, also takes away 12% of the healing from class items and equipment, so with five of them 40% is left. Potions are weakened only by Thirst.

The first four are the mild ones and are offered before the others. The prompt at a black well says which curse waits there and what it does. In the corner of the screen a player sees the depth, the curses at work, what is left of healing and the reward.

In the simulator most classes at level 50 with basic items beat the boss of the first level almost every time, about half of those on the second and almost none on the fifth. With rare items and half of the elixirs they win nearly always on the third level and about half of the time on the fifth. Collector items and all elixirs make the fifth safe, the sixth likely and the eighth a matter of luck, and hardly anyone gets past the tenth.

#### Secret bosses ⚑

Two of the dungeons hide a second boss that nothing in the game tells about, not even the list of beaten bosses until one is beaten. A corridor off the way ends at a cracked wall with something glowing behind it. A player next to it reads a hint. When the condition is met, the wall falls down for good, everyone in the dungeon reads and hears it, and the boss is there.

| Dungeon | Boss | How to get to it | Hint |
|---|---|---|---|
| Striga's Nest | **Firebird** | warm three painted eggs, which stand in three rooms off the way (G) | It is warm. Not all eggs here belong to strigas |
| Bottom of the Well | **Chernobog** | kill every chained bies | Chains hold it from the other side |

- A secret boss is 6 levels above its dungeon ⚑, because it is meant for the best items. It has the rules of every fight with a boss, and more HP. It is much harder than the main one, but a careful player of every class can beat it alone with rare items. With basic items only the Herbalist beats Chernobog alone in the simulator.
- Its loot is rolled twice, with the chance of parts of the set of the main boss each time. Its death opens a way out too, and the main boss can still be fought.
- No dungeon below the Cinderlands has one, because beginners go there.

**Firebird:** a peacock of fire with eyes in its tail. It sweeps with fans of flames and dives through the arena like the Striga Mother charges. Below 67% it turns two tails of fire from the middle, one way and the other, with a dive after each. Below 33% it dives three times in a row and calls three lesser ember skulls.

**Chernobog:** the black god, a horned skull with three eyes over a cloak of darkness. It throws horns, skulls that sway and curses that come back. Below 70% it leaps between the five wells of its arena, two of which erupt at a time. Below 35% it stands in the middle, calls two imps and closes walls of skulls with a single hole, while three wells erupt.

![The Firebird, Chernobog, a painted egg and the dark map](images/secrets.png)

#### The lords of the other wells ⚑

Ten bosses stand 56 × 56 pixels tall. The simulator plays each of them alone with a player of the level of the dungeon who dodges and has equipment of its tier: every class can win, in about 45 seconds in the Meadows and up to 5 minutes in the Blacklands. The last three need a careful player or better equipment.

| Boss | Who it is | The fight |
|---|---|---|
| **Straw King** | A scarecrow as tall as a barn, with a carved pumpkin for a head. | wide swings of his scythe; below 60% he calls two straw dolls; below 30% he spins in the middle with the scythe held out |
| **Grave Glutton** | A ghoul that ate a whole graveyard and grew a second mouth in its belly. | slow, throws the bones of its meals; below 65% it charges; below 30% it charges twice in a row and calls two gnawers |
| **Amanita Queen** | The mother of all toadstools, under a huge red cap. | spores that hang in the air; below 67% two of the five wells in the floor burst at a time; below 33% she stands in the middle and calls two sporelings |
| **Elder Oak** | The first leshy, so old that he took root, with an owl in his belly. | hardly walks, thorns fly far; below 67% he stands in the middle and calls two acorn sprites; below 33% his boughs sweep the whole arena |
| **Great Weaver** | The oldest kikimora, half a spider. | nets of needles; below 67% she runs along her threads and calls two spindle spiders; below 33% she weaves from the middle |
| **Lantern Keeper** | He lights the wisps from the flame between his ribs. | wisps that sway; below 67% the sides of the arena are flooded in turns; below 33% the floor by the walls and the middle, and two lost souls come |
| **Lady Midday** | The first noon witch, with the sun behind her and only darkness for a face. | sickles out and back; below 67% rays turn around her in the middle; below 33% she walks again and calls two wheat wraiths |
| **Zmey Gorynych** | The father of dragons, with three heads and one crown. | one head breathes after another, and it charges; below 67% it stands in the middle and calls two whelps; below 33% all three breathe at once, between two charges |
| **Mother of Nightmares** | A great mora with four arms and the faces of sleepers in her gown. | watches the player with rings of eyes; below 67% she leaps from well to well while two of them burst; below 33% she stands in the middle and calls two night hands |
| **Koshchei the Undying** | What crawls out of his golden egg, with the needle that holds his death. | swings of his sword; below 75% he charges and two grave hares come; below 50% he leaps between wells with two iron ducks; below 25% only the needle is left, in the middle of it all |

They leave everything other bosses do, except for collector items, because they have no sets yet.

#### Drowner King ⚑

A king whom the vodyanoy drowned and keeps as his greatest treasure, risen on tentacles, with a gold crown, fins, a beard of weeds and an anchor, and he throws the tridents of his master, 56 × 56 pixels. A fight alone at level 15 with equipment of tier 4 takes about 1 to 1.5 minutes.

| Phase | HP | What happens |
|---|---|---|
| Waves | 100–67% | walks after the player: three wide waves with room between the bubbles, each shifted by half of it, three quick volleys of tridents and a ring |
| Flood | 67–33% | stands in the middle, calls two drowned knights and turns four arms of water, now one way and now the other, with a fan of tridents in between. Halves of the arena are flooded in turns: left, right, top, bottom |
| Deluge | below 33% | six arms, then thick rings with a single hole that moves to the side. The floor by the walls and the middle are flooded in turns |

Puddles on the floor warn 1.8 s before a flood. The water stays for 4 s and takes 12% of full HP per second, whatever the defence.

![The fight with the Drowner King](images/drowner-king.png)

#### Striga Mother ⚑

The mother of all strigas, a pale undead with a wild red mane, the purple wings and the feet of an owl, and long claws, 56 × 56 pixels. She guards a nest full of eggs. A fight alone at level 39 with equipment of tier 11 takes about 1.5 to 3 minutes.

| Phase | HP | What happens |
|---|---|---|
| Hunt | 100–67% | walks after the player: three fans of claws that close from both sides, a charge, and wheels of feathers |
| Brood | 67–33% | stands in the middle and calls two of her young, the lesser strigas. Five arms of feathers turn, now one way and now the other, and after each turn she charges and walks back |
| Frenzy | below 33% | calls two more, then three charges in a row, a lattice of claws and six curved arms of feathers |

**A charge** goes from her straight through the player to the wall. The floor torn by claws shows its lane, almost 3 tiles wide, for 0.9 s before she runs at 18 tiles/s. Whoever she runs past on the lane gets hit once, about as hard as by two or three projectiles. She stops at the end and throws a ring of feathers, so it is best to be far from that place too. The arena is empty except for nests in its corners, so there is always room to step aside.

![The fight with the Striga Mother](images/striga-mother.png)

#### Bies of the Well ⚑

The lord of the bieses, a huge horned devil with long tusks, the stone ring of a well around its waist and a bucket on a chain, 56 × 56 pixels. The hardest fight in the game but for the [secret bosses](#secret-bosses-): alone at level 50 with equipment of tier 14 it takes about 2 to 3.5 minutes, and most classes win only some of the tries without better equipment. Its arena has four wells in the floor and nothing to hide behind.

| Phase | HP | What happens |
|---|---|---|
| Hunt | 100–67% | walks after the player: two fans of horns at once, the slower one in the gaps of the other, quick volleys of needles, a ring of skulls that comes back and a ring of sparks |
| Wells | 67–33% | leaps from well to well. From each it turns six arms of eyes, throws horns and ends with a ring of bones. A second well erupts at the same time |
| Curse | below 33% | stands in the middle and turns seven arms, now one way and now the other, with thick rings of skulls that have a single hole. Three wells erupt at a time |

The ground around a well glows for 1.5 s before anything bursts out of it, always in the same ring. Each flame is weak, but whoever is still standing on the well is hit by nearly all of them.

![The fight with the Bies of the Well](images/bies-of-the-well.png)

## 8. Items

Four equipped slots: weapon, class item, armour, ring. The backpack has 3 pages of 8 slots.

| Kind | Source | Traits |
|---|---|---|
| **Basic** | all monsters | tier 0–15, depending on monster level |
| **Rare** | elites (3%), leaders of groups (1.5%), mighty monsters (0.5%), bosses (22–40%) | stats 3 tiers higher and a special trait |
| **Collector** | one specific boss only, **5%** | parts of a set with a synergy bonus |

Chances apply to each player separately.

### Basic and rare items ⚑

| Monster | Basic item | Rare item |
|---|---|---|
| Regular | 15% | – |
| Elite | 50% | 3% |
| Miniboss | 2 items, always of the best tier | 5% for each of them, always of the best tier |
| Leader of a group | 35% | 1.5% |
| Mighty monster | 25% | 0.5% |
| Minion | 4% | – |
| Treasurer | 4 pieces, half of them items, and one of the best tier | 10%, of the best tier |
| Boss | 100%, always one tier above the best | 22–40% by the level of the dungeon, always of the best tier |

- **Tier:** the best tier a monster drops is `0.3 × level`, rounded, from 1 to 15, so level 20 gives tier 6 and level 50 tier 15. An item is of the best tier with a chance of 60% and otherwise one tier below.
- **Bosses** ⚑ leave better loot the higher their dungeon is. The sure item is one tier better than the best that monsters of that level drop, up to tier 15, so a win is an upgrade: tier 2 or 3 in the Meadows, 6 in the Sunken Crypt, 13 in Striga's Nest. The chance of a rare item is 20% and 0.4% more per level: 22% at level 5, 26% at 15, 36% at 39 and 40% from level 50 on. It makes up for the Bottom of the Well, where ordinary monsters already drop tier 15 and the sure item cannot be better.
- **Kind:** each of the four slots is equally likely. A weapon or a class item suits the class of the player who gets it, and only that class can equip it. Armour and rings fit everyone.
- **For other classes** ⚑: every item has a 25% chance to bring along a weapon or a class item of the same tier and rarity for one of the other five classes, all equally likely. This also holds for parts of sets. It comes on top, so the player’s own class gets as much as without it, and about one in three weapons and class items is for another class. Through the chest in the vault it reaches the other characters of the account. The description of an item names its class if it is not the player’s own.
- **Model:** all models of that kind which exist in the tier and suit the class are equally likely.
- **Luck** lowers only the chance of rare items.
- **Bonuses:** the tier of a weapon counts in the damage formula, armour gives `1 + 2 × t` DEF and a ring `10 + 12 × t` HP, where `t = tier × (1 + tier / 15)`, so armour of tier 15 gives 61 DEF and a ring 370 HP ⚑. Many models give only a part of that, or more, in exchange for their trait. A rare item counts as three tiers higher and a part of a set as five ⚑. What a trait adds to health, attack, defence and dexterity grows with that tier too and is twice as much at 15 as at 0 ⚑, which is why the tables below give a range. Speed and drawbacks stay the same in every tier.
- **Names** of basic items tell the tier, from 0: Worn, Plain, Sturdy, Fine, Blessed, Runed, Cursed, Moonlit, Silvered, Bloodied, Hallowed, Dread, Nightborn, Wyrmforged, Kingly, Deathless.
- **Look:** ⚑ every tier of a model looks different, also when its effect is the same. The shape stays, so a model is still easy to recognise.
  - **Weapons** are made of another material in every tier, blade, guard and grip alike: chipped rust, iron, riveted green bronze, steel with gold, ivory with gold studs, blue with shining runes, purple with green eyes, pale blue among stars, silver with a navy edge, dripping blood, amber in golden light, cracked black, starry purple, fire, gold with rubies and ghost light. From tier 6 spikes grow out of the blade, and from tier 11 there are more of them and the weapon glows.
  - **Other items** only have a small trim. It covers a belt or the setting of a stone, for example, and takes the colour of the tier: iron, green, steel, ivory, blue, purple, pale blue, silver, red, amber, black, lilac, fire, gold and green again. From tier 6 and from tier 11 more of the item is trimmed.
- A new character starts with a weapon and a class item of tier 0. An empty slot works like tier 0 without any bonus.
- **First character:** the first one an account ever has finds no weapons or class items of tier 0, but of tier 1 instead ⚑, because the others are no better than what it wears. Later characters find them as usual, also after the first one is deleted.
- **On the ground** items lie in a bag. Everything one monster or one chest leaves is in the same bag, and so are items dropped on the same spot; only potions lie next to it. The bag looks like the rarest item inside: brown for basic, blue for rare and for elixirs and golden for a part of a set. It falls with a sound of its own rarity: a dull thud, a short chime or a long ringing ⚑. No names are shown on the ground. Within 1.5 tiles of a bag its items appear in the panel, below the backpack. The interact key takes the one under the mouse, or else the chosen one or the first, and needs a free slot in the backpack. Without one, an item can still change places with one in the backpack or a worn one, which then lies in the same bag. Items lie there for 2 minutes, disappear when their owner leaves the location, and there are at most 20 per player. A dropped item can be picked up again by the same player only.

### Models ⚑

There are 119 models. Each has its own tiers, so new ones keep appearing all the way to level 50, and every tier offers a choice. Basic models trade one thing for another. Rare ones, in bold, are simply better. The numbers behind the descriptions of weapons are in `packages/shared/src/itemModels.ts`. Against one target every weapon deals between 75% and 150% of the damage of the plainest one of its class and tier, and a test guards that.

#### Weapons

| Class | Model | Tiers | What sets it apart |
|---|---|---|---|
| Warrior | Sword | 0–15 | – |
| Warrior | Battle Axe | 1–8 | Slow but heavy |
| Warrior | Boar Spear | 4–11 | Reaches far |
| Warrior | Maul | 7–15 | Slow, crushes all targets |
| Warrior | Greatsword | 10–15 | Cuts three times at once |
| Warrior | **Headsman’s Sword** | 0–6 | +1 range |
| Warrior | **Perun’s Axe** | 3–9 | Lightning strikes all targets and returns |
| Warrior | **Wolf’s Tooth** | 6–15 | Very fast, a kill restores 3% health |
| Warrior | **Kladenets** | 10–15 | The blade flies far, +15–18 defence |
| Welldigger | Pickaxe | 0–15 | – |
| Welldigger | Shovel | 1–8 | Light and fast |
| Welldigger | Sledgehammer | 4–11 | Very slow, very heavy |
| Welldigger | Anchor | 7–15 | Short but crushing |
| Welldigger | Well Chain | 10–15 | Reaches very far |
| Welldigger | **Gravebreaker** | 0–6 | +1 range |
| Welldigger | **Skarbnik’s Pick** | 3–9 | Quicker, +7–9 defence |
| Welldigger | **Bell Hammer** | 6–15 | Sends out three waves |
| Welldigger | **Heart of the Mountain** | 10–15 | A kill restores 4% health |
| Archer | Bow | 0–15 | – |
| Archer | Short Bow | 1–8 | Fast, but does not reach far |
| Archer | Crossbow | 4–11 | Slow, with heavy and fast bolts |
| Archer | Longbow | 7–15 | Reaches very far |
| Archer | Twin Bow | 10–15 | Fires two arrows that wind around each other |
| Archer | **Gallows Bow** | 0–6 | Arrows pierce all targets |
| Archer | **Firebird Bow** | 3–9 | Fires a fan of three flames |
| Archer | **Basilisk Crossbow** | 6–15 | Heavy bolts pierce all targets |
| Archer | **Moonstring** | 10–15 | Very fast |
| Shade | Daggers | 0–15 | – |
| Shade | Sickle | 1–8 | Slower, with deep cuts, and returns |
| Shade | Throwing Knives | 4–11 | Reach far |
| Shade | Iron Claws | 7–15 | Extremely fast |
| Shade | Throwing Stars | 10–15 | Three at a time |
| Shade | **Mora’s Claws** | 0–6 | +12–16 dexterity |
| Shade | **Viper Fangs** | 3–9 | Always strike in pairs |
| Shade | **Death’s Sickle** | 6–15 | Reaps all targets, a kill restores 3% health |
| Shade | **Noon and Midnight** | 10–15 | Two daggers that pierce all targets |
| Mage | Staff | 0–15 | – |
| Mage | Rod | 1–8 | One strong bolt that reaches far |
| Mage | Skull Staff | 4–11 | A slow raven flies through all targets |
| Mage | Frost Staff | 7–15 | A fan of five shards |
| Mage | Orb | 10–15 | A fast stream of bolts |
| Mage | **Three-Eyed Staff** | 0–6 | Fires a third bolt |
| Mage | **Ember Staff** | 3–9 | Two heavy fireballs |
| Mage | **Koshchei’s Needle** | 6–15 | Flies very far through all targets |
| Mage | **Eye of the Storm** | 10–15 | Fires four bolts |
| Herbalist | Wand | 0–15 | – |
| Herbalist | Birch Branch | 1–8 | Fast, but does not reach far |
| Herbalist | Thorn Rod | 4–11 | Fires three thorns |
| Herbalist | Antler Wand | 7–15 | Reaches far |
| Herbalist | Toadstool Staff | 10–15 | Slow spores go through all targets |
| Herbalist | **Fern Flower Wand** | 0–6 | Leaves pierce all targets |
| Herbalist | **Beekeeper’s Wand** | 3–9 | Sends two bees, you heal 2.5 times as fast |
| Herbalist | **Mandrake** | 6–15 | A kill restores 4% health |
| Herbalist | **Branch of the World Tree** | 10–15 | Three leaves, +112–132 health |

#### Class items

Every rare class item, and every class item that is part of a set, does something more when used, and its use looks different: other pictures, other colours, a ring that shows how far the special reaches, and a mark on every monster it strikes. The numbers are all ⚑:

- **Damage** in the table `SPECIALS` is a base like that of the class items and grows with the tier. Shares and times are the same in every tier.
- **It costs no extra mana.** Whatever works every second or all the time ends with the effect of the item, so an attack of the Shade ends it too. Using the item again does not double it.
- **Around what:** the spot of an aimed item, otherwise the user. The specials of sets always work around the user.
- **Bosses and minibosses** cannot be held in place or pushed, but everything else works on them.
- **Allies** of a horn see the ordinary look, because the special works only around its user.

| Class | Model | Tiers | What sets it apart | Special |
|---|---|---|---|---|
| Warrior | War Horn | 0–15 | – | – |
| Warrior | War Drum | 2–15 | +6–10 dexterity, -2 defence | – |
| Warrior | War Banner | 7–15 | +10–14 defence, -4 dexterity | – |
| Warrior | **Horn of the Hunt** | 0–6 | +5–6 attack | Ghost hounds bite 2 monsters within 5 tiles every second |
| Warrior | **Aurochs Horn** | 4–11 | +88–116 health | A stampede hurts and pushes away monsters within 3 tiles |
| Warrior | **Thunder Drum** | 9–15 | +14–18 attack, +11–13 dexterity | Lightning strikes 3 monsters within 6 tiles every second |
| Welldigger | Lantern | 0–15 | – | – |
| Welldigger | Miner’s Candle | 2–15 | +3–6 attack, -2 defence | – |
| Welldigger | Brazier | 7–15 | +117–160 health, -0.1 speed | – |
| Welldigger | **Corpse Light** | 0–6 | +5–6 defence | Lost souls restore 4% health for each monster within 4 tiles, up to 16% |
| Welldigger | **Wisp Lantern** | 4–11 | +0.5 speed, +4–6 defence | Wisps lead you 30% faster |
| Welldigger | **Dragon’s Eye** | 9–15 | +14–18 attack, +9–11 defence | A ring of fire burns monsters within 3 tiles every second |
| Archer | Quiver | 0–15 | – | – |
| Archer | Bolt Case | 2–15 | +3–6 attack, -0.1 speed | – |
| Archer | Feathered Quiver | 7–15 | +0.3 speed, -20 health | – |
| Archer | **Raven Quiver** | 0–6 | +10–13 dexterity | Ravens bring 3 mana for each monster hit, up to 15 |
| Archer | **Hunter’s Trophy** | 4–11 | +9–12 attack | Traps hold monsters within 2 tiles for 1.5 s |
| Archer | **Quiver of Stars** | 9–15 | +22–26 dexterity, +9–11 attack | The last star hurts all monsters within 2 tiles |
| Shade | Cloak | 0–15 | – | – |
| Shade | Mask | 2–15 | +7–12 dexterity, -10 health | – |
| Shade | Smoke Vial | 7–15 | +9–12 attack, -3 defence | – |
| Shade | **Mist Cloak** | 0–6 | +0.5 speed | The mist restores 12% health |
| Shade | **Likho’s Mask** | 4–11 | +9–12 attack | The evil eye makes monsters within 4 tiles take 30% more damage for 4 s |
| Shade | **Raven Mantle** | 9–15 | +0.5 speed, +14–18 dexterity | A flock of ravens hurts monsters within 3 tiles |
| Mage | Tome | 0–15 | – | – |
| Mage | Scroll | 2–15 | +7–12 dexterity, -1 defence | – |
| Mage | Rune Stone | 7–15 | +9–12 defence, -0.1 speed | – |
| Mage | **Black Tome** | 0–6 | +6–8 attack | Hands of the dead slow monsters within 2 tiles by 50% |
| Mage | **Eye in a Jar** | 4–11 | +13–17 dexterity | The eye stops monsters within 2 tiles for 1.5 s |
| Mage | **Book of the Dead** | 9–15 | +16–20 attack, a kill restores 3% health | Skulls hunt 3 monsters within 4 tiles every second |
| Herbalist | Censer | 0–15 | – | – |
| Herbalist | Herb Pouch | 2–15 | +3–6 attack, -10 health | – |
| Herbalist | Healing Bell | 7–15 | +9–12 defence, -4 dexterity | – |
| Herbalist | **Widow’s Censer** | 0–6 | +36–48 health | Poisonous smoke hurts monsters within 3 tiles every second |
| Herbalist | **Kupala Wreath** | 4–11 | +9–12 dexterity, +0.3 speed | The dance makes you and allies 25% faster |
| Herbalist | **Living Water** | 9–15 | +144–176 health, you heal 2.5 times as fast | A spring restores 15% health to you and allies |

#### Armour

| Model | Tiers | DEF | What sets it apart |
|---|---|---|---|
| Armour | 0–15 | 100% | – |
| Leather Jerkin | 1–7 | 70% | +0.2 speed |
| Robe | 1–9 | 60% | +4–6 attack |
| Chainmail | 3–10 | 90% | +30–42 health |
| Fur Coat | 5–12 | 75% | +80–108 health |
| Scale Armour | 7–15 | 85% | +7–10 attack |
| Plate Armour | 8–15 | 135% | -0.3 speed |
| Shadow Garb | 10–15 | 70% | +17–20 dexterity, +0.2 speed |
| **Drowned Mail** | 0–6 | 100% | You heal 3 times as fast |
| **Bear Hide** | 3–9 | 90% | +70–90 health, +4–5 attack |
| **Zmey Scales** | 6–15 | 100% | +11–15 attack |
| **Robe of Stars** | 8–15 | 70% | +17–22 attack, +10–13 dexterity |
| **Widow’s Veil** | 10–15 | 80% | +0.5 speed, a kill restores 4% health |
| **Koshchei’s Plate** | 10–15 | 125% | -0.2 speed, you heal 4 times as fast |

#### Rings

| Model | Tiers | HP | What sets it apart |
|---|---|---|---|
| Ring | 0–15 | 100% | – |
| Iron Band | 1–7 | 80% | +3–4 defence |
| Garnet Ring | 1–8 | 60% | +4–6 attack |
| Emerald Ring | 3–10 | 60% | +8–12 dexterity |
| Amber Ring | 4–11 | 80% | You heal 1.5 times as fast |
| Bone Ring | 6–15 | 80% | A kill restores 1% health |
| Sapphire Ring | 8–15 | 60% | +0.3 speed |
| Signet Ring | 9–15 | 60% | +13–16 attack |
| **Gravedigger’s Ring** | 0–6 | 100% | A kill restores 5% health |
| **Serpent Ring** | 2–9 | 80% | +13–18 dexterity |
| **Drowner’s Pearl** | 4–11 | 100% | +6–8 defence, you heal 2.5 times as fast |
| **Wolf Ring** | 6–13 | 60% | +11–14 attack, +0.3 speed |
| **Eye of Likho** | 8–15 | 35% | +21–26 attack, +14–18 dexterity |
| **Frozen Tear** | 9–15 | 90% | +16–20 defence |
| **Ring of Koshchei** | 11–15 | 80% | +10–11 attack, a kill restores 6% health |

### Bosses and shared rules

- **Parts of a set** are of the best tier that monsters of the dungeon drop and count as five tiers higher, two more than rare items. Each also adds something of its own set ⚑: health in the Drowned Crown (the armour 100, the ring 67, the others 50), dexterity in the Mother’s Talons (the armour 26, the ring 17, the others 13) and attack in the Curse of the Well (the armour 19, the ring 14, the others 9). A bag with one of them is golden.
- **Guaranteed boss reward:** a basic item one tier above the best of the dungeon, an elixir by the difficulty of the boss, see [Elixirs](#elixirs-), and a large amount of XP.
- **Loot is personal:** every participant gets their own roll and sees only their own items. Healing and drawing attention count as participation.
- **5% per boss kill** means 20 fights per collector item on average ⚑. It does not apply to regular monsters, because at several kills per minute the item would stop being rare.

### Synergies

The Drowner King, the Striga Mother and the Bies of the Well have a set of 4 parts each, one per slot. Bonuses apply from 2 and 4 equipped parts and end as soon as a part is taken off. With 2 parts of each of two sets, both of the smaller bonuses work. The weapon and class item parts match the class of the character that earned them.

| Set | 2 parts | 4 parts |
|---|---|---|
| Drowned Crown (Drowner King) | +20% HP | +20% damage, and the class item leaves a wave that pushes monsters back 3 tiles |
| Mother's Talons (Striga Mother) | +20% fire rate | +20% damage, and every 10th hit heals 5% HP |
| Curse of the Well (Bies of the Well) | +20% damage | +20% fire rate, and killing a monster restores 15% of full mana ⚑ |

- **The class item of a set** has a special of the set, also when worn alone ⚑. Drowned Crown: “Cold water slows monsters within 4 tiles of you by 50%”. Mother’s Talons: “Talons tear monsters within 3 tiles of you”. Curse of the Well: “The curse burns 3 monsters within 5 tiles of you every second”. See [Class items](#class-items-1).
- **The wave** starts at the player, wherever the class item is aimed, and reaches 4 tiles ⚑. A monster it pushes does not attack for those 0.3 s. Bosses and minibosses are too heavy for it.
- **Every 10th hit** counts hits on all monsters together, also those of the class item. Hits without the bonus do not count.
- **+20% damage** also applies to the class item.
- The description of a part shows how many parts of the set the player wears and which bonuses work.

## 9. Death

Death does not delete the character, its level or its items. The character returns to town at once, with full HP ⚑, and loses:

- **10% of its ranking points** ⚑,
- **luck:** the multiplier on rare and collector item chances drops by 0.1.

Luck starts at 1.0 and **never drops below 0.5**, so the 5% chance falls to 2.5% at worst. Defeating a boss restores 0.05, up to 1.0 ⚑. Without recovery, a few early deaths would punish the character forever.

- Everyone who fought the boss gets the luck back, before its loot is rolled ⚑. Minibosses and elites do not restore it.
- **Death screen:** opens in town and shows who killed the character, what it lost and what is left. The character is already safe, so it can stay open. A key held at the moment of death does not close it.
- **Leaving does not save anyone:** a character that is fighting stays in the world for 30 s, or 120 s in a dungeon or a party, after its player closes the page, logs out or switches to another character, and can die there. Fighting means being chased by a monster, or a hit given or taken in the last 5 s ⚑. Whoever comes back in that time continues the same game, and sees the death screen if it came to that.

### Nemesis

The monster that kills a player becomes its nemesis: it gets a name such as “Gorzyn the Grim” and a crown, and waits in the Outlands for revenge ⚑. Death should start a story and not only cost something.

- It lives where it lived before. A killer from a dungeon follows the player out and waits by the place where the well stood, because the dungeon itself closes ⚑.
- Regular monsters, elites and all members of groups can become one. Bosses and minibosses cannot, because they have places of their own, and neither can deep water. Such a death leaves the old nemesis as it is.
- It has 4 times the HP of its kind, or twice if it is an elite or the leader of a group, and deals 30% more damage. Every further kill of the same player adds 15% to that HP and 10 percentage points to the damage, up to 5 kills ⚑. In the simulator, with the faster fights, ordinary monsters then last about as long as an elite. Its level stays the same.
- **Revenge** gives back all the points and luck that its kills have cost, never more. It also leaves an item of the best tier the monster can drop, a potion, and a rare item with a chance of 15%, which luck lowers as usual ⚑. Others who help get the usual loot of its rank.
- Only the player’s own hit counts as revenge. If others kill it without that, it is back after 3 minutes.
- A character has one nemesis at a time. A new killer takes its place, and what the old one had taken is lost for good ⚑.
- It is saved with the character and waits however long it takes. It is in the world only while its player is in the same copy of the Outlands. Everyone there sees its crown and name, the player’s own in gold.
- The death screen introduces it, a crown on the minimap shows the way, on its edge when it is far, and a line on the screen reminds of it on coming to the Outlands.

## 10. Ranking

Points belong to a character. The board is shared by everyone and shows the character’s name, class, level and points, and the player’s own position. It lists the best 20 ⚑ and is at most a minute behind. It opens at the board in town, and anywhere with its button or the B key ⚑.

- Regular monster: `level^1.5` points, by the level of the monster. Leader of a group × 3, its minion × 0.4, mighty monster × 2, treasurer × 3, elite × 5, miniboss × 10 ⚑, boss × 50.
- Everyone who hurt the monster gets its full points. A far too weak monster gives fewer, like XP (section 3).
- The bonus for **equipped** gear adds up across all four slots:

| Item property | Bonus per slot |
|---|---|
| Tier | +0.4% per tier (0–6%) |
| Rare | an extra +5% |
| Collector | an extra +10% |

The maximum is +64%. We read the "equipment class" of the requirements as its tier ⚑. The bonus is computed at the moment of the kill.

## 11. Multiplayer

- Players see each other in town, in the Outlands and in dungeons.
- One account plays one character at a time. Starting in another window moves the game there ⚑.
- A character whose player lost the connection stays in the world for 30 s, so that they can come back and pulling the plug does not save anyone from death ⚑. In a dungeon or in a party it stays for 120 s, also after closing or refreshing the page, so the dungeon and the party wait too ⚑. Whoever logs out or switches to another character disappears at once, but not in a fight, see chapter 9.
- Monsters leave a character alone when its player is gone and it is not fighting ⚑. What lies on the ground for it does not disappear in that time.
- **No PvP:** the server does not check player-on-player hits at all.
- **Other players' projectiles are hidden by default.** The server does not send them, which also saves bandwidth. They can be turned on in the settings.
- Monster projectiles and class effects that affect the party are always visible.
- Parties of up to 8: gold nicknames above their heads and gold markers on the minimap, without HP ⚑. A marker of someone far away stays on the edge of the minimap, in their direction.
- Invitations are sent in town, in the party window (P), to players in the same copy of it. A party has no leader: anyone in it can invite, and nobody can be thrown out ⚑. Joining another party leaves the present one.
- A party always meets in the same copy of a location, even a full one. Logging out leaves the party, but whoever refreshes or closes the page, or loses the connection, has 120 s to come back to it.
- Everyone in the same copy of the Outlands sees where the others are, on the minimap and on the map, and can [teleport to them](#wellrim-town) ⚑.
- Chat is outside the first release because it needs moderation ⚑.

## 12. Screens and UI

1. Login, registration and a new password in place of a forgotten one.
2. Character select: a camp by a fire with 3 places, each taken (choose) or empty (create). The sheet of the chosen character has its level, XP, equipment, points and luck, the place where it was last seen, how many of the bosses of dungeons it has beaten and how often it died, with the buttons to play and delete it. The character played last is chosen already ⚑. The account window opens from here: change the password or the email, log out other browsers, delete the account.
3. Character creation: 6 classes with a preview, stats and item description.
4. HUD: HP, mana, XP, potions, class item with cooldown, equipment, backpack, minimap (dark in dungeons where nobody has been), luck, and groats in safe places. The wheel zooms the minimap out up to 8 times ⚑.
5. Storage, dragging items, item description compared with the equipped one.
6. Ranking.
7. Settings: separate music and effects volume, keys, other players' projectiles, the outline of the hero.
8. Death screen showing what was lost.
9. The plan, a page of its own at `/plan`: what is proposed, queued, in progress and done. Anyone can read it, and players suggest changes and react to them ⚑.
10. The map (M): all of the place where the player is, zoomed with the wheel towards the mouse. In the Outlands it shows everyone else, the party in gold and the others in light blue, and next to it a list with their levels and zones ⚑.
11. The admin panel (F2, or the button in the bottom left corner), which only admins have ⚑. It changes their own character to test the game: any level, the highest stats (level 50 and all elixirs) or none, immortality until the character leaves the game, any item or elixir in the backpack, and a way at once to any place, to a quiet spot in any zone, into a new copy of any dungeon, or to the door of its boss.

A character has a name of 3 to 16 letters, digits, "_" or "-", which need not be unique ⚑. Deleting a character requires typing its name. The interface is in English.

### Layout ⚑

The pictures show the game's view on a 1920 × 1080 screen, which is 384 × 216 art pixels. Every screen is readable from 1280 × 720 to 2560 × 1440 and still fits in 640 × 400.

- **HUD:** one panel on the right, 88 px wide, holds everything: minimap, zone and monster level, the player's HP, mana and XP, potions with their keys next to the bar they fill, equipment with the class item cooldown, a page of the backpack with the numbers of all pages below it, and luck. The page turns by itself when something lands on another one, but never while an item is dragged. On the lowest screens the minimap is lower, to make room ⚑. By a bag its items take the place of the buttons at the bottom, two rows of them or, on the lowest screens, one that can be scrolled, and a line below the player says how to take them ⚑. A row of small buttons at the bottom leads to town, to the character, the party, the ranking and the settings. The health of a boss, with its name, takes the place of the zone. The longest names take two lines, for which the minimap gives way on low screens. A zone with a long name shows its levels without "Lv", so that both fit on one line ⚑. The rest of the screen is the game, and the player stands in the middle of it.
- **Hints** help only the first character an account ever has, up to level 10 ⚑. There are three, one at a time, at the top of the screen, away from the fight. Each is shown for 6 seconds and, until it is used, again after half a minute ⚑: how to shoot, on coming to a place with monsters; the class item, once a monster is in sight and there is enough mana; and the potions, below 60% HP. Each names the key from the settings and is gone for good after the first use.
- **Other players** have only a nickname above their head. Their HP is never shown, not even in a party.
- **Item description** opens next to the panel while the mouse is over an item, in the equipment, the backpack, the chest or a bag. It has no buttons, only a line on what a double click does. On a touch screen a tap opens and closes it. The character key opens the character's stats on the other side of the screen, and the game goes on behind them, so items can be tried on while watching the numbers.
- **Dragging:** an item can be dragged between equipment, backpack and chest, where it changes places with what is there. Slots that accept it turn green. Dropped on the game, it falls to the ground, except from the chest. This is the only way to drop something. Between a bag and the backpack or the equipment it changes places too: what was there falls into the bag. Only Tab turns the page while dragging: holding an item over the numbers of the pages does nothing. An item stays in the slot where it was put, on any page, also with empty slots around it.
- **Class ratings** in character creation, 1 to 5, are computed from the balance tables: the worst class at something has 1 and the best 5.
- **Menu:** the login form stands next to a panorama of Wellrim: the Bies of the Well breathes and blinks behind the houses, in front of the moon, while the curse rises from the well and the heroes watch it. A lantern before the well is lit when the server answers. The character select is a night camp in Deepwood, with a tent for each slot. Creating and deleting a character darkens it.
- **Windows:** flat dark panels with a thin stone border and gold corners. The main action of a screen is red and there is only one.
- **Empty equipment slots** show the silhouette of what belongs there: the basic weapon and class item of the class, armour or a ring. Backpack and chest slots take anything, so they stay blank.
- **Slot borders** show rarity: grey is basic, blue is rare, gold is collector.
- **Comparison:** the item description shows the difference from the equipped item: green is better, red is worse.

| | |
|---|---|
| ![HUD](images/ui-hud.png) | ![Character select](images/ui-select.png) |
| ![Character creation](images/ui-create.png) | ![Character and item](images/ui-inventory.png) |
| ![Login](images/ui-login.png) | |

## 13. Art style and sound

- One dark, muted palette of 30 colours for the whole game and UI, and 8 vivid ones only for monster projectiles.
- It is always night. The ground is dark, flat and low in contrast; characters and monsters are clearly brighter than it, and monster projectiles are the brightest thing on screen. This follows the readability of Realm of the Mad God.
- Light comes from places: wells, lanterns, spells. Darkness around them falls off in dithered steps, never as a smooth gradient, and never dims monster projectiles.
- Characters and monsters have a half-transparent shadow under their feet.
- The scenery tells the story of the curse: bones, graves, dead trees, broken roofs, moss.
- Tiles and characters 16 × 16, elites, leaders of groups and mighty monsters 24 × 24, minibosses 32 × 32, bosses 56 × 56 and secret bosses 64 × 64. Large objects such as the well may be bigger. Integer scaling only, no smoothing.
- **Few details:** flat areas of colour, at most two or three shades of a material, no texture and no single-pixel decoration apart from eyes. If a detail does not help to recognise the thing, it is left out.
- **Bosses of dungeons** are only a step richer: rounded shapes in three or four shades of a material, but still few and large parts, with no ornaments on them ⚑.
- Dark outlines on characters and monsters. Light comes from the top left.
- **The player's own character** is always easy to find ⚑: a pale rim one pixel wide runs around it, which the settings can turn off, and behind scenery its silhouette shows through.
- **Readability:** monster projectiles have a bright core and vivid colours reserved only for them. Tests check that each of these is more vivid than anything else, and its contrast against every ground tile.
- **Effects never compete with threats.** This holds for class items and every later effect, because bosses fill the screen with projectiles in several phases and the player has to read all of them:
  - An effect lies on the ground, below characters and all projectiles, and lasts no longer than it has to.
  - Only two things are drawn over monsters, both below the projectiles of monsters: the mark of a special that strikes one, for 0.35 s, and the chips that fly off one that is hurt or dies, for at most 0.5 s ⚑.
  - Large areas are only an outline or as dark as the ground. Brighter pictures are few and small, and cover less than 12% of the area. A test checks it.
  - Effects are blocky: flat colours in blocks of 2 to 4 pixels, no gradients, no detailed flames or smoke.
  - Effects of other players are half transparent.
  - Particles are blocks of 2 to 4 pixels in muted colours, at most 400 at once: in a larger fight the oldest make room for new ones ⚑.
  - A projectile that hits something throws off four small splinters for about 0.2 s. Those of monsters are a muted shade of the projectile, never the reserved colours, and leave no trail.
  - A monster hurt by the player turns pale for 0.12 s. It is thrown back by 3 pixels, away from the player, stops there for 0.05 s and then catches up with where it really is ⚑. Bosses of dungeons are too heavy for that and only jerk by a pixel. Only the picture stops, never the world, and an attack goes on, so its warning is never late. Only the player's own hits do this, by the weapon or the class item, and only when the server has counted them, so it is a proof of a hit. With the flash, five chips in its own colours fly off it, away from the player, at most every 0.09 s.
  - A monster about to attack turns yellow, more and more. This is the only thing besides projectiles that uses a reserved colour, because it is a threat too ⚑.
  - The player's character blinks red for 0.3 s whenever it loses HP ⚑. The screen itself never shakes. A hit during a flash does not start it again, so quick hits blink instead of hiding the character.
  - Every loss of HP also has a sound, see below. Below 30% HP the edge of the game view stays red, in narrow steps ⚑.
  - The picture of a dying monster stands still for 0.08 s, pale, before it bursts ⚑.
  - When one blow of the player kills at least three monsters, a bigger burst of gold and ember spreads on the ground between them, with a deep boom ⚑.
  - A dying monster breaks into 16 blocks of its own picture, a little darker, which fall to the ground and are gone after 0.6 s ⚑. Chips in its colours and a ring of dust burst out of it, more of them the bigger it is. A boss of a dungeon goes in six blows and a last big one, within a second.
  - When a kill gives the player XP, a few pale blocks fly from the monster to the player ⚑.
  - A bag with a rare item lands in a blue fountain and one with a collector item in a larger golden one. Both glimmer for as long as they lie there, so the best loot is seen from afar ⚑.
- Animations: idle 2 frames, walk 4, attack 2, and for bosses of dungeons 4, 4 and 3, facing down, up and sideways (mirrored). Monsters have one view, mirrored when they move left. For a second after an attack they look at the closest player instead. Bosses of dungeons are drawn from the front and never mirrored ⚑.
- Our own pixel font, 12 px high with 7 px capitals. It covers ASCII and Polish letters so that names display correctly ⚑. Labels and buttons are in capitals, sentences and names are not.
- All art is made in this repository as text files (a grid of palette indices), from which a script builds a PNG atlas. We use no third-party assets.
- Music and effects: chiptune generated in the browser, with no external recordings ⚑. Separate themes for the town, the Outlands, dungeons and bosses.
- **Sounds tell how much something matters** ⚑:
  - The player being hit has three sounds: a quiet tick for less than 4% of the full HP, at most every 0.5 s, a blow, and a long heavy one from 12%. Losses within a quarter of a second count together. A lighter hit never silences a heavier one. A blow and a heavy one make the music and all other effects 6 dB quieter for 0.2 s.
  - Below 30% HP a heart beats, once per second and twice per second from 10% down, until HP is back at 35%. The music is 3 dB quieter for as long. After 8 s the beats are half as loud.
  - Every kind of floor that is about to become dangerous in an arena has its own rising warning: the lane of a charge, a well or a glowing wall, water, fire, and brambles or webs.
  - Each class has its own shot, in three versions that never repeat twice in a row, deeper from weapons of tier 7. Shots of monsters are duller and quieter, and 12 or more at once add a heavy one.
  - Each class item, everything it does, and each kind of special has a sound of its own.
  - Rewards are the louder the better they are: picking something up, a basic bag, a rare bag, a new level, a collector bag. The music steps back for the last one. A portal that opens and a finished daily mission are heard too.
- Every monster has its own sound of being hurt and of dying, which fits what it looks like: the drowner gurgles, the wolf yelps, the scarecrow only rustles and its pole breaks, Koshchei falls apart into bones and his crown rolls away. The leader of a group and a mighty monster are deeper than the regular monster they resemble and minions are higher ⚑.
