export default class VFS {
  constructor() {
    this.files = new Map();
  }

  add(path, content = "") {
    const p = this.normalize(path);
    this.files.set(p, content);
  }

  read(path) {
    const p = this.normalize(path);
    return this.files.get(p) ?? null;
  }

  exists(path) {
    const p = this.normalize(path);
    return this.files.has(p);
  }

  list() {
    return [...this.files.keys()];
  }

  clear() {
    this.files.clear();
  }

  normalize(path) {
    if (!path) return "/";

    const parts = path.split("/");
    const stack = [];

    for (const part of parts) {
      if (!part || part === ".") continue;

      if (part === "..") stack.pop();
      else stack.push(part);
    }

    return "/" + stack.join("/");
  }

  resolve(path, starter = "/") {
    if (!path) return this.normalize(starter);
    if (path.startsWith("/")) return this.normalize(path);

    const base = this.normalize(starter);
    const baseParts = base.split("/").filter(Boolean);
    const last = baseParts.at(-1) ?? "";
    const isFile = last.includes(".");

    const baseDir = isFile ? baseParts.slice(0, -1) : baseParts;
    const combined = "/" + [...baseDir, path].join("/");

    return this.normalize(combined);
  }
}
