import type { Metadata } from "next";
import { DM_Sans, Instrument_Sans, JetBrains_Mono, Montserrat } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { BRAND } from "@/lib/brand";

const sans = Instrument_Sans({ variable: "--font-sans-face", subsets: ["latin"], display: "swap", axes: ["wdth"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });
// The unbranded (Aurora) edition: Montserrat for display type, DM Sans for everything else (both SIL Open Font Licence).
const display = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], display: "swap", weight: ["300", "400", "500", "600", "700"] });
const body = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: BRAND.productName, template: `%s · ${BRAND.productName}` },
  description: "One governed place to explore every model, run every agent blueprint, and see every dollar.",
  icons: { icon: BRAND.icons.icon, shortcut: BRAND.icons.favicon, ...(BRAND.icons.apple ? { apple: BRAND.icons.apple } : {}) },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-brand={BRAND.id} suppressHydrationWarning data-scroll-behavior="smooth" className={`${sans.variable} ${mono.variable} ${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
