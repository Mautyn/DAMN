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
    id: 'monster-return',
    status: 'started',
    title: 'Slower return of monsters',
    text: 'Killed monsters stay away for longer, there are fewer lairs, and a cleared one stays empty.',
  },
  {
    id: 'easier-start',
    status: 'started',
    title: 'A gentler way into the Outlands',
    text: 'Monsters near the start have less health, and they get harder more slowly farther away.',
  },
  {
    id: 'item-shadows',
    status: 'started',
    title: 'Silhouettes of missing items',
    text: 'Empty equipment slots show what belongs in them.',
  },
  {
    id: 'shared-loot',
    status: 'started',
    title: 'Loot for other classes',
    text: 'Monsters also drop items that other classes can use, to keep for another character.',
  },
  {
    id: 'balance-test',
    status: 'started',
    title: 'Full balance test',
    text: 'Groups, lairs, bosses and all six classes measured from level 1 to 50.',
  },
  {
    id: 'load-tests',
    status: 'started',
    title: 'Load tests',
    text: 'The server keeps up with 100 bots. Still to check: a real server and ordinary laptops.',
  },
  {
    id: 'account-security',
    status: 'started',
    title: 'Safer accounts',
    text: 'Stronger protection of accounts, and roles that decide who can do what.',
  },
  {
    id: 'playtests',
    status: 'started',
    title: 'Regular playtests',
    text: 'A tester plays the game, watches its feel, balance and speed, and suggests changes here.',
  },

  {
    id: 'plan-board',
    status: 'done',
    title: 'This board',
    text: 'What is done and what comes next, with suggestions and reactions of players.',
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
    text: 'Volume, keys, projectiles of other players and screen shake.',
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
    text: 'One dark palette of 32 colours, with every picture drawn for this game.',
  },
];
