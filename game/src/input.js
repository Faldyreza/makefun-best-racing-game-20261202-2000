// LINGKAR SENJA — keyboard input. Read fresh every animation frame, so
// every press answers in the same frame it lands.

export function makeInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered: consumed once per keydown
  const input = {
    keys,
    pressed,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
        if (!e.repeat) pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      });
      window.addEventListener('keyup', (e) => {
        keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      });
      window.addEventListener('blur', () => keys.clear());
    },
    down(...names) {
      return names.some((n) => keys.has(n));
    },
    // True once for the frame after the key went down.
    hit(...names) {
      return names.some((n) => pressed.has(n));
    },
    endFrame() {
      pressed.clear();
    },
    // Driving control for the player car.
    drive() {
      return {
        throttle: this.down('ArrowUp', 'w') ? 1 : 0,
        brake: this.down('ArrowDown', 's') ? 1 : 0,
        steer: (this.down('ArrowRight', 'd') ? 1 : 0) - (this.down('ArrowLeft', 'a') ? 1 : 0),
        drift: this.down(' '),
      };
    },
  };
  return input;
}
