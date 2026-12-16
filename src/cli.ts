/** Runs the documentation command-line server and build commands. */

import { createServer } from "node:http";
import { watch } from "node:fs";
import {
  readFile,
  writeFile,
  mkdir,
  mkdtemp,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { resolve, dirname, join, extname } from "node:path";
import { generate } from "./build";

const [command = "dev", project = ".", ...args] = process.argv.slice(2);
if (!["dev", "build", "check", "preview"].includes(command))
  throw Error(
    "Usage: docs dev|build|check|preview [project] [--port number]",
  );
const root = resolve(project),
  out = join(root, "dist/docs");
const dev = command === "dev";
let snapshot = command === "preview" ? undefined : await generate(root, dev);
const meta = "docs-build.json";
const generator = "@fae-suite/docs";
if (command === "build") {
  const folder = dirname(out);
  await mkdir(folder, { recursive: true });
  const stage = await mkdtemp(join(folder, ".docs-stage-"));
  try {
    for (const [name, bytes] of snapshot!.files) {
      const p = join(stage, name);
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, bytes);
    }
    await writeFile(
      join(stage, meta),
      JSON.stringify({ generator, base: snapshot!.base }),
    );
    let backup: string | undefined;
    if (
      await stat(out).then(
        () => true,
        () => false,
      )
    ) {
      const marker = await readFile(join(out, meta), "utf8").catch(() => "{}");
      if (![generator, generator.replace("-suite/", "/")].includes(JSON.parse(marker).generator))
        throw Error("Output directory belongs to another build: " + out);
      backup = stage + "-old";
      await rename(out, backup);
    }
    try {
      await rename(stage, out);
    } catch (e) {
      if (backup) await rename(backup, out);
      throw e;
    }
    if (backup) await rm(backup, { recursive: true, force: true });
    console.log("Built " + out);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
} else if (command === "check") {
  console.log("Content, links, settings and browser bundles passed.");
} else {
  const base =
    snapshot?.base ?? JSON.parse(await readFile(join(out, meta), "utf8")).base;
  const i = args.indexOf("--port"),
    port = Number(i < 0 ? 4397 : args[i + 1]);
  const mime: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".json": "application/json",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
  };
  createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url || "/", "http://localhost").pathname,
      );
      if (pathname === "/" && base !== "/") {
        res.writeHead(302, { Location: base });
        res.end();
        return;
      }
      if (!pathname.startsWith(base)) throw Error();
      let file = pathname.slice(base.length);
      if (
        file.includes("\\") ||
        file.split("/").includes("..") ||
        file.includes(":")
      )
        throw Error();
      if (!file || file.endsWith("/")) file += "index.html";
      const bytes = snapshot
        ? snapshot.files.get(file)
        : await readFile(join(out, file));
      if (bytes === undefined) throw Error();
      res.writeHead(200, {
        "Content-Type": mime[extname(file)] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end("Page not found");
    }
  }).listen(port, "127.0.0.1", () =>
    console.log("Documentation: http://127.0.0.1:" + port + base),
  );
  if (dev) {
    let timer: ReturnType<typeof setTimeout>,
      generation = 0;
    watch(root, { recursive: true }, (_, file) => {
      if (!file || /(^|[\\/])(dist|node_modules|\.git)([\\/]|$)/.test(file))
        return;
      const version = ++generation;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const next = await generate(root, true);
          if (version === generation) {
            snapshot = next;
            console.log("Rebuilt. Refresh to read changes.");
          }
        } catch (e) {
          console.error(String(e));
        }
      }, 160);
    });
  }
}
