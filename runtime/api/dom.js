let root = null;
let stage = null;
let installed = false;

function injectStyle() {
  if (document.getElementById("nut-runtime-dom-style")) return;

  const style = document.createElement("style");
  style.id = "nut-runtime-dom-style";
  style.textContent = `
    :root {
      color-scheme: dark;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100vw;
      height: 100vh;
      height: 100dvh;
      overflow: hidden;
      overscroll-behavior: none;
      background: #000;
      color: #fff;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
      -moz-user-select: none;
      -ms-user-select: none;
      touch-action: none;
      cursor: default;
      -webkit-text-size-adjust: 100%;
    }

    #nut-root {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      background: radial-gradient(1200px 800px at 50% 40%, rgba(28, 30, 32, 0.65), rgba(0, 0, 0, 1));
    }

    #nut-stage {
      --ratio: 16 / 9;
      width: min(100vw, 100vh * var(--ratio));
      height: min(100vh, 100vw / var(--ratio));
      position: relative;
      background: rgb(14, 16, 18);
      border-radius: 0;
      box-shadow: 0 26px 85px rgba(0, 0, 0, 0.7);
      overflow: hidden;
    }

    #nut-error {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      padding: 18px;
      background: rgba(0, 0, 0, 0.86);
      font-family: ui-sans-serif, system-ui, sans-serif;
      white-space: pre-wrap;
      line-height: 1.35;
    }

    #nut-error pre {
      margin: 0;
      max-width: min(920px, 100%);
      max-height: min(520px, 100%);
      overflow: auto;
      padding: 16px 18px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.10);
    }
  `.trim();
  document.head.appendChild(style);
}

function ensureViewportMeta() {
  let meta = document.querySelector("meta[name='viewport']");
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "viewport");
    document.head.appendChild(meta);
  }

  meta.setAttribute(
    "content",
    "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
  );
}

function installGestureBlockers() {
  if (installed) return;
  installed = true;

  ensureViewportMeta();

  // iOS Safari pinch gestures
  for (const ev of ["gesturestart", "gesturechange", "gestureend"]) {
    window.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }

  // Prevent multi-touch scrolling/zooming fallback
  window.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
}

export function ensureDom() {
  if (root && stage) return { root, stage };

  injectStyle();
  installGestureBlockers();

  root = document.getElementById("nut-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "nut-root";
    document.body.appendChild(root);
  }

  stage = document.getElementById("nut-stage");
  if (!stage) {
    stage = document.createElement("div");
    stage.id = "nut-stage";
    root.appendChild(stage);
  }

  return { root, stage };
}

export function setStageRatio(width, height) {
  const { stage } = ensureDom();
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  stage.style.setProperty("--ratio", String(w / h));
}

export function showError(message) {
  const { stage } = ensureDom();

  let overlay = document.getElementById("nut-error");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "nut-error";
    overlay.innerHTML = "<pre></pre>";
    stage.appendChild(overlay);
  }

  const pre = overlay.querySelector("pre");
  if (pre) pre.textContent = `Exception:\n${message}`;
}

export function clearError() {
  const overlay = document.getElementById("nut-error");
  overlay?.remove();
}
