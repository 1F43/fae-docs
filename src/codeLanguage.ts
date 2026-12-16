/** Resolves language labels used by code blocks. */

const names = new Map(Object.entries({
  ts: "TypeScript", typescript: "TypeScript", tsx: "TSX",
  js: "JavaScript", javascript: "JavaScript", jsx: "JSX",
  html: "HTML", xml: "XML", svg: "SVG", vue: "Vue", css: "CSS",
  json: "JSON", yaml: "YAML", yml: "YAML", md: "Markdown", markdown: "Markdown",
  sh: "Shell", shell: "Shell", bash: "Bash", py: "Python", python: "Python",
  text: "Plain text", txt: "Plain text", plaintext: "Plain text",
}));

export function snippetTitle(language?: string, title?: string) {
  const key = language?.trim().toLowerCase() || "plaintext";
  const type = names.get(key) ?? key.toUpperCase();
  const label = title?.trim();
  if (!label) return type;
  if (label === type || label.startsWith(type + " · ") || /\.\w+$/.test(label)) return label;
  return type + " · " + label;
}
