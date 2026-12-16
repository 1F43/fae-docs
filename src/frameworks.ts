export const frameworks = {
  typescript: "TypeScript",
  react: "React",
  vue: "Vue",
  angular: "Angular",
  element: "Web Components",
} as const;

export type Framework = keyof typeof frameworks;
export const frameworkKeys = Object.keys(frameworks) as Framework[];

let preferredFramework: Framework = frameworkKeys[0];

export function docsFramework() { return preferredFramework; }
export function selectDocsFramework(value: Framework) { preferredFramework = value; }
export function frameworkGroups(
  source: Record<Framework, readonly import("@fae-suite/ui").CodeFile[]> |
    ((value: Framework, index: number) => { files: readonly import("@fae-suite/ui").CodeFile[]; defaultFile?: string }),
) {
  return frameworkKeys.map((value, index) => ({
    value, label: frameworks[value],
    ...(typeof source === "function" ? source(value, index) : { files: source[value] }),
  }));
}
