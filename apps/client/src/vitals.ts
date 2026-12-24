import { MAX_LEVEL, POTIONS, xpToNext, type PotionKind } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, createPotion, el } from './ui/components.js';
import { formatLuck } from './ui/format.js';

/** Below this share of the health the edge of the screen turns red. */
const LOW_HEALTH = 0.3;

export const isHealthLow = (hp: number, maxHp: number) => hp > 0 && hp < maxHp * LOW_HEALTH;

/** The level, luck, health, mana, potions and experience of the player. */
export function createVitals(
  onDrink: (potion: PotionKind) => void,
  keyName: (potion: PotionKind) => string,
) {
  const level = el('strong', 'title');
  const luck = el('span', 'muted');
  const hp = createBar('hp', 'Health');
  const mana = createBar('mana', 'Mana');
  const xp = createBar('xp', 'Experience');
  const healthPotion = createPotion(POTIONS.health, () => onDrink('health'));
  const manaPotion = createPotion(POTIONS.mana, () => onDrink('mana'));
  const root = el(
    'div',
    '',
    el('p', 'row', level, luck),
    el('div', 'with-potion', hp.root, healthPotion.root),
    el('div', 'with-potion', mana.root, manaPotion.root),
    xp.root,
  );
  root.id = 'vitals';
  root.hidden = true;
  const edge = el('div', '');
  edge.id = 'low-health';
  edge.hidden = true;
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  return {
    root,
    edge,
    receive(message: WorldMessage) {
      if (message.t !== 'snapshot') return;
      const { healthPotions, manaPotions } = message;
      const keys = [keyName('health'), keyName('mana')] as const;
      const next = [
        message.level,
        message.xp,
        message.hp,
        message.maxHp,
        message.mana,
        message.maxMana,
        healthPotions,
        manaPotions,
        message.luck,
        ...keys,
      ].join();
      if (next === shown) return;
      shown = next;
      root.hidden = false;
      edge.hidden = !isHealthLow(message.hp, message.maxHp);
      level.textContent = `Lv ${message.level}`;
      luck.textContent = `Luck ${formatLuck(message.luck)}`;
      hp.set(message.hp, message.maxHp);
      mana.set(message.mana, message.maxMana);
      healthPotion.set(healthPotions, keys[0]);
      manaPotion.set(manaPotions, keys[1]);
      // Nothing is left to earn on the highest level, so the bar stays full.
      const needed = xpToNext(message.level);
      xp.set(message.level < MAX_LEVEL ? message.xp : needed, needed);
    },
  };
}
