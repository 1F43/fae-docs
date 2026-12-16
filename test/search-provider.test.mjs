/** Checks that simultaneous searches share an index load and that cancellation and load errors can recover. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lazySearch } from '../src/search/provider.ts';

test('shares a pending index across queries and skips a cancelled query', async () => {
  const index = Promise.withResolvers();
  const queries = [];
  const result = { hits: [], related: false };
  let loads = 0;
  const search = lazySearch(() => {
    loads++;
    return index.promise;
  });
  const cancelled = new AbortController();
  const first = search('old', cancelled.signal);
  const latest = search('current', new AbortController().signal);
  const rejected = assert.rejects(first, { name: 'AbortError' });
  cancelled.abort();
  index.resolve(query => {
    queries.push(query);
    return result;
  });

  await rejected;
  assert.equal(await latest, result);
  assert.equal(await search('next', new AbortController().signal), result);
  assert.deepEqual(queries, ['current', 'next']);
  assert.equal(loads, 1);
});

test('retries a failed index load and skips loading for an already cancelled request', async () => {
  const error = new Error('Index unavailable');
  const result = { hits: [], related: false };
  let loads = 0;
  const search = lazySearch(async () => {
    if (++loads === 1) throw error;
    return () => result;
  });

  await assert.rejects(search('cancelled', AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(loads, 0);
  const signal = new AbortController().signal;
  await assert.rejects(search('initial', signal), error);
  assert.equal(await search('retry', signal), result);
  assert.equal(await search('cached', signal), result);
  assert.equal(loads, 2);
});
