import { z } from "zod";
import { brand } from "@/config/brand";

/** Copy shared by the form, the API and the landing page. */
export const EARLY_ACCESS_COPY = {
  title: "Get Early Access",
  body: `Be among the first to experience ${brand.name}. Join the early-access list and be notified when ${brand.name} launches.`,
  consent: `Send me launch-related updates about ${brand.name}. Unsubscribe any time.`,
  submit: "Join the early-access list",
  submitting: "Joining…",
  success: `You're on the list. We'll email you when ${brand.name} launches.`,
} as const;

export const EARLY_ACCESS_ERRORS = {
  email: "Enter a valid email address.",
  consent: "Please tick the box so we can send you launch updates.",
  verification: "We couldn't verify this request. Please try again.",
  rateLimited: "Too many attempts. Please try again in a few minutes.",
  unavailable: "Early access sign-up is unavailable right now. Please try again shortly.",
} as const;

export const EARLY_ACCESS_SOURCES = ["nav", "hero", "summit", "page"] as const;
export type EarlyAccessSource = (typeof EARLY_ACCESS_SOURCES)[number];

/** Name of the hidden honeypot field. People never see or fill it. */
export const HONEYPOT_FIELD = "website";

export const earlyAccessSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, EARLY_ACCESS_ERRORS.email).pipe(z.email(EARLY_ACCESS_ERRORS.email)),
  firstName: z
    .string()
    .trim()
    .max(80, "Keep your first name under 80 characters.")
    // Strip control characters; a name never needs them.
    .transform((v) => v.replace(/[\u0000-\u001f\u007f]/g, ""))
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  consent: z.literal(true, { error: EARLY_ACCESS_ERRORS.consent }),
  source: z.enum(EARLY_ACCESS_SOURCES).catch("page"),
  [HONEYPOT_FIELD]: z.string().max(500).optional().nullable(),
  turnstileToken: z.string().max(4096).optional().nullable(),
});

export type EarlyAccessInput = z.infer<typeof earlyAccessSchema>;
