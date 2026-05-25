const listeners = new Map();

import { fatal } from "./context.js";

export function on(event, cb) {
  const set = listeners.get(event) ?? new Set();
  set.add(cb);
  listeners.set(event, set);
  return () => off(event, cb);
}

export function off(event, cb) {
  const set = listeners.get(event);
  if (!set) return;
  set.delete(cb);
  if (set.size === 0) listeners.delete(event);
}

export function emit(event, ...args) {
  const set = listeners.get(event);
  if (!set || set.size === 0) return;

  for (const cb of set) {
    try {
      cb(...args);
    } catch (err) {
      fatal(err);
    }
  }
}
