import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { DataProvider } from "@/data";
import { LanguageProvider, languageScript } from "@/i18n";
import { ToastProvider } from "@/ui";
import { MADE_BY, MADE_BY_MARK, MADE_BY_URL, SIGNATURE_SCRIPT } from "./signature";
import "./globals.css";

// The complete Plex Sans Arabic files also include Plex's Latin glyphs.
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
  icons: { icon: "/mark.svg", apple: "/mark-192.png" },
};

export const viewport: Viewport = { viewportFit: "cover" };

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
            <DataProvider>{children}</DataProvider>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
