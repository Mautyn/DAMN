import { FREE_STORAGE_PAGES, STORAGE_PAGES } from './item.js';
import type { PotionKind } from './potion.js';

/** What coins buy, see docs/GDD.md. None of it makes a character stronger than loot does. */

/** Who sells it: the whisperer and the cloth merchant on the market, or the chest of the vault. */
export type Shop = 'potions' | 'dyes' | 'chest';

/** The colours of the clothes. What they look like is in `apps/client/src/dyes.ts`. */
export const DYES = ['moss', 'rowan', 'well', 'amber', 'plum', 'bone', 'curse'] as const;
export type Dye = (typeof DYES)[number];

interface Sold {
  /** Stored in the database for what is bought once, so it must never change. */
  id: string;
  name: string;
  price: number;
}
export type Ware =
  | (Sold & { shop: 'potions'; potion: PotionKind })
  | (Sold & { shop: 'dyes'; dye: Dye })
  /** Another page of the chest. They are sold in order. */
  | (Sold & { shop: 'chest'; page: number });

const dye = (id: Dye, name: string, price: number): Ware => ({
  id: `dye-${id}`,
  name,
  price,
  shop: 'dyes',
  dye: id,
});
const PAGE_PRICES = [1500, 4000, 8000];

/** Everything for sale. It travels as its place in this list, so add new things at the end. */
export const WARES: readonly Ware[] = [
  { id: 'health-potion', name: 'Health Potion', price: 25, shop: 'potions', potion: 'health' },
  { id: 'mana-potion', name: 'Mana Potion', price: 25, shop: 'potions', potion: 'mana' },
  dye('moss', 'Moss', 400),
  dye('rowan', 'Rowan', 400),
  dye('well', 'Well Water', 400),
  dye('amber', 'Amber', 1000),
  dye('plum', 'Plum', 1000),
  dye('bone', 'Bone', 2000),
  dye('curse', 'Cursed', 6000),
  ...PAGE_PRICES.map((price, i): Ware => {
    const page = FREE_STORAGE_PAGES + i;
    return { id: `chest-page-${page + 1}`, name: `Page ${page + 1}`, price, shop: 'chest', page };
  }),
];

export const waresOf = (shop: Shop) => WARES.filter((ware) => ware.shop === shop);

/** How many pages of the chest an account with these purchases has. */
export function chestPages(unlocks: readonly string[]) {
  let pages = FREE_STORAGE_PAGES;
  while (pages < STORAGE_PAGES && unlocks.includes(`chest-page-${pages + 1}`)) pages++;
  return pages;
}

export const ownsDye = (unlocks: readonly string[], id: Dye) => unlocks.includes(`dye-${id}`);

export interface Customer {
  coins: number;
  /** The IDs of what the account has bought once and for all. */
  unlocks: readonly string[];
  /** How many potions of each kind the character carries. */
  potions: Record<PotionKind, number>;
}

/** Why the customer cannot buy it now, or null. The client shows the reason on the button. */
export function whyNot(ware: Ware, { coins, unlocks, potions }: Customer, maxPotions: number) {
  if (ware.shop === 'potions' && potions[ware.potion] >= maxPotions) return 'Full';
  if (unlocks.includes(ware.id)) return 'Yours';
  if (ware.shop === 'chest' && ware.page !== chestPages(unlocks)) return 'Not yet';
  return coins < ware.price ? 'Too dear' : null;
}
