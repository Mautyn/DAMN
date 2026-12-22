import { MAX_LEVEL, POTIONS, xpToNext, type PotionKind } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, createPotion, el } from './ui/components.js';
import { formatLuck } from './ui/format.js';

/**
 * The level, luck, health, mana, potions and experience of the player. The full HUD will take their
 * place.
 */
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
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  return {
    root,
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
