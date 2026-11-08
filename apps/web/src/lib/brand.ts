/**
 * White-label branding. Each subscribing client gets an entry here and a folder of assets in public/brands/<id>/.
 * The active brand is chosen at build time with NEXT_PUBLIC_BRAND (the web image bakes it in); this branch ships the
 * WNS edition by default. Set NEXT_PUBLIC_BRAND=default for the unbranded product.
 *
 * Everything that names or draws the product reads from BRAND: the sidebar, the sign-in page, page titles, favicons
 * and the colour theme (globals.css keys its overrides off <html data-brand="...">).
 */

export type Brand = {
  id: string;
  /** Product name in titles and headings. */
  productName: string;
  /** Short name for the breadcrumb root. */
  shortName: string;
  /** Second line under the product name in the sidebar. */
  edition: string;
  /** The client the edition is licensed to, shown in the sidebar footer and on sign-in. */
  clientName: string | null;
  tagline: string;
  /** Full logo for light and dark surfaces; null draws the built-in agent-graph mark. */
  logo: { light: string; dark: string; width: number; height: number } | null;
  /** Compact mark for the collapsed sidebar and small places. */
  mark: { light: string; dark: string; width: number; height: number } | null;
  icons: { icon: string; apple?: string; favicon: string };
  /** Accent colours for the sign-in hero glow (rgba strings). */
  glow: [string, string];
  poweredBy: string | null;
};

const BRANDS: Record<string, Brand> = {
  default: {
    id: "default",
    productName: "Enterprise AI Playground",
    shortName: "Playground",
    edition: "Enterprise edition",
    clientName: null,
    tagline: "Governed. Multi-model. Agentic.",
    logo: null,
    mark: null,
    icons: { icon: "/brands/default/icon.svg", favicon: "/brands/default/favicon.ico" },
    glow: ["rgba(255,46,122,0.32)", "rgba(0,199,170,0.22)"],
    poweredBy: null,
  },
  wns: {
    id: "wns",
    productName: "WNS Agentic AI Playground",
    shortName: "WNS AI Playground",
    edition: "Agentic AI Playground",
    clientName: "WNS",
    tagline: "Governed. Multi-model. Agentic. For every WNS team.",
    logo: { light: "/brands/wns/logo.png", dark: "/brands/wns/logo-white.png", width: 640, height: 330 },
    mark: { light: "/brands/wns/mark.png", dark: "/brands/wns/mark-white.png", width: 256, height: 89 },
    icons: { icon: "/brands/wns/icon.png", apple: "/brands/wns/apple-icon.png", favicon: "/brands/wns/favicon.ico" },
    glow: ["rgba(240,78,48,0.32)", "rgba(240,78,48,0.14)"],
    poweredBy: "Powered by the Enterprise AI Playground",
  },
};

export const BRAND: Brand = BRANDS[process.env.NEXT_PUBLIC_BRAND ?? "wns"] ?? BRANDS.default;
