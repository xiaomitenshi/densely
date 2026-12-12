import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Zensely", template: "%s · Zensely" },
  description: "Zensely",
  icons: {
    // faviconblack.svg has the pink circle on white, for light tabs;
    // favicon.svg has a white circle on transparent, for dark tabs.
    icon: [
      { url: "/faviconblack.svg", type: "image/svg+xml", media: "(prefers-color-scheme: light)" },
      { url: "/favicon.svg", type: "image/svg+xml", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/faviconblack.svg",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0a10" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      {/* Browser extensions (e.g. Grammarly) inject attributes on <body> before
          hydration; this silences that one-level mismatch only. */}
      <body className="flex min-h-full flex-col font-sans" suppressHydrationWarning>{children}</body>
    </html>
  );
}
