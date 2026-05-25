function b64urlEncodeBytes(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlEncodeString(str) {
  return b64urlEncodeBytes(new TextEncoder().encode(str));
}

function b64urlDecodeToBytes(b64url) {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlDecodeToString(b64url) {
  return new TextDecoder().decode(b64urlDecodeToBytes(b64url));
}

function storageKey(gameId, key) {
  const gid = b64urlEncodeString(gameId ?? "");
  const k = b64urlEncodeString(key ?? "");
  return `nut-${gid}-${k}`;
}

function encodeValue(value) {
  if (value === null || value === undefined) return "x";

  let tag = "o";
  let payload = "";

  if (typeof value === "number") {
    tag = "n";
    payload = String(value);
  } else if (typeof value === "string") {
    tag = "s";
    payload = value;
  } else if (typeof value === "boolean") {
    tag = "b";
    payload = value ? "1" : "0";
  } else {
    tag = "o";
    payload = JSON.stringify(value);
  }

  return tag + b64urlEncodeString(payload);
}

function decodeValue(raw) {
  if (typeof raw !== "string") return undefined;
  if (raw.length === 0) return undefined;

  // Backward compatibility with older "t:payload" format
  if (raw.length >= 2 && raw[1] === ":") {
    const t = raw[0];
    const payload = raw.slice(2);
    if (t === "x") return undefined;
    if (t === "n") return Number(payload);
    if (t === "s") return payload;
    if (t === "b") return payload === "1";
    if (t === "o") return JSON.parse(payload);
  }

  const tag = raw[0];
  const payloadB64 = raw.slice(1);
  let payload = "";
  if (payloadB64) {
    try {
      payload = b64urlDecodeToString(payloadB64);
    } catch {
      return undefined;
    }
  }

  switch (tag) {
    case "x": return undefined;
    case "n": return Number(payload);
    case "s": return payload;
    case "b": return payload === "1";
    case "o": return JSON.parse(payload);
    default: return undefined;
  }
}

import { getPkg } from "./context.js";

function requirePkgId() {
  const id = getPkg()?.id ?? "";
  if (!id) throw new Error("Missing game id in bundle (nut.toml id)");
  return id;
}

export const storage = Object.freeze({
  get(key, fallback = undefined) {
    const id = requirePkgId();
    const k = storageKey(id, key);
    const raw = localStorage.getItem(k);
    const val = raw === null ? undefined : decodeValue(raw);
    return val === undefined ? fallback : val;
  },

  set(key, value) {
    const id = requirePkgId();
    const k = storageKey(id, key);
    localStorage.setItem(k, encodeValue(value));
  },

  del(key) {
    const id = requirePkgId();
    const k = storageKey(id, key);
    localStorage.removeItem(k);
  },

  has(key) {
    const id = requirePkgId();
    const k = storageKey(id, key);
    return localStorage.getItem(k) !== null;
  },

  // Typed helpers
  getNumber(key, fallback = 0) {
    const v = this.get(key, fallback);
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  },

  getString(key, fallback = "") {
    const v = this.get(key, fallback);
    return typeof v === "string" ? v : fallback;
  },

  getBoolean(key, fallback = false) {
    const v = this.get(key, fallback);
    return typeof v === "boolean" ? v : fallback;
  }
});
