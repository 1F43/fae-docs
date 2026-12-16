/** Checks the packed Docs entry points and CLI in an isolated consumer. */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const npm = (cwd, ...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args],
  { cwd, encoding: 'utf8', maxBuffer: 4_000_000 });
mkdirSync(resolve(root, '.cache'), { recursive: true });
const app = mkdtempSync(resolve(root, '.cache/consumer-'));
const packed = JSON.parse(npm(root, 'pack', '--silent', '--json', '--pack-destination', app));
const pack = Array.isArray(packed) ? packed[0] : packed[manifest.name];
const files = new Set(pack.files.map(file => file.path));
assert.ok(![...files].some(file => /^(vendor|node_modules)\//.test(file)));
for (const target of Object.values(manifest.exports)) {
  for (const file of typeof target === 'string' ? [target] : Object.values(target)) {
    assert.ok(files.has(file.slice(2)), file);
  }
}
const dependencies = { [manifest.name]: 'file:./' + pack.filename };
writeFileSync(resolve(app, 'package.json'), JSON.stringify({ private: true, dependencies }));
npm(app, 'install', '--prefer-offline', '--no-audit', '--no-fund');
const installed = resolve(app, 'node_modules', manifest.name);
for (const file of files) {
  if (!file.endsWith('.d.ts')) continue;
  const source = readFileSync(resolve(installed, file), 'utf8');
  assert.doesNotMatch(source, /['"]markdown-it(?:\/|['"])/, file);
  for (const [, css] of source.matchAll(/import\s+['"]([^'"]+\.css)['"]/g)) {
    if (css.startsWith('.')) assert.ok(files.has(posix.join(posix.dirname(file), css)), file);
    if (css.startsWith(manifest.name + '/')) assert.ok(manifest.exports['.' + css.slice(manifest.name.length)], file);
  }
}
mkdirSync(resolve(app, 'docs'));
writeFileSync(resolve(app, 'docs/index.md'), '# Quick start\n\nReader smoke test.');
for (const command of ['check', 'build']) npm(app, 'exec', '--', 'docs', command, '.');
assert.match(readFileSync(resolve(app, 'dist/docs/index.html'), 'utf8'), /Reader smoke test/);
console.log('Verified package exports, CLI and rendered manual.');
