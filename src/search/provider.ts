/** Loads the search index on demand and handles cancellation. */

import type { SearchProvider, SearchResponse } from "./index";

type SearchIndex = (query: string) => SearchResponse;

export function lazySearch(load: () => Promise<SearchIndex>): SearchProvider {
  let index: Promise<SearchIndex> | undefined;
  return async (query, signal) => {
    signal.throwIfAborted();
    index ??= load().catch(error => {
      index = undefined;
      throw error;
    });
    const find = await index;
    signal.throwIfAborted();
    return find(query);
  };
}

export function createStaticSearchProvider(url: string): SearchProvider {
  return lazySearch(async () => {
    const [response, { readSearchIndex }] = await Promise.all([fetch(url), import("./index")]);
    if (!response.ok) throw Error("Search index unavailable");
    return readSearchIndex(await response.json());
  });
}
