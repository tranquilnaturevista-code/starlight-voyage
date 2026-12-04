// Keyboard and pointer input. Held keys give a thrust vector; one-shot
// presses (start, pause, dock, trade) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted
// twice. A mouse click is reported with its canvas position so the game can
// turn it into a fly-to order; a click on a trade button is reported too.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DOCK = 4;
export const ACTION_MUTE = 8;
export const ACTION_TRADE_1 = 16;
export const ACTION_TRADE_2 = 32;
export const ACTION_TRADE_3 = 64;
export const ACTION_TRADE_4 = 128;
export const ACTION_TRADE_5 = 256;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DOCK = new Set(['KeyE']);
const MUTE = new Set(['KeyM']);
const TRADE_KEYS = { Digit1: ACTION_TRADE_1, Digit2: ACTION_TRADE_2, Digit3: ACTION_TRADE_3, Digit4: ACTION_TRADE_4, Digit5: ACTION_TRADE_5 };

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let click = null; // {x, y} in canvas CSS pixels, taken once
  let mouse = { x: 0, y: 0, seen: false };

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (DOCK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DOCK;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (TRADE_KEYS[event.code]) {
      if (!event.repeat) actions |= TRADE_KEYS[event.code];
    } else return;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, seen: true };
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    mouse = { x, y, seen: true };
    click = { x, y };
    actions |= ACTION_CONFIRM;
  });

  function has(codeSet) {
    for (const code of codeSet) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Thrust vector, each component -1, 0 or 1. */
    thrust() {
      return {
        x: (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0),
        y: (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0),
      };
    },
    mousePos() {
      return mouse;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
