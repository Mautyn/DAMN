/**
 * Every component on one page, for working on the UI: `pnpm dev`, then /gallery.html.
 * It is not part of the production build.
 */
import { POTIONS } from '@damn/shared';
import {
  createBar,
  createButton,
  createIcon,
  createItemWindow,
  createPotion,
  createRating,
  createSlot,
  el,
  type ItemDescription,
  type SlotContent,
} from './components.js';

const nothing = () => undefined;
const bow: ItemDescription = {
  name: 'Gallows Bow',
  icon: 'ui/weapons/bow',
  rarity: 'rare',
  tier: 5,
  stats: [
    { label: 'Damage', value: 48, equipped: 42 },
    { label: 'Range', value: 9, equipped: 9 },
    { label: 'Shots/s', value: 1.5, equipped: 1.6 },
  ],
  effects: ['Arrows pierce all targets'],
};
const signet: ItemDescription = {
  name: 'Drowned King’s Signet',
  icon: 'ui/gear/drowned-ring',
  rarity: 'collector',
  tier: 5,
  stats: [{ label: 'Health', value: 58, equipped: 42 }],
  effects: ['+40 health'],
  set: {
    name: 'Drowned Crown',
    worn: 2,
    size: 4,
    bonuses: [
      { parts: 2, text: '+10% health', works: true },
      { parts: 4, text: 'Your class item pushes monsters back', works: false },
    ],
  },
};
const armour: SlotContent = { name: 'Armour', icon: 'ui/gear/armour', rarity: 'basic' };
const ring: SlotContent = { name: 'Ring', icon: 'ui/gear/ring', rarity: 'collector' };
const quiver: SlotContent = { name: 'Quiver', icon: 'ui/class-items/quiver', rarity: 'basic' };

const slots = (label: string, items: (SlotContent | null)[]) =>
  items.map((item) => {
    const slot = createSlot(label, () => slot.select(slot.root.ariaPressed !== 'true'));
    slot.set(item);
    return slot;
  });
const shapes = slots('Empty equipment slot', [null, null, null, null]);
[bow, quiver, armour, ring].forEach(({ icon }, i) => shapes[i]?.set(null, icon));
const equipment = slots('Empty equipment slot', [quiver, bow, armour, ring]);
equipment[0]?.setCooldown(4.2);
const backpack = slots('Empty backpack slot', [bow, ring, armour, null, null, null, null, null]);
backpack[0]?.select(true);

const hp = createBar('hp', 'Health');
hp.set(312, 376);
const mana = createBar('mana', 'Mana');
mana.set(96, 180);
const potion = createPotion(POTIONS.health, nothing);
potion.set(3, 'F');
const xp = createBar('xp', 'Experience');
xp.set(590, 1000);

const field = (label: string, { type = 'text', value = '', placeholder = '' }) => {
  const input = el('input');
  input.type = type;
  input.value = value;
  input.placeholder = placeholder;
  return el('label', 'field', el('span', '', label), input);
};
const slider = el('input');
slider.type = 'range';
const disabled = createButton('Disabled', nothing);
disabled.disabled = true;

document.body.append(
  el(
    'main',
    '',
    el(
      'section',
      'window stack',
      el('h2', 'heading title', 'Shade'),
      createIcon('characters/shade/idle-down', 3),
      createRating(3),
    ),
    el(
      'section',
      'window stack',
      field('Nickname', { value: 'Żółw_7' }),
      field('Password', { type: 'password', value: 'password' }),
      field('Email', { placeholder: 'you@example.com' }),
      el('label', 'field', el('span', '', 'Music'), slider),
      el('p', 'error', 'Wrong email or password.'),
      createButton('Create', nothing, 'primary'),
      createButton('Back', nothing),
      disabled,
      createButton('Log in instead', nothing, 'link'),
    ),
    createItemWindow(bow, [
      createButton('Equip', nothing, 'primary'),
      createButton('Drop', nothing),
    ]),
    createItemWindow(signet),
    el(
      'section',
      'window',
      el('p', '', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
      el('p', '', 'abcdefghijklmnopqrstuvwxyz'),
      el('p', '', 'ĄĆĘŁŃÓŚŹŻ ąćęłńóśźż'),
      el('p', '', '0123456789 !"#$%&\'()*+,-./'),
      el('p', '', ':;<=>?@[\\]^_`{|}~ …–—’„”×·•●'),
      el('p', 'muted', 'Zażółć gęślą jaźń.'),
      el('p', 'muted', 'The quick brown fox jumps.'),
    ),
  ),
  el(
    'aside',
    'side-panel caps',
    el('div', 'minimap'),
    el('p', 'row', 'Meadows', el('span', 'muted', 'Lv 2–6')),
    el('p', 'row title', 'Borys', el('span', 'muted', 'Lv 18')),
    hp.root,
    mana.root,
    potion.root,
    xp.root,
    el('div', 'slots', ...equipment.map(({ root }) => root)),
    el('div', 'slots', ...shapes.map(({ root }) => root)),
    el('p', 'row muted', 'Space', el('span', '', 'Luck 0.9')),
    el('div', 'slots', ...backpack.map(({ root }) => root)),
    createButton('R  Town', nothing),
  ),
);
