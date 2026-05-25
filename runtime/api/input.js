import { emit, on } from "./event.js";
import { ensureGfx } from "./graphics.js";

function isTopLevelTarget(target) {
  return !target || target === document.body || target === document.documentElement;
}

function preventDefaultIfTopLevel(e) {
  if (!isTopLevelTarget(e.target)) return;
  e.preventDefault();
}

// Keyboard (GEG-compatible): event.code.toLowerCase()
const keysDown = new Set();

window.addEventListener("keydown", (e) => {
  preventDefaultIfTopLevel(e);
  if (e.repeat) return;
  const code = e.code.toLowerCase();
  keysDown.add(code);
  emit("input/key/down", code);
}, { passive: false });

window.addEventListener("keyup", (e) => {
  preventDefaultIfTopLevel(e);
  const code = e.code.toLowerCase();
  keysDown.delete(code);
  emit("input/key/up", code);
}, { passive: false });

// Mouse + touch (via Pointer Events)
let mouseInside = false;
const activePointers = new Map();

function canvasPointFromClient(clientX, clientY) {
  const { canvas } = ensureGfx();

  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) * (canvas.width / rect.width);
  const y = (clientY - rect.top) * (canvas.height / rect.height);

  return { x, y, rect };
}

window.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("pointerdown", (e) => {
  preventDefaultIfTopLevel(e);
  const { x, y } = canvasPointFromClient(e.clientX, e.clientY);

  if (e.pointerType === "mouse") {
    activePointers.set(e.pointerId, { type: "mouse", button: e.button });
    emit("input/mouse/down", e.button, x, y);
    return;
  }

  // Touch/pen: also mirror as left-mouse for compatibility
  activePointers.set(e.pointerId, { type: e.pointerType, button: 0 });
  emit("input/touch/start", e.pointerId, x, y);
  emit("input/mouse/down", 0, x, y);
}, { passive: false });

window.addEventListener("pointerup", (e) => {
  preventDefaultIfTopLevel(e);
  const { x, y } = canvasPointFromClient(e.clientX, e.clientY);

  if (e.pointerType === "mouse") {
    activePointers.delete(e.pointerId);
    emit("input/mouse/up", e.button, x, y);
    return;
  }

  activePointers.delete(e.pointerId);
  emit("input/touch/end", e.pointerId, x, y);
  emit("input/mouse/up", 0, x, y);
}, { passive: false });

window.addEventListener("pointercancel", (e) => {
  const { x, y } = canvasPointFromClient(e.clientX, e.clientY);
  activePointers.delete(e.pointerId);
  if (e.pointerType !== "mouse") emit("input/touch/cancel", e.pointerId, x, y);
}, { passive: true });

window.addEventListener("pointermove", (e) => {
  const { x, y, rect } = canvasPointFromClient(e.clientX, e.clientY);

  emit("input/mouse/move", x, y);
  if (e.pointerType !== "mouse") emit("input/touch/move", e.pointerId, x, y);

  const nowInside =
    e.clientX >= rect.left &&
    e.clientX <= rect.right &&
    e.clientY >= rect.top &&
    e.clientY <= rect.bottom;

  if (nowInside !== mouseInside) {
    mouseInside = nowInside;
    emit(nowInside ? "input/mouse/in" : "input/mouse/out", x, y);
  }
}, { passive: true });

window.addEventListener("wheel", (e) => {
  preventDefaultIfTopLevel(e);
  emit("input/mouse/wheel", e.deltaX, e.deltaY);
}, { passive: false });

function releaseAllKeys() {
  for (const code of keysDown) {
    emit("input/key/up", code);
  }
  keysDown.clear();
}

function releaseAllPointers() {
  const { canvas } = ensureGfx();
  const rect = canvas.getBoundingClientRect();
  const x = (rect.width ? (rect.width / 2) : 0) * (canvas.width / (rect.width || 1));
  const y = (rect.height ? (rect.height / 2) : 0) * (canvas.height / (rect.height || 1));

  for (const [id, info] of activePointers) {
    if (info.type === "mouse") {
      emit("input/mouse/up", info.button ?? 0, x, y);
    } else {
      emit("input/touch/cancel", id, x, y);
      emit("input/mouse/up", 0, x, y);
    }
  }
  activePointers.clear();
}

window.addEventListener("focus", () => emit("input/focus"));
window.addEventListener("blur", () => {
  emit("input/blur");
  releaseAllKeys();
  releaseAllPointers();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") {
    emit("input/blur");
    releaseAllKeys();
    releaseAllPointers();
  } else {
    emit("input/focus");
  }
});

// Gamepad
const gamepads = new Map();

function snapshotGamepad(gp) {
  return {
    id: gp.id,
    index: gp.index,
    buttons: gp.buttons.map(b => (b.pressed ? 1 : 0)),
    axes: gp.axes.slice()
  };
}

function pollGamepads() {
  const pads = navigator.getGamepads?.() ?? [];
  const seen = new Set();

  for (const gp of pads) {
    if (!gp) continue;
    seen.add(gp.index);

    const prev = gamepads.get(gp.index) ?? null;
    const next = snapshotGamepad(gp);

    if (!prev) {
      gamepads.set(gp.index, next);
      emit("input/gamepad/connect", gp.index, gp.id);
      emit("input/gamepad/update", next);
      continue;
    }

    // Buttons
    for (let i = 0; i < next.buttons.length; i++) {
      const was = prev.buttons[i] ?? 0;
      const is = next.buttons[i] ?? 0;
      if (was === is) continue;
      emit(is ? "input/gamepad/button/down" : "input/gamepad/button/up", gp.index, i);
    }

    // Axes: emit update always (cheap), plus per-axis change if meaningful
    emit("input/gamepad/update", next);

    for (let i = 0; i < next.axes.length; i++) {
      const was = prev.axes[i] ?? 0;
      const is = next.axes[i] ?? 0;
      if (Math.abs(is - was) < 0.001) continue;
      emit("input/gamepad/axis", gp.index, i, is);
    }

    gamepads.set(gp.index, next);
  }

  for (const idx of [...gamepads.keys()]) {
    if (seen.has(idx)) continue;
    gamepads.delete(idx);
    emit("input/gamepad/disconnect", idx);
  }
}

on("runtime/update", pollGamepads);

export const input = Object.freeze({
  emit: (type, ...args) => emit(`input/${type}`, ...args)
});
