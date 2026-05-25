let canvas = null;
let ctx = null;

function injectStyle() {
  if (document.getElementById("nut-runtime-canvas-style")) return;

  const style = document.createElement("style");
  style.id = "nut-runtime-canvas-style";
  style.textContent = `
    #nut-canvas {
      width: 100%;
      height: 100%;
      display: block;
      image-rendering: auto;
    }
  `.trim();
  document.head.appendChild(style);
}

import { ensureDom } from "./dom.js";

export function ensureGfx() {
  if (canvas && ctx) return { canvas, ctx };

  injectStyle();

  const { stage } = ensureDom();

  canvas = document.getElementById("nut-canvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "nut-canvas";
    stage.appendChild(canvas);
  }

  ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to create 2D canvas context");

  return { canvas, ctx };
}

export function setCanvasSize(width, height) {
  const { canvas } = ensureGfx();
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);

  canvas.width = w;
  canvas.height = h;
}
