// Keyboard + mouse input, translated into game actions. The loop polls held state each frame
// and drains one-shot presses, so timing-sensitive actions (hook, cast release) never get lost.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouse = { x: 640, y: 300, down: false, downEdge: false, upEdge: false, moved: false };

  function toGame(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) ev.preventDefault();
    if (!held.has(k)) pressed.add(k);
    held.add(k);
  });
  window.addEventListener("keyup", (ev) => { held.delete(ev.key.toLowerCase()); });
  window.addEventListener("blur", () => { held.clear(); mouse.down = false; });

  canvas.addEventListener("mousemove", (ev) => {
    const p = toGame(ev);
    mouse.x = p.x; mouse.y = p.y; mouse.moved = true;
  });
  canvas.addEventListener("mousedown", (ev) => {
    const p = toGame(ev);
    mouse.x = p.x; mouse.y = p.y;
    if (!mouse.down) mouse.downEdge = true;
    mouse.down = true;
  });
  window.addEventListener("mouseup", () => {
    if (mouse.down) mouse.upEdge = true;
    mouse.down = false;
  });
  canvas.addEventListener("touchstart", (ev) => {
    ev.preventDefault();
    const t = ev.touches[0];
    const p = toGame(t);
    mouse.x = p.x; mouse.y = p.y;
    if (!mouse.down) mouse.downEdge = true;
    mouse.down = true;
  }, { passive: false });
  canvas.addEventListener("touchmove", (ev) => {
    ev.preventDefault();
    const p = toGame(ev.touches[0]);
    mouse.x = p.x; mouse.y = p.y; mouse.moved = true;
  }, { passive: false });
  canvas.addEventListener("touchend", (ev) => {
    ev.preventDefault();
    if (mouse.down) mouse.upEdge = true;
    mouse.down = false;
  }, { passive: false });

  // Mouse wheel scrolls the shop selection and the logbook.
  let wheelDelta = 0;
  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    wheelDelta += Math.sign(ev.deltaY);
  }, { passive: false });

  return {
    isHeld(key) { return held.has(key); },
    reelHeld() { return held.has(" ") || mouse.down; },
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    takeMouse() {
      const m = { ...mouse };
      mouse.downEdge = false;
      mouse.upEdge = false;
      mouse.moved = false;
      return m;
    },
    mousePos() { return { x: mouse.x, y: mouse.y }; },
    takeWheel() { const w = wheelDelta; wheelDelta = 0; return w; },
  };
}
