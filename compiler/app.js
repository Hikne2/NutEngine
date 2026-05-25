import { init as cinit, compile } from "./compiler.js";
import VFS from "./vfs.js";

await cinit();

const vfs = new VFS();

function mustGetEl(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element: #${id}`);
  return el;
}

const pickBtn = mustGetEl("pickBtn");
const compileBtn = mustGetEl("compileBtn");
const downloadBtn = mustGetEl("downloadBtn");
const runBtn = mustGetEl("runBtn");
const devCb = /** @type {HTMLInputElement} */ (mustGetEl("devCb"));
const utilBtn = mustGetEl("utilBtn");

const statusEl = mustGetEl("status");
const filesEl = mustGetEl("files");

const state = {
  compiledBinary: null,
  runtimeTab: null,
  runtimeBlobUrl: null
};

function setStatus(t) {
  statusEl.textContent = t;
}

function buildTree(paths) {
  const root = { children: new Map(), files: new Set() };

  for (const p of paths) {
    const parts = String(p).split("/").filter(Boolean);
    if (parts.length === 0) continue;

    let node = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;

      if (isLast) {
        node.files.add(part);
      } else {
        if (!node.children.has(part)) {
          node.children.set(part, { children: new Map(), files: new Set() });
        }
        node = node.children.get(part);
      }
    }
  }

  return root;
}

function renderFileTree(paths) {
  filesEl.innerHTML = "";

  const tree = buildTree(paths);
  const fragment = document.createDocumentFragment();

  const entriesSorted = (iter) =>
    [...iter].sort((a, b) => String(a).localeCompare(String(b)));

  const walk = (node, depth) => {
    for (const [name, child] of entriesSorted(node.children.entries())) {
      const row = document.createElement("div");
      row.textContent = `${name}/`;
      row.style.marginLeft = `${depth * 10}px`;
      row.style.fontWeight = "700";
      row.style.opacity = "0.92";
      fragment.appendChild(row);
      walk(child, depth + 1);
    }

    for (const name of entriesSorted(node.files.values())) {
      const row = document.createElement("div");
      row.textContent = name;
      row.style.marginLeft = `${depth * 10}px`;
      fragment.appendChild(row);
    }
  };

  walk(tree, 0);
  filesEl.appendChild(fragment);
}

async function scanForConfigs(dirHandle, base = "") {
  const configs = [];

  for await (const handle of dirHandle.values()) {
    const path = `${base}/${handle.name}`;

    if (handle.kind === "directory") {
      configs.push(...await scanForConfigs(handle, path));
    } else if (handle.kind === "file") {
      if (handle.name === "nut.toml") {
        configs.push({ handle, path });
      }
    }
  }

  return configs;
}

async function readDirectory(dirHandle, base = "") {
  for await (const handle of dirHandle.values()) {
    const path = `${base}/${handle.name}`;

    if (handle.kind === "directory") {
      await readDirectory(handle, path);
    } else {
      const file = await handle.getFile();
      const buffer = await file.arrayBuffer();

      vfs.add(path, new Uint8Array(buffer));
    }
  }
}

async function pickConfig(configs) {
  if (configs.length === 1) return configs[0].handle;

  const names = configs.map(c => c.path).join("\n");

  const choice = prompt(
    "Multiple nut config files found:\n\n" + names + "\n\nType full path to choose:"
  );

  return configs.find(c => c.path === choice)?.handle;
}

pickBtn.onclick = async () => {
  try {
    vfs.clear();
    filesEl.innerHTML = "";

    state.compiledBinary = null;
    downloadBtn.disabled = true;
    runBtn.disabled = true;

    const dir = await window.showDirectoryPicker();

    setStatus("Scanning project...");

    const configs = await scanForConfigs(dir);

    if (configs.length === 0) {
      setStatus("❌ No nut.toml found in project");
      return;
    }

    const cfgHandle = await pickConfig(configs);

    if (!cfgHandle) {
      setStatus("❌ No config selected");
      return;
    }

    setStatus("Loading project files...");

    await readDirectory(dir);

    renderFileTree(vfs.list());

    setStatus(`Loaded ${vfs.files.size} files`);

    compileBtn.disabled = false;
  }
  catch (err) {
    console.error(err);
    setStatus("Cancelled");
  }
};

utilBtn.onclick = () => {
  const utilUrl = new URL("./util.html", window.location.href).href;

  const w = window.open(
    "",
    "nut-utils",
    "popup,width=980,height=720"
  );

  if (!w) {
    alert("Popup blocked");
    return;
  }

  w.document.open();
  w.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Nut Utils</title>
        <style>
          html, body { height: 100%; margin: 0; background: #1f1b18; }
          iframe { width: 100%; height: 100%; border: 0; display: block; }
        </style>
      </head>
      <body>
        <iframe src="${utilUrl}"></iframe>
      </body>
    </html>
  `);
  w.document.close();
};

compileBtn.onclick = async () => {
  try {
    setStatus("Compiling...");

    state.compiledBinary = await compile(vfs, { dev: devCb.checked });

    setStatus(`Compiled (${state.compiledBinary.length} bytes)`);

    downloadBtn.disabled = false;
    runBtn.disabled = false;

    if (state.runtimeBlobUrl) URL.revokeObjectURL(state.runtimeBlobUrl);

    state.runtimeBlobUrl = URL.createObjectURL(
      new Blob([state.compiledBinary], {
        type: "application/octet-stream"
      })
    );

    const encoded = btoa(state.runtimeBlobUrl);

    if (state.runtimeTab && !state.runtimeTab.closed) {
      state.runtimeTab.location.href = `/runtime/?blob=${encoded}`;
    }
  }
  catch (e) {
    console.error(e);
    setStatus("Compile failed: " + e.message);
  }
};

downloadBtn.onclick = () => {
  if (!state.compiledBinary) return;

  const blob = new Blob([state.compiledBinary], {
    type: "application/octet-stream"
  });

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "game.ngf";
  a.click();

  URL.revokeObjectURL(url);
};

runBtn.onclick = () => {
  if (!state.runtimeBlobUrl) return;

  const encoded = btoa(state.runtimeBlobUrl);

  state.runtimeTab = window.open(
    `/runtime/?blob=${encoded}`,
    "_blank"
  );

  runBtn.disabled = true;

  const interval = setInterval(() => {
    if (!state.runtimeTab || state.runtimeTab.closed) {
      clearInterval(interval);
      state.runtimeTab = null;
      runBtn.disabled = false;
    }
  }, 500);
};
