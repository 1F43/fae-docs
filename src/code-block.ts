import { createCodeBlock, type CodeBlockSettings } from "@fae-suite/ui/code-block";
import { snippetTitle } from "./codeLanguage";
import { frameworkKeys, docsFramework, selectDocsFramework } from "./frameworks";

export function createDocsCodeBlock(host: HTMLElement, initial: CodeBlockSettings) {
  function settings(options: CodeBlockSettings): CodeBlockSettings {
    return {
      groupLabel: "Framework",
      fileSelector: "menu",
      maxHeight: "var(--docs-code-max-height)",
      previewPlacement: "top",
      copy: true,
      ...options,
      title: options.files || options.fileGroups || options.code === undefined
        ? options.title : snippetTitle(options.language, options.title),
      defaultGroup: options.defaultGroup ?? options.fileGroups?.find(group => group.value === docsFramework())?.value,
      onGroupChange(value) {
        const framework = frameworkKeys.find(key => key === value);
        if (framework) selectDocsFramework(framework);
        options.onGroupChange?.(value);
      },
    };
  }
  const block = createCodeBlock(host, settings(initial));
  return {
    update: (next: CodeBlockSettings) => block.update(settings(next)),
    dispose: block.dispose,
  };
}
