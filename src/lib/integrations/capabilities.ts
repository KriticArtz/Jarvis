import "server-only";
import { googleOAuthConfig, integrationsEncryptionKey, openAIConfig, plaidConfig, resendConfig, twilioConfig } from "@/lib/env";
import type { ServerCapabilities } from "./catalog";

/** Which integrations this server has keys for (never which ones a user connected). */
export function serverCapabilities(): ServerCapabilities {
  const encryption = integrationsEncryptionKey() != null;
  return {
    google: googleOAuthConfig() != null && encryption,
    plaid: plaidConfig() != null && encryption,
    openai: openAIConfig() != null,
    twilio: twilioConfig() != null,
    resend: resendConfig() != null,
  };
}
