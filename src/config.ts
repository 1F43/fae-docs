/** Defines documentation configuration and navigation types. */

export interface Layout {
  header: boolean;
  sidebar: boolean;
  outline: boolean;
  breadcrumbs: boolean;
  pagination: boolean;
  themeSwitch: boolean;
  search: false | "header" | "sidebar";
}

export interface NavigationGroup {
  label: string;
  pages: string[];
  collapsed?: boolean;
}

export interface DocsConfig {
  title?: string;
  logo?: string;
  base?: string;
  headerLinks?: { label: string; href: string }[];
  navigation?: string[] | NavigationGroup[];
  navigationIcons?: boolean;
  recipe?: "manual" | "compact";
  workbench?: boolean;
  search?: boolean;
  layout?: Partial<Layout>;
  theme?: { accent?: string; fontSize?: string; stylesheet?: string };
  examples?: Record<string, string>;
}

export const defineConfig = (config: DocsConfig): DocsConfig => config;
