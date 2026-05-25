import { printWatermark } from "./watermark.js";
import { fatal } from "./context.js";

const out = Object.freeze({
  log: (...args) => console.log(...args),
  err: (...args) => {
    const msg = args.map((a) => {
      if (typeof a === "string") return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    }).join(" ");
    fatal(new Error(msg));
  },
  clr: () => {
    console.clear();
    printWatermark();
  }
});

printWatermark();

export default out;
