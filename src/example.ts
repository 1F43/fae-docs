/** Creates documentation examples, previews, and source controls. */

import { LatestRequest } from "@fae-suite/core/state";
import { createContentTransition } from "@fae-suite/ui/content-transition";
import { createTypeTable } from "@fae-suite/ui/type-table";
import type { TypeTableRow, CodeFile, CodeBlockSettings } from "@fae-suite/ui";
import { createPropsPanel, type OptionField, type OptionValues, type PreviewOptions } from "./props";
import { createDocsCodeBlock } from "./code-block";
import { frameworkKeys, docsFramework, type Framework } from "./frameworks";

export * from "./props";
export * from "./frameworks";
export { createDocsCodeBlock } from "./code-block";

export function createDocsPreview(host: HTMLElement, options?: { showReset?: boolean }) {
  const doc = host.ownerDocument;
  const preview = doc.createElement("div");
  preview.className = "docs-preview";
  const stage = doc.createElement("div");
  stage.className = "docs-stage";
  const panel = doc.createElement("aside");
  preview.append(stage, panel);
  host.append(preview);
  const props = createPropsPanel(panel, stage, options);
  return {
    element: preview, stage, props,
    dispose() {
      props.dispose();
      preview.remove();
    },
  };
}

export function createLiveDocsCodeBlock(
  host: HTMLElement,
  preview: ReturnType<typeof createDocsPreview>,
  source: () => CodeBlockSettings,
  optionsFile: string | ((framework: Framework) => string),
) {
  const render = (panel: HTMLElement) => { panel.append(preview.element); };
  let sample = source();
  let framework = frameworkKeys.find(key => key === sample.defaultGroup) ?? docsFramework();
  let activeFile: string | undefined;
  let edited = false;
  const file = () => typeof optionsFile === "function" ? optionsFile(framework) : optionsFile;
  function settings(): CodeBlockSettings {
    return {
      ...sample, preview: render, defaultGroup: framework, activeFile,
      onFileChange(name) {
        activeFile = name;
        sample.onFileChange?.(name);
        block.update(settings());
      },
      onGroupChange(value) {
        framework = value as Framework;
        activeFile = edited ? file() : undefined;
        sample.onGroupChange?.(value);
        block.update(settings());
      },
    };
  }
  const block = createDocsCodeBlock(host, settings());
  function refresh(reveal = false) {
    sample = source();
    if (reveal) {
      edited = true;
      activeFile = file();
    }
    block.update(settings());
  }
  const stop = preview.props.subscribe(() => refresh(true));
  return Object.assign(() => { stop(); block.dispose(); preview.dispose(); }, { refresh });
}

export function observeDocsTheme(refresh: () => void) {
  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, { attributeFilter: ["class", "style", "data-mode"] });
  return () => observer.disconnect();
}

export const componentOutline = [
  { slug: "preview", title: "Preview", selector: ":scope" },
  { slug: "interaction", title: "Interaction", selector: ".docs-example-info" },
  { slug: "api-reference", title: "API reference", selector: ".docs-example-api" },
] as const;

type MountComponent = (host: HTMLElement, options: PreviewOptions) => (() => void) | Promise<() => void>;

export function createComponentExample(host: HTMLElement, settings: {
  api: string;
  rows: readonly TypeTableRow[];
  fields: readonly OptionField[];
  tip: string | ((values: OptionValues) => string);
  load(framework: Framework, signal: AbortSignal): Promise<MountComponent>;
}) {
  host.innerHTML = `<section aria-label="Live example and source"></section>
    <p role="status" hidden></p>
    <section class="docs-example-info">
      <div><h2>Interaction</h2><p></p></div>
      <div><h2>Public API</h2><code></code></div>
    </section>
    <section class="docs-example-api"><h2>API reference</h2><div class="table-scroll"></div></section>`;
  host.querySelector("code")!.textContent = settings.api;
  const table = createTypeTable(host.querySelector(".docs-example-api > div")!, { rows: settings.rows, ariaLabel: "API reference" });
  const previewError = host.querySelector<HTMLElement>("[role=status]")!;
  const tip = host.querySelector<HTMLElement>(".docs-example-info p")!;
  let mounted: { framework: Framework; host: HTMLElement; cleanup: () => void } | undefined;
  const previews = new LatestRequest();
  const preview = createDocsPreview(host);
  const stage = preview.stage;
  const options = preview.props.fields(settings.fields);
  const previewMotion = createContentTransition(stage, frameworkKeys);
  function updateTip() {
    tip.textContent = typeof settings.tip === "string" ? settings.tip : settings.tip(options.read());
  }
  options.subscribe(updateTip);
  updateTip();

  async function show(framework: Framework) {
    previewError.hidden = true;
    if (mounted?.framework === framework) {
      previews.cancel();
      stage.removeAttribute("aria-busy");
      return;
    }
    const signal = previews.begin();
    stage.setAttribute("aria-busy", "true");
    let host: HTMLElement | undefined;
    const detach = () => host?.remove();
    try {
      const run = await settings.load(framework, signal);
      if (signal.aborted) return;
      host = stage.appendChild(document.createElement("div"));
      host.className = "docs-component";
      host.inert = true;
      host.setAttribute("aria-hidden", "true");
      signal.addEventListener("abort", detach, { once: true });
      const cleanup = await run(host, options);
      if (signal.aborted) {
        cleanup();
        return;
      }
      clearMountedPreview();
      host.removeAttribute("aria-hidden");
      host.inert = false;
      mounted = { framework, host, cleanup };
      previewMotion.update(framework);
    } catch (error) {
      if (!signal.aborted) {
        previewError.textContent = "Preview could not start. Select another framework and try again.";
        previewError.hidden = false;
        console.error(error);
      }
    } finally {
      signal.removeEventListener("abort", detach);
      if (host !== mounted?.host) detach();
      if (previews.finish(signal)) {
        stage.removeAttribute("aria-busy");
      }
    }
  }

  function clearMountedPreview() {
    mounted?.cleanup();
    mounted?.host.remove();
    mounted = undefined;
  }

  return {
    source: host.querySelector<HTMLElement>("section")!,
    options, show,
    preview(target: HTMLElement) { target.append(preview.element); },
    dispose() {
      previews.cancel();
      clearMountedPreview();
      previewMotion.dispose();
      preview.dispose();
      table.dispose();
    },
  };
}
