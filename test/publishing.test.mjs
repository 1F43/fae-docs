/** Checks that publishing refuses to replace output owned by another build and removes its staging directory. */

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { readSearchIndex } from '../src/search/index.ts';

const cli = fileURLToPath(new URL('../bin/docs.mjs', import.meta.url));
const scratch = fileURLToPath(new URL('../.cache/', import.meta.url));
const run = promisify(execFile);

async function project(t) {
  await mkdir(scratch, { recursive: true });
  const root = await mkdtemp(join(scratch, 'publishing-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'docs'));
  await writeFile(join(root, 'docs.config.ts'), 'export default { base: "/handbook/" };');
  return root;
}

function build(root) {
  return run(process.execPath, [cli, 'build', root], { timeout: 30_000 });
}

test('publishes matching links and search results, keeps the prior build on failure, and removes stale pages on recovery', async t => {
  const root = await project(t);
  const source = name => join(root, 'docs', name + '.md');
  const output = (...parts) => join(root, 'dist', 'docs', ...parts);
  const artifacts = ['index.html', 'setup/index.html', 'assets/search.json', 'docs-build.json'];
  const readArtifacts = () => Promise.all(artifacts.map(path => readFile(output(path), 'utf8')));

  await writeFile(source('index'), '# Handbook\n\n[Second section](setup.md#settings-2)\n');
  await writeFile(source('setup'), '# Setup\n\n## Settings\n\nInitial settings.\n\n## Settings\n\nSocket rehearsal checklist.\n');
  await writeFile(source('legacy'), '# Legacy\n');
  await build(root);

  const published = await readArtifacts();
  const [index, guide, search, marker] = published;
  assert.match(index, /href="\/handbook\/setup\/#settings-2"/);
  assert.deepEqual([...guide.matchAll(/<h2 id="([^"]+)">Settings<\/h2>/g)].map(([, id]) => id), [
    'settings', 'settings-2',
  ]);
  const find = await readSearchIndex(JSON.parse(search));
  assert.equal(find('socket rehearsal').hits[0]?.url, '/handbook/setup/#settings-2');
  assert.equal(JSON.parse(marker).base, '/handbook/');
  assert.match(await readFile(output('legacy', 'index.html'), 'utf8'), /<h1>Legacy<\/h1>/);

  await writeFile(source('setup'), '# Setup\n\n## Replacement\n\nNew instructions.\n');
  await assert.rejects(build(root), { stderr: /index\.md: unresolved link setup\.md#settings-2/ });
  assert.deepEqual(await readArtifacts(), published);

  await writeFile(source('index'), '# Handbook\n\n[New section](setup.md#replacement)\n');
  await rm(source('legacy'));
  await build(root);
  const [nextIndex, nextGuide, nextSearch] = await readArtifacts();
  assert.match(nextIndex, /href="\/handbook\/setup\/#replacement"/);
  assert.match(nextGuide, /<h2 id="replacement">Replacement<\/h2>/);
  const findNext = await readSearchIndex(JSON.parse(nextSearch));
  assert.equal(findNext('socket rehearsal').hits.length, 0);
  assert.equal(findNext('new instructions').hits[0]?.url, '/handbook/setup/#replacement');
  await assert.rejects(readFile(output('legacy', 'index.html')), { code: 'ENOENT' });
  assert.deepEqual(await readdir(join(root, 'dist')), ['docs']);
});

test('refuses to replace output owned by another build and removes its staging directory', async t => {
  const root = await project(t);
  const output = join(root, 'dist', 'docs');
  const marker = JSON.stringify({ generator: 'other-builder' });
  await mkdir(output, { recursive: true });
  await writeFile(join(root, 'docs', 'index.md'), '# Handbook\n');
  await writeFile(join(output, 'docs-build.json'), marker);
  await writeFile(join(output, 'index.html'), '<h1>Existing site</h1>');

  await assert.rejects(build(root), { stderr: /Output directory belongs to another build/ });
  assert.equal(await readFile(join(output, 'index.html'), 'utf8'), '<h1>Existing site</h1>');
  assert.equal(await readFile(join(output, 'docs-build.json'), 'utf8'), marker);
  assert.deepEqual(await readdir(join(root, 'dist')), ['docs']);
});
