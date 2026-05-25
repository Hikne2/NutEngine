import esbuild from "./esbuild/index.js";

export async function init() {
  await esbuild.initialize({
    wasmURL: new URL("./esbuild/esbuild.wasm", import.meta.url).href
  });
}

function parseValue(v) {
  v = v.trim();

  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);

  if (v.startsWith("[") && v.endsWith("]")) {
    return v
      .slice(1, -1)
      .split(",")
      .map(x => parseValue(x.trim()));
  }

  if (v === "true") return true;
  if (v === "false") return false;

  if (!isNaN(v) && v !== "") return Number(v);

  return v;
}

function parseConfig(content) {
  if (content instanceof Uint8Array) content = new TextDecoder().decode(content);
  const result = {};

  const lines = content.split("\n");
  for (let line of lines) {
    line = line.replace(/#.*/, "").trim();

    if (!line || !line.includes("=")) continue;

    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();

    result[key] = parseValue(value);
  }

  return result;
}

function compileConfig(vfs) {
  let gameConfig = {
    id: "",
    name: "Untitled Game",
    icon: "",
    mode: ["fixed", 1280, 720],
    scripts: "/Src/",
    assets: "/Assets/",
    entry: "Main"
  };

  if (vfs.exists("/nut.toml")) {
    gameConfig = {
      ...gameConfig,
      ...parseConfig(vfs.read("/nut.toml"))
    };
  }

  gameConfig.scripts = vfs.normalize(gameConfig.scripts);
  gameConfig.assets = vfs.normalize(gameConfig.assets);

  if (typeof gameConfig.id !== "string" || gameConfig.id.trim() === "") {
    throw new Error('Missing required "id" in nut.toml');
  }

  return gameConfig;
}

async function compileEs(vfs, gameConfig, dev) {
  const entry = vfs.resolve(gameConfig.entry, gameConfig.scripts);

  const plugin = {
    name: "VirtualFileSystemPlugin",
    setup(build) {
      build.onResolve({ filter: /.*/ }, args => {
        if (args.path.startsWith("EXT:")) {
          return {
            path: args.path.slice(4),
            external: true
          };
        }

        let resolved = vfs.resolve(args.path, args.importer);
        if (!resolved.startsWith(gameConfig.scripts)) resolved = gameConfig.scripts;

        const tryPaths = [
          resolved,
          resolved + ".ts",
          resolved + ".js"
        ];

        const finalPath = tryPaths.find(p => vfs.exists(p));

        if (!finalPath) {
          return {
            errors: [{ text: `File not found: ${resolved}` }]
          };
        }

        return {
          path: finalPath,
          namespace: "file"
        };
      });

      build.onLoad({ filter: /.*/, namespace: "file" }, args => {
        if (!vfs.exists(args.path)) {
          return {
            errors: [{ text: `File not found: ${args.path}` }]
          };
        }

        const content = vfs.read(args.path);
        const ext = "." + args.path.split(".").pop();

        if (ext === ".ts") {
          return {
            contents: content,
            loader: "ts"
          };
        }

        if (ext === ".js") {
          return {
            contents: content,
            loader: "js"
          };
        }

        if (ext === ".json") {
          return {
            contents: content,
            loader: "json"
          };
        }

        if (ext === ".txt") {
          return {
            contents: content,
            loader: "text"
          };
        }

        return {
          errors: [{
            text: `Unsupported module type in scripts: ${args.path}`
          }]
        };
      });
    }
  };

  const tsconfig = {
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",

      strict: true,
      skipLibCheck: true,

      esModuleInterop: true,
      allowSyntheticDefaultImports: true,

      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,

      noEmit: true,
      isolatedModules: true,

      lib: ["ES2022"]
    }
  };

  const buildRes = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    outfile: "/bundle.js",

    charset: "utf8",
    format: "esm",

    plugins: [plugin],
    loader: {
      ".ts": "ts",
      ".js": "js",
      ".json": "json",
      ".txt": "text"
    },
    tsconfigRaw: tsconfig,

    minify: !dev,
    dropLabels: dev ? [] : ["dev"],
    sourcemap: dev ? "inline" : false
  });

  if (buildRes.errors.length > 0) {
    throw new Error(
      buildRes.errors.map(e => e.text).join("\n")
    );
  }

  const jsFile = buildRes.outputFiles.find(f =>
    f.path.endsWith(".js")
  );

  return {
    js: jsFile?.contents ?? null
  };
}

async function compileAssets(vfs, config) {
  const assets = {};
  const root = vfs.normalize(config.assets);

  for (const path of vfs.list()) {
    if (!(path === root || path.startsWith(root + "/"))) continue;

    let relative = path.slice(root.length);
    if (relative.startsWith("/")) relative = relative.slice(1);
    relative = relative.replace(/\\/g, "/");

    assets[relative] = vfs.read(path);
  }

  return assets;
}

class BinaryWriter {
  constructor() {
    this.chunks = [];
    this.size = 0;
  }

  writeBytes(bytes) {
    this.chunks.push(bytes);
    this.size += bytes.length;
  }

  writeUint8(value) {
    const buf = new Uint8Array(1);
    buf[0] = value & 0xff;
    this.writeBytes(buf);
  }

  writeUint32(value) {
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setUint32(0, value, true);
    this.writeBytes(buf);
  }

  writeUint16(value) {
    const buf = new Uint8Array(2);
    new DataView(buf.buffer).setUint16(0, value, true);
    this.writeBytes(buf);
  }

  writeString(str) {
    const bytes = new TextEncoder().encode(str);
    this.writeUint32(bytes.length);
    this.writeBytes(bytes);
  }

  writeFloat32(value) {
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setFloat32(0, value, true);
    this.writeBytes(buf);
  }

  concat() {
    const out = new Uint8Array(this.size);
    let offset = 0;

    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }

    return out;
  }
}

async function compressBytes(bytes) {
  const stream = new Response(bytes)
    .body
    .pipeThrough(new CompressionStream("deflate"));

  return new Uint8Array(
    await new Response(stream).arrayBuffer()
  );
}

function normalizeMode(mode) {
  // Compatible with NiCore-style arrays:
  // ["fixed", w, h] | ["ratio", r] | ["free"] | ["stretch", w, h, r]
  if (!Array.isArray(mode) || mode.length === 0) {
    return ["fixed", 1280, 720];
  }

  const type = String(mode[0]).toLowerCase().trim();

  if (type === "fixed") {
    const w = Number(mode[1]);
    const h = Number(mode[2]);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return ["fixed", 1280, 720];
    return ["fixed", Math.floor(w), Math.floor(h)];
  }

  if (type === "ratio") {
    const r = Number(mode[1]);
    if (!Number.isFinite(r) || r <= 0) return ["fixed", 1280, 720];
    return ["ratio", r];
  }

  if (type === "free") {
    return ["free"];
  }

  if (type === "stretch") {
    const w = Number(mode[1]);
    const h = Number(mode[2]);
    const r = Number(mode[3]);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return ["fixed", 1280, 720];
    if (!Number.isFinite(r) || r <= 0) return ["fixed", 1280, 720];
    return ["stretch", Math.floor(w), Math.floor(h), r];
  }

  return ["fixed", 1280, 720];
}

async function compileZip(js, assets, config) {
  const writer = new BinaryWriter();

  const buildTime = Date.now();

  writer.writeUint32(buildTime);
  writer.writeString(config.id || "");
  writer.writeString(config.name || "");
  writer.writeString(config.icon || "");

  // Mode (binary, NiCore-like)
  const mode = normalizeMode(config.mode);
  const modeType = mode[0];
  if (modeType === "fixed") {
    writer.writeUint8(0);
    writer.writeUint32(mode[1]);
    writer.writeUint32(mode[2]);
  } else if (modeType === "ratio") {
    writer.writeUint8(1);
    writer.writeFloat32(mode[1]);
  } else if (modeType === "free") {
    writer.writeUint8(2);
  } else if (modeType === "stretch") {
    writer.writeUint8(3);
    writer.writeUint32(mode[1]);
    writer.writeUint32(mode[2]);
    writer.writeFloat32(mode[3]);
  } else {
    writer.writeUint8(0);
    writer.writeUint32(1280);
    writer.writeUint32(720);
  }

  const jsBytesRaw = js instanceof Uint8Array ? js : new TextEncoder().encode(js);
  const jsBytesCompressed = await compressBytes(jsBytesRaw);

  // JS section (deflated)
  writer.writeUint8(1); // jsFlags: 1 => deflate
  writer.writeUint32(jsBytesRaw.length);
  writer.writeUint32(jsBytesCompressed.length);
  writer.writeBytes(jsBytesCompressed);

  const assetEntries = [];

  for (const [path, data] of Object.entries(assets)) {
    const compressed = await compressBytes(data);

    assetEntries.push({
      name: path.replace(/^\/+/, ""),
      originalSize: data.length,
      compressedSize: compressed.length,
      data: compressed
    });
  }

  writer.writeUint32(assetEntries.length);

  let offset = 0;

  for (const asset of assetEntries) {
    writer.writeString(asset.name);

    writer.writeUint32(asset.originalSize);
    writer.writeUint32(asset.compressedSize);

    writer.writeUint32(offset);

    offset += asset.compressedSize;
  }

  for (const asset of assetEntries) {
    writer.writeBytes(asset.data);
  }

  return writer.concat();
}

function normalizeCompileOptions(options) {
  if (typeof options === "boolean") {
    return { dev: options };
  }

  if (options && typeof options === "object") {
    if (typeof options.dev === "boolean") return { dev: options.dev };

    if (typeof options.target === "string") {
      const t = options.target.toLowerCase().trim();
      if (t === "prod" || t === "release") return { dev: false };
      return { dev: true };
    }
  }

  return { dev: true };
}

export async function compile(vfs, options = true) {
  const { dev } = normalizeCompileOptions(options);
  const gameConfig = compileConfig(vfs);

  const { js } = await compileEs(
    vfs,
    gameConfig,
    dev
  );

  const assets = await compileAssets(vfs, gameConfig);
  const binary = await compileZip(js, assets, gameConfig);

  return binary;
}
