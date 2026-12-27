import {
  CLASS_ITEMS,
  classOf,
  isSafe,
  Kind,
  Location,
  TICKS_PER_SECOND,
  type Character,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import type { Action } from './settings.js';
import { el } from './ui/components.js';

/** Short hints on the controls for the first character of an account. Each is gone after its first use. */

const HINTS = ['potion', 'shoot', 'item'] as const;
export type Hint = (typeof HINTS)[number];

/** Whoever got this far without one of them does not need it. */
const LAST_LEVEL = 10;
/** The share of the health below which the potions are worth a hint. */
const LOW_HEALTH = 0.6;

/** How long a hint is shown, and how long it then stays away before it comes back, in ticks. */
const SHOWN_TICKS = 6 * TICKS_PER_SECOND;
const AWAY_TICKS = 30 * TICKS_PER_SECOND;

const STORAGE_KEY = 'damn.hints';

/** What decides which hint helps right now. */
export interface Situation {
  level: number;
  /** Whether nobody can fight here. */
  isSafe: boolean;
  /** Whether a monster is in sight. */
  isMonsterNear: boolean;
  /** Whether there is enough mana for the class item. */
  canUseItem: boolean;
  /** 0 to 1. */
  health: number;
  healthPotions: number;
}

/** The hint to show now, the most urgent first, or null. */
export function hintFor(now: Situation, done: ReadonlySet<Hint>): Hint | null {
  if (now.isSafe || now.level > LAST_LEVEL) return null;
  const helps: Record<Hint, boolean> = {
    potion: now.health < LOW_HEALTH && now.healthPotions > 0,
    shoot: true,
    // One thing at a time.
    item: done.has('shoot') && now.isMonsterNear && now.canUseItem,
  };
  return HINTS.find((hint) => helps[hint] && !done.has(hint)) ?? null;
}

/** A hint that helps right now, since when, and the last moment when it did. */
export interface Turn {
  hint: Hint;
  since: number;
  last: number;
}

/** Goes on with the turn of a hint, or starts one, also when it has not helped for a while. */
export const turnAt = (before: Turn | null, hint: Hint, tick: number): Turn =>
  before?.hint === hint && tick - before.last < SHOWN_TICKS
    ? { ...before, last: tick }
    : { hint, since: tick, last: tick };

/** A hint is shown only for a moment, takes a break and comes back. */
export const isShown = ({ since, last }: Turn) =>
  (last - since) % (SHOWN_TICKS + AWAY_TICKS) < SHOWN_TICKS;

/** Reads which hints this character is done with. The text may be missing or edited by hand. */
export function parseDone(text: string | null, character: number): Set<Hint> {
  try {
    const stored = JSON.parse(text ?? 'null') as { character?: unknown; done?: unknown } | null;
    const { done } = stored ?? {};
    if (stored?.character === character && Array.isArray(done))
      return new Set(HINTS.filter((hint) => done.includes(hint)));
  } catch {
    // Start from the beginning.
  }
  return new Set();
}

/** `storage` may refuse to work, as in some private windows. The hints then come back later. */
export function createHints(
  storage: () => Pick<Storage, 'getItem' | 'setItem'>,
  keyName: (action: Action) => string,
) {
  const root = el('p', 'hint');
  root.hidden = true;
  root.role = 'status';
  /** Null for everyone who gets no hints. */
  let character: Pick<Character, 'id' | 'class'> | null = null;
  let done = new Set<Hint>();
  let location: Location = Location.town;
  let potions = 0;
  let turn: Turn | null = null;
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  function show(text: string) {
    if (text === shown) return;
    shown = text;
    root.textContent = text;
    root.hidden = text === '';
  }

  function textOf(hint: Hint, { itemEffect }: ReturnType<typeof classOf>) {
    switch (hint) {
      case 'shoot':
        return 'Hold the left mouse button to attack';
      case 'item':
        return `Press ${keyName('item')} to use your class item.\n${itemEffect}.`;
      case 'potion':
        return `Press ${keyName('healthPotion')} to drink a health potion, or ${keyName('manaPotion')} for mana`;
    }
  }

  function finish(hint: Hint) {
    if (!character || done.has(hint)) return;
    done.add(hint);
    show('');
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify({ character: character.id, done: [...done] }));
    } catch {
      // Kept in memory only.
    }
  }

  return {
    root,
    /** The player has done what this hint is about. */
    finish,
    /** The player enters the game with this character. */
    play({ id, class: classId, newcomer }: Character) {
      character = newcomer ? { id, class: classId } : null;
      potions = 0;
      show('');
      try {
        done = parseDone(storage().getItem(STORAGE_KEY), id);
      } catch {
        done = new Set();
      }
    },
    receive(message: WorldMessage) {
      if (!character) return;
      if (message.t === 'entered') {
        location = message.location;
        turn = null;
        show('');
      }
      if (message.t !== 'snapshot') return;
      const { tick, level, hp, maxHp, mana, healthPotions, manaPotions, entities } = message;
      // Nothing but drinking takes them away.
      if (healthPotions + manaPotions < potions) finish('potion');
      potions = healthPotions + manaPotions;
      const now = {
        level,
        isSafe: isSafe(location),
        isMonsterNear: entities.some(({ kind }) => kind !== Kind.player),
        canUseItem: mana >= CLASS_ITEMS[character.class].mana,
        health: hp / maxHp,
        healthPotions,
      };
      const hint = hintFor(now, done);
      if (!hint) return show('');
      turn = turnAt(turn, hint, tick);
      show(isShown(turn) ? textOf(hint, classOf(character.class)) : '');
    },
  };
}
