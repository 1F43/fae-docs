/** Builds documentation pages and assets for publication. */

import { createRequire } from 'node:module';
import { readFile, stat } from "node:fs/promises";
import { resolve, join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { compile } from "./content";
import { render } from "./template";
import { validateLayout } from "./settings";
import { buildSearchIndex } from "./search/index";
import type { DocsConfig } from "./config";

const here = fileURLToPath(new URL("../src/", import.meta.url));
export async function generate(root: string, dev: boolean) {
  const path = join(root, "docs.config.ts");
  let config: DocsConfig = {};
  if (
    await stat(path).then(
      () => true,
      () => false,
    )
  ) {
    const bundled = await build({
      entryPoints: [path],
      bundle: true,
      platform: "node",
      format: "esm",
      write: false,
      alias: { "@fae-suite/docs": join(here, "config.ts") },
    });
    config = (
      await import(
        "data:text/javascript;base64," +
          Buffer.from(bundled.outputFiles[0].contents).toString("base64")
      )
    ).default;
  }
  for (const key of Object.keys(config))
    if (
      ![
        "title",
        "logo",
        "base",
        "headerLinks",
        "navigation",
        "navigationIcons",
        "recipe",
        "workbench",
        "search",
        "layout",
        "theme",
        "examples",
      ].includes(key)
    )
      throw Error(path + ": unknown setting " + key);
  config.title ??=
    (await readFile(join(root, "package.json"), "utf8").then(
      (s) => JSON.parse(s).name,
      () => undefined,
    )) ?? "Documentation";
  config.base ??= "/";
  if (!/^\/(?:[\w-]+\/)*$/.test(config.base))
    throw Error(path + ": base must start and end with /");
  if (config.headerLinks !== undefined && (
    !Array.isArray(config.headerLinks) ||
    config.headerLinks.some(link => !link || typeof link.label !== "string" ||
      !link.label.trim() || typeof link.href !== "string" ||
      !/^(?:\/(?!\/)|https?:\/\/)/.test(link.href) || /[\s\\]/.test(link.href))
  ))
    throw Error(path + ": headerLinks requires labels and site paths or HTTP URLs");
  if (config.recipe && !["manual", "compact"].includes(config.recipe))
    throw Error(path + ": invalid recipe");
  if (config.workbench !== undefined && typeof config.workbench !== "boolean")
    throw Error(path + ": workbench must be a boolean");
  if (config.theme?.accent && /[;<>{}]/.test(config.theme.accent))
    throw Error(path + ": invalid accent");
  if (
    config.theme?.fontSize &&
    (typeof config.theme.fontSize !== "string" ||
      /[;<>{}]/.test(config.theme.fontSize))
  )
    throw Error(path + ": invalid font size");
  if (config.logo !== undefined &&
      (typeof config.logo !== "string" || !/\.(svg|png|webp|jpe?g)$/i.test(config.logo)))
    throw Error(path + ": logo must point to an SVG, PNG, WebP, or JPEG file");
  validateLayout(config.layout, path);
  const pages = await compile(root, config);
  const entries: Record<string, string> = { reader: join(here, "static.ts") };
  if (config.theme?.stylesheet) {
    if (
      typeof config.theme.stylesheet !== "string" ||
      !config.theme.stylesheet.endsWith(".css")
    )
      throw Error(path + ": theme.stylesheet must point to a CSS file");
    entries["site-theme"] = resolve(root, config.theme.stylesheet);
  }
  const workbench = dev && config.workbench === true;
  if (workbench) entries.workbench = join(here, "workbench.ts");
  const examples = [...new Set(pages.flatMap((p) => [...p.examples]))];
  const virtual: Record<string, string> = {};
  for (const key of examples) {
    const src = resolve(root, config.examples![key]);
    entries["example-" + key] = "registered:" + key;
    virtual[key] =
      "export { mount } from " + JSON.stringify(src.replaceAll("\\", "/"));
  }
  const bundles = await build({
    entryPoints: entries,
    bundle: true,
    splitting: true,
    format: "esm",
    target: "es2022",
    minify: true,
    write: false,
    outdir: "assets",
    nodePaths: [resolve(here, "../node_modules")],
    alias: {
      "@fae-suite/ui/dom": fileURLToPath(import.meta.resolve("@fae-suite/ui/dom")),
      "@fae-suite/docs/example": join(here, "example.ts"),
    },
    loader: { ".woff2": "file" },
    assetNames: "fonts/[name]-[hash]",
    chunkNames: "chunks/[name]-[hash]",
    plugins: [
      {
        name: "example-source-text",
        setup(b) {
          b.onResolve({ filter: /^\.{1,2}\/.*\?raw$/ }, (args) => ({
            path: resolve(args.resolveDir, args.path.slice(0, -4)),
            namespace: "example-source-text",
          }));
          b.onLoad({ filter: /.*/, namespace: "example-source-text" }, async ({ path }) => ({
            contents: await readFile(path, "utf8"),
            loader: "text",
            watchFiles: [path],
          }));
        },
      },
      {
        name: "shared-styles",
        setup(b) {
          b.onResolve({ filter: /^\.\.\/dom\/styles\.css$/ }, (args) =>
            args.importer.replaceAll("\\", "/").endsWith("/dist/browser/dom.js")
              ? { path: "shared", namespace: "shared-css" }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "shared-css" }, () => ({
            contents: "",
            loader: "js",
          }));
        },
      },
      {
        name: "registered-examples",
        setup(b) {
          b.onResolve({ filter: /^registered:/ }, (a) => ({
            path: a.path.slice(11),
            namespace: "registered",
          }));
          b.onLoad({ filter: /.*/, namespace: "registered" }, (a) => ({
            contents: virtual[a.path],
            resolveDir: root,
          }));
        },
      },
    ],
  });
  const files = new Map<string, Uint8Array | string>();
  for (const f of bundles.outputFiles)
    files.set(
      f.path.replaceAll("\\", "/").split("/assets/").pop()!,
      f.contents,
    );
  const output = new Map<string, Uint8Array | string>(
    [...files].map(([k, v]) => ["assets/" + k, v]),
  );
  if ([...files.keys()].some((name) => /^fonts\/inter-latin(?:-ext)?-wght-normal-.*\.woff2$/.test(name))) {
    const coreTheme = import.meta.resolve("@fae-suite/core/theme.css");
    const coreLicense = new URL("./fonts/OFL.txt", coreTheme);
    const license = await readFile(coreLicense).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      const require = createRequire(join(root, "package.json"));
      return readFile(require.resolve("@fontsource-variable/inter/LICENSE"));
    });
    output.set("assets/fonts/Inter-LICENSE.txt", license);
  }
  if (config.logo) {
    const asset = "assets/logo" + extname(config.logo).toLowerCase();
    output.set(asset, await readFile(resolve(root, config.logo)));
    config.logo = config.base + asset;
  }
  for (const p of pages)
    output.set(
      p.route.slice(config.base.length) + "index.html",
      render(p, pages, config, workbench, new Set(output.keys())),
    );
  if (config.search !== false)
    output.set(
      "assets/search.json",
      buildSearchIndex(pages.flatMap((p) => p.sections)),
    );
  return { files: output, base: config.base };
}
