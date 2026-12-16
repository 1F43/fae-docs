/** Exposes server-side documentation configuration and rendering APIs. */

export { defineConfig, type DocsConfig, type Layout, type NavigationGroup } from './config';
export { compile, type Page } from './content';
export { render, renderLayout, escapeHtml, type ReaderPage } from './template';
export { sectionMarkup, type CatalogSection } from './sections';
export { buildSearchIndex, type SearchSection } from './search/index';
