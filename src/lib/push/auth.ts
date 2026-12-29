import "server-only";
import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { authenticateNativeRequest } from "@/lib/integrations/native-auth";

/**
 * Who is turning push on: the phone app sends its Supabase access token
 * (Bearer), a browser sends its session cookie. Guests and the demo are
 * anonymous and can't get push (nothing would be saved to send about).
 */
export async function pushUser(request: NextRequest): Promise<{ userId: string } | { error: string; status: 401 | 403 }> {
  if (request.headers.get("authorization")) {
    const native = await authenticateNativeRequest(request);
    return native ?? { error: "Unauthorized", status: 401 };
  }
  const session = await getSessionUser();
  if (!session) return { error: "Unauthorized", status: 401 };
  if (session.isAnonymous) return { error: "Save your climb to an account to turn on notifications.", status: 403 };
  return { userId: session.userId };
}
