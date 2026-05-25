const cache = new Map();

function normalizePath(path) {
  if (typeof path !== "string") throw new Error("asset path must be a string");
  return path.replace(/^\/+/, "");
}

function extOf(path) {
  const p = normalizePath(path);
  const idx = p.lastIndexOf(".");
  return idx === -1 ? "" : p.slice(idx + 1).toLowerCase();
}

import { getPkg } from "./context.js";

async function getBytes(path) {
  const pkg = getPkg();
  const p = normalizePath(path);
  const bytes = await pkg.get(p);
  if (!bytes) throw new Error(`Asset not found: ${p}`);
  return bytes;
}

function bytesToBlob(bytes, mime) {
  return new Blob([bytes], { type: mime });
}

async function loadText(path) {
  const bytes = await getBytes(path);
  return new TextDecoder().decode(bytes);
}

async function loadJson(path) {
  const text = await loadText(path);
  return JSON.parse(text);
}

async function loadImage(path) {
  const bytes = await getBytes(path);
  const ext = extOf(path);

  const mime =
    ext === "png" ? "image/png" :
      ext === "jpg" || ext === "jpeg" ? "image/jpeg" :
        ext === "webp" ? "image/webp" :
          ext === "gif" ? "image/gif" :
            "application/octet-stream";

  const blob = bytesToBlob(bytes, mime);

  if (globalThis.createImageBitmap) {
    return await createImageBitmap(blob);
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadAudio(path) {
  const bytes = await getBytes(path);
  const ext = extOf(path);

  const mime =
    ext === "mp3" ? "audio/mpeg" :
      ext === "wav" ? "audio/wav" :
        ext === "ogg" ? "audio/ogg" :
          "application/octet-stream";

  const blob = bytesToBlob(bytes, mime);
  const url = URL.createObjectURL(blob);

  const audio = new Audio(url);
  audio.preload = "auto";
  const revoke = () => {
    try { URL.revokeObjectURL(url); } catch { }
  };
  audio.addEventListener("ended", revoke, { once: true });
  audio.addEventListener("error", revoke, { once: true });
  audio.addEventListener("pause", () => {
    if (!audio.loop && audio.currentTime > 0 && audio.currentTime >= audio.duration) revoke();
  });

  return audio;
}

async function loadAuto(path) {
  const p = normalizePath(path);
  if (cache.has(p)) return cache.get(p);

  const ext = extOf(p);

  const promise = (
    ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp" || ext === "gif" ? loadImage(p) :
      ext === "mp3" || ext === "wav" || ext === "ogg" ? loadAudio(p) :
        ext === "json" ? loadJson(p) :
          loadText(p)
  );

  cache.set(p, promise);
  try {
    return await promise;
  } catch (e) {
    cache.delete(p);
    throw e;
  }
}

export const asset = Object.freeze({
  get: loadAuto,
  bytes: getBytes,
  text: loadText,
  json: loadJson,
  image: loadImage,
  audio: loadAudio
});
