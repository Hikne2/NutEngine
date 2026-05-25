import { decodeNGF } from "./decoder.js";
import { ensureDom, setStageRatio, showError, clearError } from "./api/dom.js";
import { ensureGfx, setCanvasSize } from "./api/graphics.js";
import out_api from "./api/out.js";
import * as event_api from "./api/event.js";
import start_loop, { stop as stop_loop } from "./api/loop.js";
import "./api/input.js";
import { asset as asset_api } from "./api/asset.js";
import { storage as storage_api } from "./api/storage.js";
import { setPkg, setFatalHandler } from "./api/context.js";
import { printWatermark } from "./api/watermark.js";

export default async function run(buffer) {
  const pkg = await decodeNGF(buffer);
  setPkg(pkg);

  document.title = pkg.name || "Untitled Game";
  applyPkgMode(pkg.mode);
  printWatermark();

  if (pkg.icon) {
    const iconData = await pkg.get(pkg.icon);

    if (iconData) {
      const ext = pkg.icon.split(".").pop()?.toLowerCase();

      const mime = (
        ext === "png" ? "image/png" :
          ext === "jpg" || ext === "jpeg" ? "image/jpeg" :
            ext === "svg" ? "image/svg+xml" :
              "application/octet-stream"
      );

      const blob = new Blob([iconData], { type: mime });
      const url = URL.createObjectURL(blob);
      let link = document.querySelector("link[rel='icon']");

      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }

      link.href = url;
    }
  }

  clearError();
  injectJS(pkg.js);
}

function injectJS(code) {
  const script = document.createElement("script");
  script.type = "module";
  script.textContent = code;
  document.head.appendChild(script);
}

function installRuntimeShell() {
  ensureDom();

  // Default resolution (GEG-ish, but not huge)
  setStageRatio(1280, 720);
  setCanvasSize(1280, 720);

  document.addEventListener("contextmenu", (e) => e.preventDefault());

  history.pushState(null, "", location.href);
  window.addEventListener("popstate", () => {
    history.pushState(null, "", location.href);
  });
}

function applyPkgMode(mode) {
  const { stage } = ensureDom();

  const m = Array.isArray(mode) ? mode : ["fixed", 1280, 720];
  const type = String(m[0] ?? "fixed").toLowerCase().trim();

  // Reset inline layout overrides
  stage.style.width = "";
  stage.style.height = "";
  stage.style.aspectRatio = "";

  if (type === "fixed") {
    const w = Number(m[1]) || 1280;
    const h = Number(m[2]) || 720;
    setStageRatio(w, h);
    setCanvasSize(w, h);
    return;
  }

  if (type === "ratio") {
    const r = Number(m[1]) || (16 / 9);
    setStageRatio(r, 1);
    const w = 1280;
    const h = Math.max(1, Math.round(w / r));
    setCanvasSize(w, h);
    return;
  }

  if (type === "free") {
    stage.style.width = "100%";
    stage.style.height = "100%";
    const w = Math.max(1, Math.round(window.innerWidth));
    const h = Math.max(1, Math.round(window.innerHeight));
    setStageRatio(w, h);
    setCanvasSize(w, h);
    return;
  }

  if (type === "stretch") {
    const w = Number(m[1]) || 1280;
    const h = Number(m[2]) || 720;
    const r = Number(m[3]) || (w / h);
    stage.style.width = "100%";
    stage.style.height = "100%";
    setStageRatio(r, 1);
    setCanvasSize(w, h);
  }
}

globalThis.out = out_api;
globalThis.on = event_api.on;
globalThis.off = event_api.off;
globalThis.asset = asset_api;
globalThis.storage = storage_api;

globalThis.vec2 = (x = 0, y = 0) => ({ x, y });
globalThis.vec3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
globalThis.vec4 = (x = 0, y = 0, z = 0, w = 0) => ({ x, y, z, w });

globalThis.time = {
  delta: 0,
  total: 0,
  now: 0
};

setFatalHandler((err) => {
  stop_loop();
  const e = err?.error ?? err?.reason ?? err;
  const msg = e?.message ? String(e.message) : String(e);
  showError(msg);
});

installRuntimeShell();

{
  const { canvas, ctx } = ensureGfx();
  globalThis.game = canvas;
  globalThis.gfx = ctx;
}

// Keep a GEG-like time object updated
event_api.on("runtime/update", (dt, total, now) => {
  globalThis.time.delta = dt ?? 0;
  globalThis.time.total = total ?? 0;
  globalThis.time.now = now ?? performance.now();
});

window.addEventListener("error", (e) => {
  e.preventDefault?.();
  stop_loop();
  showError(e?.error?.message || e?.message || String(e));
});

window.addEventListener("unhandledrejection", (e) => {
  e.preventDefault?.();
  stop_loop();
  showError(e?.reason?.message || e?.reason || "Unhandled rejection");
});

start_loop();
