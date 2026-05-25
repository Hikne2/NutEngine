function el(id) {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing element: #${id}`);
  return e;
}

const gamePathEl = el("gamePath");
const runtimePathEl = el("runtimePath");
const nameEl = el("name");
const shortNameEl = el("shortName");
const iconPathEl = el("iconPath");
const orientationEl = el("orientation");
const outEl = el("out");

const genBtn = el("genBtn");
const dlBtn = el("dlBtn");
const copyBtn = el("copyBtn");

function escapeJsonString(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function generateHtml({ gamePath, runtimePath, name, shortName, iconPath, orientation }) {
  const themeColor = "#0e1012";
  const bgColor = "#000000";

  const manifest = {
    name,
    short_name: shortName || name,
    start_url: ".",
    scope: ".",
    display: "standalone",
    background_color: bgColor,
    theme_color: themeColor,
    orientation: orientation === "any" ? undefined : orientation,
    icons: iconPath ? [
      { src: iconPath, sizes: "192x192", type: "image/png" },
      { src: iconPath, sizes: "512x512", type: "image/png" }
    ] : undefined
  };

  // Remove undefined fields
  for (const k of Object.keys(manifest)) {
    if (manifest[k] === undefined) delete manifest[k];
  }

  const manifestJson = JSON.stringify(manifest, null, 2);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="${themeColor}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <title>${escapeHtml(name)}</title>
    ${iconPath ? `<link rel="icon" href="${escapeAttr(iconPath)}" />` : ""}
    <link rel="manifest" id="app-manifest" />
    <style>
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${bgColor}; }
    </style>
  </head>
  <body>
    <script type="module">
      import run from ${JSON.stringify(runtimePath)};

      const manifest = ${manifestJson};
      const manifestBlob = new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" });
      const manifestUrl = URL.createObjectURL(manifestBlob);
      document.getElementById("app-manifest").setAttribute("href", manifestUrl);

      const response = await fetch(${JSON.stringify(gamePath)});
      if (!response.ok) {
        alert("Failed to load game: " + response.status);
        throw new Error("Failed to load game: " + response.status);
      }

      const buffer = new Uint8Array(await response.arrayBuffer());
      await run(buffer);
    </script>
  </body>
</html>
`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(s) {
  return String(s).replace(/"/g, "&quot;");
}

function generate() {
  const html = generateHtml({
    gamePath: gamePathEl.value.trim(),
    runtimePath: runtimePathEl.value.trim(),
    name: nameEl.value.trim() || "Nut Game",
    shortName: shortNameEl.value.trim(),
    iconPath: iconPathEl.value.trim(),
    orientation: orientationEl.value
  });

  outEl.value = html;
}

function download() {
  const html = outEl.value || "";
  const fileNameBase = (shortNameEl.value.trim() || "game").replace(/[^\w\-]+/g, "_");
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileNameBase}.html`;
  a.click();

  URL.revokeObjectURL(url);
}

async function copy() {
  const html = outEl.value || "";
  await navigator.clipboard.writeText(html);
}

genBtn.onclick = generate;
dlBtn.onclick = download;
copyBtn.onclick = () => copy().catch(() => alert("Copy failed"));

generate();

