import { Kind, MONSTERS } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, el } from './ui/components.js';

/**
 * The name and health of a boss that has been hurt, with a notch where each phase begins. It
 * takes the place of the name of the location in the panel, because above the fight it would cover
 * projectiles.
 */
export function createBossBar() {
  const bar = createBar('boss', 'Health of the boss');
  const root = el('div', '', bar.root);
  root.id = 'boss';
  root.hidden = true;
  let kind: Kind | null = null;

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') bar.root.classList.remove('warded');
      // A grey bar says that shooting at it is no use.
      if (message.t === 'rite') bar.root.classList.toggle('warded', !!message.rite?.isWarded);
      if (message.t !== 'snapshot') return;
      const boss = message.entities.find(
        (entity) =>
          entity.kind !== Kind.player && entity.health < 1 && !!MONSTERS[entity.kind].name,
      );
      root.hidden = !boss;
      if (!boss || boss.kind === Kind.player) return;
      bar.set(Math.ceil(boss.health * 100), 100);
      if (boss.kind === kind) return;
      kind = boss.kind;
      const { name: title = '', phases = [] } = MONSTERS[boss.kind];
      bar.setText(title);
      bar.root.ariaLabel = `Health of ${title}`;
      const notches = phases.map(({ below }) => {
        const notch = el('i');
        notch.style.setProperty('--at', String(below));
        return notch;
      });
      bar.root.querySelectorAll('i').forEach((notch) => notch.remove());
      bar.root.append(...notches);
    },
  };
}
