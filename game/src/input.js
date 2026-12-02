// LINGKAR SENJA — keyboard input.
//
// One place owns the keys: arrows/WASD drive, Space drifts, P pauses,
// R restarts, M mutes, Enter starts. Edge-triggered keys (pause, restart,
// start) are consumed once per press so holding the key does not repeat
// the action. Arrow keys and Space never scroll the page.

const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export function createInput() {
  const down = new Set();
  const pressed = new Set();

  window.addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
  });
  window.addEventListener('blur', () => {
    down.clear();
  });

  const isDown = (...codes) => codes.some((c) => down.has(c));

  return {
    /** True once per physical press; clears after it is read. */
    consume(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    /** Driving controls for this frame, from the keys held now. */
    readDrive() {
      return {
        throttle: isDown('ArrowUp', 'KeyW') ? 1 : 0,
        brake: isDown('ArrowDown', 'KeyS') ? 1 : 0,
        steer: (isDown('ArrowRight', 'KeyD') ? 1 : 0) - (isDown('ArrowLeft', 'KeyA') ? 1 : 0),
        drift: isDown('Space'),
      };
    },
    anyKey() {
      return pressed.size > 0;
    },
  };
}
