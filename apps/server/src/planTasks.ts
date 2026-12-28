import type { PlanStatus } from '@damn/shared';

export interface PlanTask {
  /** Lowercase words with hyphens. Never change it, because reactions are stored under it. */
  id: string;
  status: PlanStatus;
  /** Up to 60 characters. */
  title: string;
  /** Up to 500 characters: what changes for players and why. */
  text: string;
  /** Who suggested it, when it was not the plan itself. */
  by?: string;
}

/**
 * The team's cards on the board at /plan. What players suggest is in the database instead. To add
 * an idea, add an entry with the status `proposed`. Whoever starts or finishes a task changes its
 * status in the same pull request. Within a column the board keeps this order.
 */
export const PLAN_TASKS: readonly PlanTask[] = [
  {
    id: 'town-chat',
    status: 'proposed',
    title: 'Chat between players',
    text: 'Talking in town and in a party. Left out of the first release, because it needs moderation.',
  },
  {
    id: 'weak-monsters-ignore',
    status: 'proposed',
    title: 'Weak monsters leave strong players alone',
    text: 'A monster 10 or more levels below you attacks only when attacked. In a test a level 33 character had to kill 65 of them on the way back, for almost no reward.',
    by: 'Game tester',
  },
  {
    id: 'attackers-limit',
    status: 'proposed',
    title: 'Fewer attackers at once',
    text: 'At most 4 single monsters attack one player and the others wait. Groups, lairs and bosses stay as they are. In 13 of 16 deaths in tests at least 3 monsters were chasing.',
    by: 'Game tester',
  },
  {
    id: 'early-luck',
    status: 'proposed',
    title: 'Luck you can win back early',
    text: 'Up to level 10 death takes no luck, and minibosses restore some. Now only bosses do, and the first one is level 15.',
    by: 'Game tester',
  },
  {
    id: 'clearer-map-and-toadstool',
    status: 'proposed',
    title: 'Clearer minimap and toadstool',
    text: 'The Mire is brown on the minimap but green in the game, and the toadstool looks like the mushrooms that are only scenery.',
    by: 'Game tester',
  },
  {
    id: 'town-bounties',
    status: 'proposed',
    title: 'Bounties on the board in town',
    text: 'Three short goals to choose from, such as defeating 10 drowners or the Werewolf, for a potion or an item.',
    by: 'Game tester',
  },
  {
    id: 'great-wolf-pack',
    status: 'proposed',
    title: 'A gentler great wolf',
    text: 'The pack of the great wolf hits a little less hard in the inner Deepwood. In the latest test it caused 4 of the 7 deaths of new characters, all on levels 7 to 10.',
    by: 'Game tester',
  },
  {
    id: 'one-wave-few-hits',
    status: 'proposed',
    title: 'One wave of shots hits only a few times',
    text: 'At most 3 shots of one wave hit the same player. Now up to 16 do when someone stands where the wave starts. In a test one wall of skulls of Chernobog took 57% of the health of a mage with rare items at once and killed them. In the simulator an erupting well took up to 59%. Such places would still hurt, but nobody would go from half of their health to death in one moment.',
    by: 'Game tester',
  },

  {
    id: 'zone-levels-line',
    status: 'done',
    title: 'Zone name and levels on one line',
    text: 'In the Cinderlands and the Blacklands the levels, such as 28-40, now fit next to the name. They used to wrap to a second line, and everything below in the panel moved down.',
    by: 'Game tester',
  },
  {
    id: 'boss-reward-upgrade',
    status: 'done',
    title: 'Boss rewards by the level of the dungeon',
    text: 'The higher the dungeon, the better the loot of its boss. The sure item is one tier better than anything ordinary monsters drop there, and the chance of a rare one grows from 22% in the first dungeon to 40% in the last.',
    by: 'Game tester',
  },
  {
    id: 'hurt-feedback',
    status: 'done',
    title: 'Feel it when you get hit',
    text: 'Getting hit has a sound of its own, and below 30% health the edge of the screen turns red. Before, the character only blinked red.',
    by: 'Game tester',
  },
  {
    id: 'telling-sounds',
    status: 'done',
    title: 'Sounds that tell more',
    text: 'The worse the hit, the heavier its sound, and a heart beats below 30% health. Dangerous floors in boss fights are heard before they hurt. Every class has its own shots and powers, and the best loot is the loudest.',
    by: 'Game tester',
  },
  {
    id: 'better-first-loot',
    status: 'done',
    title: 'First loot better than the starting gear',
    text: 'The first character of an account never finds weapons or class items of tier 0, only tier 1 and up. Later characters find them as before.',
    by: 'Game tester',
  },
  {
    id: 'control-hints',
    status: 'done',
    title: 'Hints for the first minutes',
    text: 'The first character of an account gets three short hints, on shooting, the class item and potions. Each is gone for good after the first use.',
    by: 'Game tester',
  },
  {
    id: 'travel-wells',
    status: 'done',
    title: 'A map that zooms out, with a teleport to players',
    text: 'The wheel zooms the minimap out, and M opens the map of the whole place. In the Outlands it shows everyone else, and a click teleports to them, though not in a fight. The way back after death took up to 45 s of running. It replaces the idea of a travel well in each zone.',
  },
  {
    id: 'quicker-dungeon-crowds',
    status: 'done',
    title: 'Quicker fights on the way to the hardest bosses',
    text: 'Ordinary monsters of the Blacklands dungeons have 40% less health and hit 20% harder. In a test an archer of level 50 without rare items needed 20 to 24 hits for each and was rarely in danger. The bosses stay as they are.',
    by: 'Game tester',
  },
  {
    id: 'attack-warnings',
    status: 'done',
    title: 'Monsters show that they are about to attack',
    text: 'Ordinary monsters light up for a moment before every attack, longer when they fight from close by. Stunning or pushing them stops the attack. In dungeons from level 20 on every other shot goes to where you are heading, so running in circles is no longer enough.',
    by: 'Game tester',
  },
  {
    id: 'even-classes',
    status: 'done',
    title: 'Fairer classes against the last bosses',
    text: 'The Mage, the Archer and the Shade get more health and defence on high levels, and the Warrior more defence. The thorns of the Herbalist hurt more, and monsters caught by them take 15% more damage from everyone for 2 s.',
    by: 'Game tester',
  },
  {
    id: 'heavier-hits',
    status: 'done',
    title: 'Hits with more weight',
    text: 'A monster that is hit is thrown back a little and stops for a moment, and a dying one stands still before it bursts. One blow that kills three ends in a bigger burst. The screen still never shakes.',
    by: 'Game tester',
  },
  {
    id: 'well-overflows',
    status: 'done',
    title: 'A well overflows',
    text: 'Every few minutes a cursed well bursts open in the Outlands near players. Three waves come out in 90 s, each bigger, and then a miniboss. Whoever closes the well shares a chest. In a test a level 45 character met nothing new for 5 minutes.',
    by: 'Game tester',
  },
  {
    id: 'nemesis',
    status: 'done',
    title: 'The monster that killed you',
    text: 'Whoever kills you gets a name, a crown and a bit more strength, and brags about it. It waits where you fell and is marked on your map. Beat it to win back the lost points and luck, and a better item.',
    by: 'Game tester',
  },
  {
    id: 'runaway-treasurer',
    status: 'done',
    title: 'The runaway treasurer',
    text: 'Sometimes a small Skarbnik with a sack appears and runs away. Every hit shakes something out of the sack, and if you catch it in 20 s, you get all of it. It never attacks.',
    by: 'Game tester',
  },
  {
    id: 'deeper-well',
    status: 'done',
    title: 'Deeper and deeper',
    text: 'After the boss of a Blacklands dungeon you can leave with the reward or go deeper. Each level is harder, adds a curse of your choice and raises the chance of rare items. Dying costs half of the reward.',
    by: 'Game tester',
  },
  {
    id: 'deployment',
    status: 'queued',
    title: 'The game at well-damn.pl',
    text: 'A server of our own, so that everyone plays in one world. Until then there is only the single-player demo.',
  },
  {
    id: 'backups-and-terms',
    status: 'queued',
    title: 'Backups and legal documents',
    text: 'Daily copies of the database outside the server, a privacy policy and terms of service.',
  },
  {
    id: 'closed-tests',
    status: 'queued',
    title: 'Closed tests and launch',
    text: 'Tests with invited players, a way to report bugs, and alerts when something breaks.',
  },

  {
    id: 'daily-missions',
    status: 'started',
    title: 'Moot Hall with daily missions',
    text: 'A house in town where the reeve gives three missions a day, from easy to hard, and pays for them. What they pay and ask for is still being decided.',
  },
  {
    id: 'easier-start',
    status: 'started',
    title: 'A gentler way into the Outlands',
    text: 'Monsters near the start have less health, and they get harder more slowly farther away.',
  },
  {
    id: 'load-tests',
    status: 'started',
    title: 'Load tests',
    text: 'The server keeps up with 100 bots. Still to check: a real server and ordinary laptops.',
  },
  {
    id: 'playtests',
    status: 'started',
    title: 'Regular playtests',
    text: 'A tester plays the game, watches its feel, balance and speed, and suggests changes here.',
  },

  {
    id: 'special-class-items',
    status: 'done',
    title: 'Special effects of rare class items',
    text: 'Every rare class item and every one from a boss does something of its own when used: hounds bite, traps hold monsters, ravens bring mana. Each looks different too.',
  },
  {
    id: 'character-camp',
    status: 'done',
    title: 'Characters by the campfire',
    text: 'Your characters wait in a night camp, with their equipment, points, last place, beaten bosses and deaths.',
  },
  {
    id: 'fast-roads',
    status: 'done',
    title: 'Roads that make you faster',
    text: 'Eight old roads lead from the starting point to the Blacklands. On them you walk at 150% speed, so the way there takes under a minute.',
  },
  {
    id: 'plan-board',
    status: 'done',
    title: 'This board',
    text: 'What is done and what comes next, with suggestions and reactions of players.',
  },
  {
    id: 'shared-loot',
    status: 'done',
    title: 'Loot for other classes',
    text: 'Monsters also drop items that other classes can use, to keep for another character.',
  },
  {
    id: 'account-security',
    status: 'done',
    title: 'Safer accounts',
    text: 'Password reset, email confirmation, a window to manage the account, and roles.',
  },
  {
    id: 'monster-return',
    status: 'done',
    title: 'Slower return of monsters',
    text: 'Killed monsters stay away for longer, there are fewer lairs, and a cleared one stays empty.',
  },
  {
    id: 'balance-test',
    status: 'done',
    title: 'Full balance test',
    text: 'Groups, lairs, bosses and all six classes measured from level 1 to 50.',
  },
  {
    id: 'item-tier-looks',
    status: 'done',
    title: 'Every tier looks different',
    text: 'The trim of an item shows its tier, so a better sword no longer looks like the old one.',
  },
  {
    id: 'item-shadows',
    status: 'done',
    title: 'Silhouettes of missing items',
    text: 'Empty equipment slots show what belongs in them.',
  },
  {
    id: 'screens',
    status: 'done',
    title: 'HUD and all screens',
    text: 'One panel with everything needed in a fight, a character window and dragging of items.',
  },
  {
    id: 'ranking',
    status: 'done',
    title: 'Ranking',
    text: 'Points for every kill, more with better equipment, and a board of the best characters.',
  },
  {
    id: 'death',
    status: 'done',
    title: 'Death and luck',
    text: 'Dying costs points and luck, and beating a boss brings luck back.',
  },
  {
    id: 'well-bies',
    status: 'done',
    title: 'Bottom of the Well',
    text: 'The hardest dungeon, with the Bies of the Well as its boss.',
  },
  {
    id: 'striga-mother',
    status: 'done',
    title: 'Striga’s Nest',
    text: 'A dungeon with the Striga Mother as its boss.',
  },
  {
    id: 'drowner-king',
    status: 'done',
    title: 'Sunken Crypt',
    text: 'A dungeon with the Drowner King as its boss.',
  },
  {
    id: 'item-sets',
    status: 'done',
    title: 'Collector items and sets',
    text: 'Parts dropped by one boss give bonuses when worn together.',
  },
  {
    id: 'potions',
    status: 'done',
    title: 'Mana and potions',
    text: 'Class items take mana, and potions of health and mana drop from monsters.',
  },
  {
    id: 'lairs',
    status: 'done',
    title: 'Lairs',
    text: 'Small places in the Outlands with a miniboss, its guards and a chest.',
  },
  {
    id: 'monster-groups',
    status: 'done',
    title: 'Groups of monsters',
    text: 'Leaders with minions that fight together. Hurt monsters heal slowly.',
  },
  {
    id: 'item-models',
    status: 'done',
    title: '91 item models',
    text: 'Weapons, armour, rings and class items for levels 1 to 50.',
  },
  {
    id: 'elixirs',
    status: 'done',
    title: 'Elixirs that raise stats forever',
    text: 'Every boss and miniboss leaves one or two, and the harder it is, the rarer the stat. Each class can drink 100 of them, with a limit for every stat.',
  },
  {
    id: 'projectile-looks',
    status: 'done',
    title: 'Looks and motions of projectiles',
    text: 'Shots that wave, bend and return, and monsters that break into blocks.',
  },
  {
    id: 'level-50',
    status: 'done',
    title: 'Levels up to 50',
    text: 'The maximum level went up from 20 to 50.',
  },
  {
    id: 'simulator',
    status: 'done',
    title: 'Balance simulator',
    text: 'Bots fight every monster on every level and report what is too easy or too hard.',
  },
  {
    id: 'ten-dungeons',
    status: 'done',
    title: 'Ten more dungeons',
    text: 'Two more in every zone. Each opens from a monster of that zone and has monsters and a boss of its own that live nowhere else.',
  },
  {
    id: 'dungeon-exploration',
    status: 'done',
    title: 'Dungeons to explore',
    text: 'The map stays dark until you have been there, dungeons have more branches, and the harder ones hide a secret.',
  },
  {
    id: 'dungeons',
    status: 'done',
    title: 'Dungeons and portals',
    text: 'A new layout every time, and a way out where the boss dies.',
  },
  {
    id: 'vault',
    status: 'done',
    title: 'Vault',
    text: 'A chest shared by all characters of an account.',
  },
  {
    id: 'parties',
    status: 'done',
    title: 'Parties',
    text: 'Up to 8 players who always meet in the same copy of a place.',
  },
  {
    id: 'loot',
    status: 'done',
    title: 'Equipment and loot',
    text: 'Four equipment slots, a backpack and better items from stronger monsters.',
  },
  {
    id: 'class-items',
    status: 'done',
    title: 'Class items',
    text: 'Every class has an item of its own with a special effect.',
  },
  {
    id: 'outlands',
    status: 'done',
    title: 'Outlands',
    text: 'An open world of five zones with their own monsters, harder the farther from the well.',
  },
  {
    id: 'demo',
    status: 'done',
    title: 'Single-player demo',
    text: 'The whole game in the browser, without a server.',
  },
  {
    id: 'travel',
    status: 'done',
    title: 'Travel through wells',
    text: 'Wells lead between places, and a teleport leads back to town.',
  },
  {
    id: 'town',
    status: 'done',
    title: 'Town of Wellrim',
    text: 'A safe place where everyone meets.',
  },
  {
    id: 'classes',
    status: 'done',
    title: 'Six classes',
    text: 'Warrior, Welldigger, Archer, Shade, Mage and Herbalist, each with its own weapon.',
  },
  {
    id: 'levelling',
    status: 'done',
    title: 'Stats and experience',
    text: 'Characters grow stronger with every level.',
  },
  {
    id: 'settings',
    status: 'done',
    title: 'Settings',
    text: 'Volume, keys and projectiles of other players.',
  },
  {
    id: 'sound',
    status: 'done',
    title: 'Music and sound effects',
    text: 'Chiptunes made by the game itself, different in every kind of place.',
  },
  {
    id: 'characters',
    status: 'done',
    title: 'Three character slots',
    text: 'Characters are saved with their levels, items and points.',
  },
  {
    id: 'accounts',
    status: 'done',
    title: 'Registration and login',
    text: 'An account keeps the characters safe on the server.',
  },
  {
    id: 'combat',
    status: 'done',
    title: 'Movement, shooting and monsters',
    text: 'Smooth walking, projectiles to dodge, and monsters that notice and chase players.',
  },
  {
    id: 'art-style',
    status: 'done',
    title: 'Pixel art and font',
    text: 'One dark palette, with every picture drawn for this game.',
  },
];
