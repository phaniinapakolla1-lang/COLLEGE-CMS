const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

type Action = "login" | "password_reset" | "verify_reset_otp" | "signup_preflight";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function readSecretMap(name: string): Record<string, string> {
  try {
    const parsed = JSON.parse(Deno.env.get(name) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const serviceRoleKey =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  readSecretMap("SUPABASE_SECRET_KEYS").default ||
  "";
const anonKey =
  Deno.env.get("SUPABASE_ANON_KEY") ||
  readSecretMap("SUPABASE_PUBLISHABLE_KEYS").default ||
  "";

function gatewayHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_publishable_") && !key.startsWith("sb_secret_")) {
    headers.Authorization = "Bearer " + key;
  }
  return headers;
}

async function resolveStudentEmail(identifier: string): Promise<string | null> {
  const response = await fetch(supabaseUrl + "/rest/v1/rpc/resolve_login_email", {
    method: "POST",
    headers: gatewayHeaders(serviceRoleKey),
    body: JSON.stringify({ p_identifier: identifier }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 429) throw new Error("RATE_LIMITED");
  if (!response.ok) throw new Error("LOOKUP_UNAVAILABLE");
  const email = await response.json();
  return typeof email === "string" && email.includes("@") ? email : null;
}

async function authRequest(path: string, body: unknown, accessToken?: string): Promise<Response> {
  const headers = gatewayHeaders(anonKey);
  if (accessToken) headers.Authorization = "Bearer " + accessToken;
  return fetch(supabaseUrl + "/auth/v1/" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

async function checkEmailLimit(email: string, eventType: "signup" | "password_reset"): Promise<any> {
  const response = await fetch(supabaseUrl + "/rest/v1/rpc/check_and_log_smtp_limit", {
    method: "POST",
    headers: gatewayHeaders(serviceRoleKey),
    body: JSON.stringify({ p_event_type: eventType, p_email: email }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("EMAIL_LIMIT_UNAVAILABLE");
  return response.json();
}

function isAllowedRedirect(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.origin === "https://college-cms.phaniinapakolla1.workers.dev" ||
      url.origin === "http://localhost:5173" ||
      url.origin === "http://127.0.0.1:5173"
    );
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    console.error("auth-by-identifier is missing required Supabase environment configuration");
    return json({ error: "Authentication service is not configured" }, 503);
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 12_000) return json({ error: "Request body too large" }, 413);

  let input: {
    action?: unknown;
    identifier?: unknown;
    password?: unknown;
    token?: unknown;
    newPassword?: unknown;
    redirectTo?: unknown;
  };
  try {
    input = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }

  const action = input.action as Action;
  const identifier = typeof input.identifier === "string" ? input.identifier.trim() : "";
  if (!["login", "password_reset", "verify_reset_otp", "signup_preflight"].includes(action)) {
    return json({ error: "Unsupported authentication action" }, 400);
  }
  if (!identifier || identifier.length > 180 || /[\u0000-\u001f]/.test(identifier)) {
    return json({ error: "Enter a valid email or student identifier" }, 400);
  }

  if (action === "signup_preflight") {
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(identifier)) {
      return json({ error: "Enter a valid email address" }, 400);
    }
    try {
      const result = await checkEmailLimit(identifier, "signup");
      return json({
        allowed: result?.allowed === true,
        limit: Number(result?.limit || 150),
        retry_after_seconds: Number(result?.retry_after_seconds || 0),
      });
    } catch {
      console.error("Signup email limit service unavailable");
      return json({ error: "We could not verify the email sending limit. Please try again shortly." }, 503);
    }
  }

  let email: string | null;
  try {
    email = await resolveStudentEmail(identifier);
  } catch (error) {
    if (String(error).includes("RATE_LIMITED")) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }
    console.error("Private identifier lookup failed");
    return json({ error: "Authentication service is temporarily unavailable" }, 503);
  }

  if (action === "login") {
    const password = typeof input.password === "string" ? input.password : "";
    if (!password || password.length > 256) return json({ error: "Invalid email/identifier or password" }, 400);
    if (!email) return json({ error: "Invalid email/identifier or password" }, 401);

    const response = await authRequest("token?grant_type=password", { email, password });
    if (!response.ok) return json({ error: "Invalid email/identifier or password" }, 401);
    const session = await response.json();
    if (!session?.access_token || !session?.refresh_token) {
      return json({ error: "Sign-in could not be completed" }, 502);
    }
    return json({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      token_type: session.token_type,
    });
  }

  if (action === "password_reset") {
    // Do not reveal whether the identifier maps to a registered account.
    if (!email) return json({ ok: true });
    let limitResult: any;
    try {
      limitResult = await checkEmailLimit(email, "password_reset");
    } catch {
      console.error("Password reset email limit service unavailable");
      return json({ error: "Password reset is temporarily unavailable" }, 502);
    }
    if (limitResult?.allowed !== true) return json({ ok: true });
    const redirectTo = typeof input.redirectTo === "string" ? input.redirectTo : "";
    const safeRedirect = isAllowedRedirect(redirectTo)
      ? redirectTo
      : "https://college-cms.phaniinapakolla1.workers.dev";
    const response = await authRequest("recover?redirect_to=" + encodeURIComponent(safeRedirect), { email });
    if (!response.ok) {
      console.error("Password recovery provider request failed", { status: response.status });
      return json({ error: "Password reset is temporarily unavailable" }, 502);
    }
    return json({ ok: true });
  }

  const token = typeof input.token === "string" ? input.token.trim() : "";
  const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
  if (!email || !/^\d{6,8}$/.test(token) || newPassword.length < 6 || newPassword.length > 128) {
    return json({ error: "Invalid or expired code, or password does not meet the minimum length." }, 400);
  }

  const verifyResponse = await authRequest("verify", { email, token, type: "recovery" });
  if (!verifyResponse.ok) return json({ error: "Invalid or expired recovery code" }, 400);
  const verified = await verifyResponse.json();
  if (!verified?.access_token) return json({ error: "Invalid or expired recovery code" }, 400);

  const updateResponse = await fetch(supabaseUrl + "/auth/v1/user", {
    method: "PUT",
    headers: {
      ...gatewayHeaders(anonKey),
      Authorization: "Bearer " + verified.access_token,
    },
    body: JSON.stringify({ password: newPassword }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!updateResponse.ok) return json({ error: "Could not update the password. Request a new code and try again." }, 400);

  return json({ ok: true });
});
