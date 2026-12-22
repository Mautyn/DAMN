import { CLASS_STATS, CLASSES, WEAPONS, type ClassId } from '@damn/shared';

const BEST = 5;

/** What a class is rated for, on the highest level, where the classes differ the most. */
const QUALITIES: { label: string; of: (id: ClassId) => number }[] = [
  { label: 'Health', of: (id) => CLASS_STATS[id].hp[1] },
  { label: 'Attack', of: (id) => CLASS_STATS[id].attack[1] },
  { label: 'Defence', of: (id) => CLASS_STATS[id].defence[1] },
  { label: 'Speed', of: (id) => CLASS_STATS[id].speed[1] },
  { label: 'Range', of: (id) => WEAPONS[id].range },
];

/**
 * Ratings from 1 for the class that is the worst at something to 5 for the best one. Computed from
 * the balance tables, so that they cannot go out of date.
 */
export const ratingsOf = (classId: ClassId) =>
  QUALITIES.map(({ label, of }) => {
    const all = CLASSES.map(({ id }) => of(id));
    const worst = Math.min(...all);
    const share = (of(classId) - worst) / (Math.max(...all) - worst || 1);
    return { label, value: 1 + Math.round(share * (BEST - 1)) };
  });
