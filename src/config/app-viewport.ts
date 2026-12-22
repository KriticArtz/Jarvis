import type { Viewport } from "next";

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
