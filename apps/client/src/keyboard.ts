/** Reports the movement direction whenever WASD changes it. Keys are matched by position. */
export function listenToMovement(onMove: (x: number, y: number) => void) {
  const held = new Set<string>();
  const axis = (negative: string, positive: string) =>
    Number(held.has(positive)) - Number(held.has(negative));
  const report = () => onMove(axis('KeyA', 'KeyD'), axis('KeyW', 'KeyS'));

  window.addEventListener('keydown', ({ code }) => {
    held.add(code);
    report();
  });
  window.addEventListener('keyup', ({ code }) => {
    held.delete(code);
    report();
  });
  // Releasing a key in another window is never reported here.
  window.addEventListener('blur', () => {
    held.clear();
    report();
  });
}
