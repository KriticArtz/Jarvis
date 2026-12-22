/** Where the landing page's bar points. The two anchors are set in src/app/page.tsx. */
export const NAV_LINKS = [
  { href: "#philosophy", label: "Our Philosophy" },
  { href: "#platform", label: "The Platform" },
] as const;
export const SIGN_IN_HREF = "/login";
/** The one primary action: start an account. */
export const BEGIN_HREF = "/signup";
