import type { Metadata, Viewport } from "next";

/**
 * Browser chrome colours for the redesigned app (sign-in, onboarding and the
 * signed-in shell). The root layout keeps the public site's original colours.
 */
export const appViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5efe2" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1913" },
  ],
};

/**
 * Install metadata for the app (not the public site): a web app manifest so
 * Edge and Chrome on Windows, and browsers on phones, can install Arovenna as
 * its own window. The same manifest is what a later Tauri or Electron package
 * wraps; see docs/platforms.md.
 */
export const appInstallMetadata: Metadata = {
  manifest: "/app/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Arovenna", statusBarStyle: "black-translucent" },
};
