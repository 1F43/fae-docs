/** Bundles the reader, server, and public helpers for distribution. */

import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { build } from "esbuild";
const { exports: entries } = JSON.parse(await readFile('package.json', 'utf8'));
const browserEntries = Object.entries(entries).filter(([, entry]) => entry.browser);
const { metafile } = await build({
  metafile: true,
  entryPoints: [
    "src/cli.ts", "src/server.ts", "src/reader.ts", "src/config.ts",
    "src/menu.ts", "src/theme.ts", "src/catalog.ts", "src/example.ts",
    ...browserEntries.map(([key]) => "src/" + key.slice(2) + ".ts"),
  ],
  outdir: "lib",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  splitting: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "external",
});

await mkdir('lib/browser', { recursive: true });
for (const [key, entry] of browserEntries) {
  await writeFile(entry.browser, 'import "../../src/example.css";\nexport * from "../' + key.slice(2) + '.mjs";\n');
}

for (const file of await readdir('lib')) {
  if (/^[a-z-]+-[A-Z0-9]{8}\.mjs$/.test(file) && !metafile.outputs['lib/' + file]) await unlink('lib/' + file);
}
