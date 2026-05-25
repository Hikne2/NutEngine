import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultPort = 6767;

function toPosixPath(p) {
  return p.replace(/\\/g, "/");
}

function safeJoin(root, rel) {
  const abs = path.resolve(root, "." + path.sep + rel);
  const rootAbs = path.resolve(root);
  if (!abs.startsWith(rootAbs)) return null;
  return abs;
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js" || ext === ".mjs") return "text/javascript; charset=utf-8";
  return "application/octet-stream";
}

function addRoute(routes, dirPath, mountName) {
  const abs = path.resolve(__dirname, dirPath);
  const name = mountName ?? path.basename(abs);
  const prefix = `/${name}/`;
  routes.push({ prefix, root: abs });
}

const routes = [];
addRoute(routes, "compiler", "compiler");
addRoute(routes, "runtime", "runtime");

for (const arg of process.argv.slice(2)) {
  addRoute(routes, arg);
}

routes.sort((a, b) => b.prefix.length - a.prefix.length);

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const pathname = u.pathname;

    if (pathname === "/") {
      res.statusCode = 302;
      res.setHeader("Location", "/compiler/");
      res.end();
      return;
    }

    const route = routes.find(r => pathname.startsWith(r.prefix));
    if (!route) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Not Found");
      return;
    }

    let rel = pathname.slice(route.prefix.length);
    rel = decodeURIComponent(rel);
    rel = rel.replace(/^\/+/, "");

    if (rel === "" || rel.endsWith("/")) rel = path.join(rel, "index.html");

    const filePath = safeJoin(route.root, rel);
    if (!filePath) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Bad Request");
      return;
    }

    fs.stat(filePath, (err, st) => {
      if (err || !st.isFile()) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Not Found");
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", contentType(filePath));
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (e) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Internal Server Error");
  }
});

function printReady(port) {
  const mounts = routes.map(r => `${r.prefix} -> ${toPosixPath(r.root)}`).join("\n");
  process.stdout.write(`Nut server listening on http://localhost:${port}\n\nMounts:\n${mounts}\n`);
}

function listenWithFallback(startPort) {
  let port = startPort;

  const tryListen = () => {
    server.listen(port, () => printReady(port));
  };

  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      const prev = port;
      port += 1;
      process.stdout.write(`Port ${prev} is in use, trying ${port}...\n`);
      setTimeout(tryListen, 50);
      return;
    }

    process.stderr.write(String(err?.stack ?? err) + "\n");
    process.exitCode = 1;
  });

  tryListen();
}

listenWithFallback(defaultPort);
