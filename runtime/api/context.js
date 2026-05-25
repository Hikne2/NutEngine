let pkg = null;
let fatalHandler = null;

export function setPkg(nextPkg) {
  pkg = nextPkg;
}

export function getPkg() {
  if (!pkg) throw new Error("Runtime package is not ready yet");
  return pkg;
}

export function setFatalHandler(fn) {
  fatalHandler = fn;
}

export function fatal(err) {
  if (fatalHandler) return fatalHandler(err);
  console.error(err);
}

