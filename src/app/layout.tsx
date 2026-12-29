import { readFileSync } from "node:fs";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { WorkspaceTitle } from "@/components/WorkspaceTitle";
import { DataProvider } from "@/data";
import { LanguageProvider, languageScript } from "@/i18n";
import { ToastProvider } from "@/ui";
import { MADE_BY, MADE_BY_MARK, MADE_BY_URL, SIGNATURE_SCRIPT } from "./signature";
import "@fontsource-variable/inter/opsz.css";
import "./globals.css";

const appFont = localFont({
  variable: "--font-app",
  display: "swap",
  src: [
    { path: "./fonts/IBMPlexSansArabic-Regular.woff2", weight: "400" },
    { path: "./fonts/IBMPlexSansArabic-SemiBold.woff2", weight: "600" },
  ],
});

export const metadata: Metadata = {
  title: "AbuLogi",
  authors: [{ name: MADE_BY, url: MADE_BY_URL }],
  robots: { index: false, follow: false },
  // iPhones turn any number they see into a call link. Ours are links only where we mean it.
  formatDetection: { telephone: false },
};

// Browser chrome needs literal colors. Read the two canvas tokens at build
// time so palette changes stay in the UI theme.
const css = readFileSync("src/ui/theme.css", "utf8");
const [light, dark] = Array.from(css.matchAll(/--color-canvas:\s*([^;]+);/g), match => match[1]);

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: light },
    { media: "(prefers-color-scheme: dark)", color: dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={appFont.variable}
      data-made-by={MADE_BY_MARK}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: languageScript }} />
        <script dangerouslySetInnerHTML={{ __html: SIGNATURE_SCRIPT }} />
      </head>
      <body>
        <LanguageProvider>
          <ToastProvider>
            <DataProvider>
              <WorkspaceTitle />
              {children}
            </DataProvider>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
