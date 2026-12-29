/**
 * Phone verification providers.
 *
 *   test          development only: the code is generated here and shown on screen
 *   twilio_verify Twilio Verify texts the code and checks it
 *                 (POST https://verify.twilio.com/v2/Services/{sid}/Verifications
 *                  and …/VerificationCheck). We never see or store the code.
 */
export interface StartResult {
  /** Code to store as a hash (providers that generate codes locally). */
  code: string | null;
  /** Provider-side reference (e.g. a Twilio Verify SID). */
  providerRef: string | null;
  /** Shown to the user in development only (test provider). */
  devCode: string | null;
}

export type StartError = { error: string };

/** Result of a provider-side code check. */
export type ProviderCheck = "approved" | "wrong_code" | "expired" | "unavailable";

export interface PhoneVerificationProvider {
  readonly name: "test" | "twilio_verify";
  start(phone: string): Promise<StartResult | StartError>;
  /** Only providers that check codes themselves (twilio_verify). */
  check?(phone: string, code: string): Promise<ProviderCheck>;
}

/** Development-only provider: generates the code locally and shows it on screen. */
export class TestVerificationProvider implements PhoneVerificationProvider {
  readonly name = "test" as const;
  constructor(private readonly generate: () => string) {}
  async start(phone: string): Promise<StartResult> {
    void phone;
    const code = this.generate();
    return { code, providerRef: null, devCode: code };
  }
}

export interface TwilioVerifyConfig {
  accountSid: string;
  authToken: string;
  serviceSid: string;
  baseUrl: string;
}

type Fetch = typeof fetch;

/**
 * Twilio Verify over its REST API (no SDK). Costs about $0.05 per successful
 * verification plus the text, charged by Twilio only once a code is approved.
 */
export class TwilioVerifyProvider implements PhoneVerificationProvider {
  readonly name = "twilio_verify" as const;
  constructor(
    private readonly config: TwilioVerifyConfig,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  private async post(path: string, params: Record<string, string>): Promise<{ status: number; json: Record<string, unknown> }> {
    const auth = Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString("base64");
    const res = await this.fetchImpl(`${this.config.baseUrl}/v2/Services/${encodeURIComponent(this.config.serviceSid)}/${path}`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    });
    return { status: res.status, json: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
  }

  async start(phone: string): Promise<StartResult | StartError> {
    try {
      const { status, json } = await this.post("Verifications", { To: phone, Channel: "sms" });
      if (status === 429 || json.code === 60203) return { error: "Too many codes requested. Please try again later." };
      if (json.code === 60200 || json.code === 21211 || json.code === 21614) return { error: "That doesn't look like a mobile number that can get texts. Check it and try again." };
      if (status >= 400 || typeof json.sid !== "string") return { error: "Couldn't send a code right now. Please try again in a minute." };
      return { code: null, providerRef: json.sid, devCode: null };
    } catch {
      return { error: "Couldn't send a code right now. Please try again in a minute." };
    }
  }

  async check(phone: string, code: string): Promise<ProviderCheck> {
    try {
      const { status, json } = await this.post("VerificationCheck", { To: phone, Code: code });
      // 404 / 20404: no pending verification (expired, used up, or already approved).
      if (status === 404 || json.code === 20404) return "expired";
      if (json.code === 60202) return "expired"; // max check attempts reached
      if (status >= 400) return "unavailable";
      return json.status === "approved" ? "approved" : "wrong_code";
    } catch {
      return "unavailable";
    }
  }
}
