// Input: keyboard, mouse and touch unified into a tiny event surface the main
// loop polls. `actionHeld` is the cast/reel button (SPACE or pointer down);
// discrete presses arrive through the queue drained each frame.

export function createInput(target) {
  const input = {
    actionHeld: false,
    presses: [],
    drainPresses() {
      const out = this.presses;
      this.presses = [];
      return out;
    },
  };

  const press = (code) => {
    if (!input.presses.includes(code)) input.presses.push(code);
  };

  target.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
    if (ev.code === 'Space') {
      input.actionHeld = true;
      press('action-down');
      ev.preventDefault();
    } else {
      press(ev.code);
    }
  });
  target.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space') {
      input.actionHeld = false;
      press('action-up');
      ev.preventDefault();
    }
  });

  const canvas = target.document?.querySelector('canvas');
  const pointerDown = (ev) => {
    input.actionHeld = true;
    press('action-down');
    press('pointer');
    ev.preventDefault();
  };
  const pointerUp = () => {
    if (input.actionHeld) press('action-up');
    input.actionHeld = false;
  };
  if (canvas) {
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointerleave', pointerUp);
    canvas.addEventListener('touchstart', pointerDown, { passive: false });
    canvas.addEventListener('touchend', pointerUp);
  }

  return input;
}
