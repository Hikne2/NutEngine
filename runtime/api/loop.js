import { emit } from "./event.js";

let rafId = 0;
let lastFrame = 0;
let total = 0;

function frame() {
  const now = performance.now();
  const delta = lastFrame ? (now - lastFrame) / 1000 : 0;
  lastFrame = now;
  total += delta;

  emit("runtime/update", delta, total, now);
  rafId = requestAnimationFrame(frame);
}

export default function start() {
  if (rafId) return;
  lastFrame = performance.now();
  total = 0;
  frame();
}

export function stop() {
  if (!rafId) return;
  cancelAnimationFrame(rafId);
  rafId = 0;
  lastFrame = 0;
  total = 0;
}
