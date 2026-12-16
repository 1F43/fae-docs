# Docs

`@fae-suite/docs` turns Markdown into a static documentation site with navigation, search, and live examples. Use the CLI for a complete site or the reader APIs to embed a catalog.

![The dark documentation reader with an interactive countdown, a page outline, and source tabs](readme-assets/manual-dark.png)

## Start a manual

Use Node.js 22.18 or later.

| npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- |
| `npm install @fae-suite/docs` | `pnpm add @fae-suite/docs` | `yarn add @fae-suite/docs` | `bun add @fae-suite/docs` |

Create `docs/index.md` in that project folder.

```md
# Getting started

Welcome to the guide.
```

| Task | npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- | --- |
| Develop | `npm exec -- docs dev .` | `pnpm exec docs dev .` | `yarn docs dev .` | `bun run docs dev .` |
| Check | `npm exec -- docs check .` | `pnpm exec docs check .` | `yarn docs check .` | `bun run docs check .` |
| Build | `npm exec -- docs build .` | `pnpm exec docs build .` | `yarn docs build .` | `bun run docs build .` |
| Preview | `npm exec -- docs preview .` | `pnpm exec docs preview .` | `yarn docs preview .` | `bun run docs preview .` |

Build output goes to `dist/docs/`.

[Authoring guide](https://github.com/1F43/fae-suite-showcase/blob/main/docs/docs/authoring.md) · [Live examples](https://github.com/1F43/fae-suite-showcase/blob/main/docs/docs/examples.md) · [Pocket Timer sample](https://github.com/1F43/fae-suite-showcase/tree/main/docs/pocket-timer)

## Embed a code block

Copy the snippet with the button beside it.

<details>
<summary>TypeScript</summary>

```html
<div id="snippet"></div>
<script type="module" src="./main.ts"></script>
```

```ts
import { createDocsCodeBlock } from '@fae-suite/docs/code-block';
import '@fae-suite/docs/code-block.css';

const host = document.querySelector<HTMLElement>('#snippet')!;
const block = createDocsCodeBlock(host, { language: 'typescript', code: 'const count = 3;' });
export const dispose = () => block.dispose();
```

</details>

<details>
<summary>React</summary>

```tsx
import { useEffect, useRef } from 'react';
import { createDocsCodeBlock } from '@fae-suite/docs/code-block';
import '@fae-suite/docs/code-block.css';

function mountSnippet(host: HTMLElement) {
  const block = createDocsCodeBlock(host, { language: 'typescript', code: 'const count = 3;' });
  return () => block.dispose();
}

export default function CodeSnippet() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => mountSnippet(host.current!), []);
  return <div ref={host} />;
}
```

</details>

<details>
<summary>Vue</summary>

```vue
<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { createDocsCodeBlock } from '@fae-suite/docs/code-block';
import '@fae-suite/docs/code-block.css';

function mountSnippet(host: HTMLElement) {
  const block = createDocsCodeBlock(host, { language: 'typescript', code: 'const count = 3;' });
  return () => block.dispose();
}

const host = ref<HTMLDivElement>();
let dispose: (() => void) | undefined;
onMounted(() => { dispose = mountSnippet(host.value!); });
onBeforeUnmount(() => dispose?.());
</script>

<template><div ref="host"></div></template>
```

</details>

<details>
<summary>Angular</summary>

```ts
import { Component, ElementRef, ViewChild } from '@angular/core';
import { createDocsCodeBlock } from '@fae-suite/docs/code-block';
import '@fae-suite/docs/code-block.css';

function mountSnippet(host: HTMLElement) {
  const block = createDocsCodeBlock(host, { language: 'typescript', code: 'const count = 3;' });
  return () => block.dispose();
}

@Component({
  selector: 'code-snippet',
  standalone: true,
  template: '<div #host></div>',
})
export class CodeSnippet {
  @ViewChild('host') host!: ElementRef<HTMLDivElement>;
  private dispose?: () => void;
  ngAfterViewInit() { this.dispose = mountSnippet(this.host.nativeElement); }
  ngOnDestroy() { this.dispose?.(); }
}
```

</details>

<details>
<summary>Web Components</summary>

```html
<code-snippet></code-snippet>
<script type="module" src="./main.ts"></script>
```

```ts
import { createDocsCodeBlock } from '@fae-suite/docs/code-block';
import '@fae-suite/docs/code-block.css';

function mountSnippet(host: HTMLElement) {
  const block = createDocsCodeBlock(host, { language: 'typescript', code: 'const count = 3;' });
  return () => block.dispose();
}

class CodeSnippet extends HTMLElement {
  private dispose?: () => void;
  connectedCallback() { this.dispose = mountSnippet(this); }
  disconnectedCallback() { this.dispose?.(); }
}

customElements.define('code-snippet', CodeSnippet);
```

</details>

## Build from source

Node.js 22.18+

| npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- |
| `npm ci` | `pnpm install` | `yarn install` | `bun install` |
| `npm run build` | `pnpm run build` | `yarn run build` | `bun run build` |
| `npm test` | `pnpm test` | `yarn test` | `bun run test` |
| `npm run check:package` | `pnpm run check:package` | `yarn run check:package` | `bun run check:package` |

## License

[MIT](LICENSE)
