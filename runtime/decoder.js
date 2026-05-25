async function decompressBytes(bytes) {
  const stream = new Response(bytes)
    .body
    .pipeThrough(new DecompressionStream("deflate"));

  return new Uint8Array(
    await new Response(stream).arrayBuffer()
  );
}

export async function decodeNGF(input) {
  const buffer = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  let ptr = 0;

  const ensure = (n) => {
    if (ptr + n > buffer.byteLength) {
      throw new Error("Corrupt NGF: unexpected end of file");
    }
  };

  const readU32 = () => {
    ensure(4);
    const v = view.getUint32(ptr, true);
    ptr += 4;
    return v;
  };

  const readU8 = () => {
    ensure(1);
    const v = view.getUint8(ptr);
    ptr += 1;
    return v;
  };

  const readF32 = () => {
    ensure(4);
    const v = view.getFloat32(ptr, true);
    ptr += 4;
    return v;
  };

  const readString = () => {
    const len = readU32();

    ensure(len);
    const bytes = buffer.slice(ptr, ptr + len);

    ptr += len;

    return new TextDecoder().decode(bytes);
  };

  const buildTime = readU32();

  const id = readString();
  const name = readString();
  const icon = readString();

  // Mode (binary, NiCore-like)
  const modeType = readU8();
  let mode = ["fixed", 1280, 720];
  if (modeType === 0) {
    mode = ["fixed", readU32(), readU32()];
  } else if (modeType === 1) {
    mode = ["ratio", readF32()];
  } else if (modeType === 2) {
    mode = ["free"];
  } else if (modeType === 3) {
    mode = ["stretch", readU32(), readU32(), readF32()];
  }

  // JS section
  const jsFlags = readU8(); // 1 => deflate
  const jsOrigLen = readU32();
  const jsDataLen = readU32();

  ensure(jsDataLen);
  const jsData = buffer.slice(ptr, ptr + jsDataLen);
  ptr += jsDataLen;

  let jsBytes = jsData;
  if (jsFlags === 1) {
    jsBytes = await decompressBytes(jsData);
    if (jsOrigLen && jsBytes.length !== jsOrigLen) {
      // keep going but signal corruption
      console.warn("NGF JS length mismatch:", jsBytes.length, "expected", jsOrigLen);
    }
  }

  const assetCount = readU32();

  const entries = [];

  for (let i = 0; i < assetCount; i++) {
    const assetName = readString();

    const originalSize = readU32();
    const compressedSize = readU32();

    const offset = readU32();

    entries.push({
      assetName,
      originalSize,
      compressedSize,
      offset
    });
  }

  const assetBase = ptr;

  const map = new Map(
    entries.map(e => [e.assetName, e])
  );

  async function get(path) {
    const entry = map.get(path);

    if (!entry) return null;

    const compressed = buffer.slice(
      assetBase + entry.offset,
      assetBase + entry.offset + entry.compressedSize
    );

    return await decompressBytes(compressed);
  }

  return {
    compiled: buildTime,
    id,
    name,
    icon,
    mode,
    js: new TextDecoder().decode(jsBytes),
    get
  };
}
