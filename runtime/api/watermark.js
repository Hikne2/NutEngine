import { getPkg } from "./context.js";

function formatTitle() {
  const pkg = (() => { try { return getPkg(); } catch { return null; } })();
  const name = pkg?.name ? String(pkg.name) : "Unknown Game";
  const id = pkg?.id ? String(pkg.id) : "";
  return id ? `${name} (${id})` : name;
}

export function printWatermark() {
  const title = formatTitle();
  console.log(
    "%cNut Runtime%c %c" + title,
    "font-weight: 900; font-size: 18px; color: #f2d3a1;",
    "",
    "color: rgba(255,255,255,0.75); font-size: 12px;"
  );
}
