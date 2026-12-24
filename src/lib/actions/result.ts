export interface ActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
}

export const initialActionResult: ActionResult = { ok: false };

export const NOT_SIGNED_IN: ActionResult = { ok: false, error: "Your session has expired. Please log in again." };
/** Guests (trying The Ascent before signing up) can't connect outside services until they save their account. */
export const SAVE_ACCOUNT_FIRST: ActionResult = { ok: false, error: "Save your account first (Save my account, at the top of the page). Then you can connect this." };
export const GENERIC_ERROR: ActionResult = { ok: false, error: "Something went wrong saving that. Please try again." };
