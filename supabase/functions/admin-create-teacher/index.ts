// @ts-ignore Deno Edge Runtime resolves this JSR declaration during deployment.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
// @ts-ignore Deno Edge Runtime resolves npm: imports during deployment.
import { createClient } from "npm:@supabase/supabase-js@2";

const edgeRuntime = (globalThis as typeof globalThis & {
  Deno: {
    env: { get(name: string): string | undefined };
    serve(handler: (request: Request) => Response | Promise<Response>): void;
  };
}).Deno;

const LOGIN_DOMAIN = "accounts.schoolportal.invalid";
const PASSWORD_GROUPS = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnopqrstuvwxyz",
  "23456789",
  "!@#$%*-_",
];
const PASSWORD_ALPHABET = PASSWORD_GROUPS.join("");
const ALLOWED_ORIGINS = new Set([
  "https://alkleej.github.io",
  "https://schoolportal-7nlxhz7.manus.space",
  "https://8328-ip7bdvnnbxdv96tdlun1e-79bb4eec.sg1.manus.computer",
  "http://localhost:5173",
  "http://localhost:4173",
]);

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  return ALLOWED_ORIGINS.has(origin);
}

function corsHeaders(origin: string | null): HeadersInit {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Vary: "Origin",
  };
  if (isAllowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

function randomDigits(length: number): string {
  let output = "";
  while (output.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    for (const byte of bytes) {
      if (byte < 250) output += String(byte % 10);
      if (output.length === length) break;
    }
  }
  return output;
}

function securePick(characters: string): string {
  const limit = 256 - (256 % characters.length);
  while (true) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0];
    if (byte < limit) return characters[byte % characters.length];
  }
}

function generateTemporaryPassword(): string {
  const characters = PASSWORD_GROUPS.map(securePick);
  for (let i = 0; i < 16; i += 1) characters.push(securePick(PASSWORD_ALPHABET));
  for (let i = characters.length - 1; i > 0; i -= 1) {
    const randomIndex = Number(BigInt(`0x${Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => n.toString(16).padStart(2, "0")).join("")}`) % BigInt(i + 1));
    [characters[i], characters[randomIndex]] = [characters[randomIndex], characters[i]];
  }
  return characters.join("");
}

function textField(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, maxLength) : "";
}

edgeRuntime.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  const headers = corsHeaders(origin);

  if (request.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) return new Response("Origin not allowed", { status: 403, headers });
    return new Response("ok", { headers });
  }
  if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, origin);
  if (origin && !isAllowedOrigin(origin)) return jsonResponse({ error: "origin_not_allowed" }, 403, origin);

  const authorization = request.headers.get("Authorization") || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return jsonResponse({ error: "unauthorized" }, 401, origin);

  const supabaseUrl = edgeRuntime.env.get("SUPABASE_URL");
  const serviceRoleKey = edgeRuntime.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "server_configuration_error" }, 500, origin);
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await serviceClient.auth.getUser(accessToken);
  if (authError || !authData.user) return jsonResponse({ error: "unauthorized" }, 401, origin);

  const { data: actor, error: actorError } = await serviceClient
    .from("profiles")
    .select("role,is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (actorError) return jsonResponse({ error: "authorization_check_failed" }, 500, origin);
  if (actor?.role !== "admin" || actor.is_active !== true) {
    return jsonResponse({ error: "admin_required" }, 403, origin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, origin);
  }

  const fullName = textField(payload.full_name, 120);
  const subject = textField(payload.subject, 80);
  const department = textField(payload.department, 100);
  const phoneNumber = textField(payload.phone_number, 24);
  if (fullName.length < 2 || subject.length < 2) {
    return jsonResponse({ error: "name_and_subject_required" }, 400, origin);
  }
  if (phoneNumber && !/^\+?[0-9 ()-]{7,24}$/.test(phoneNumber)) {
    return jsonResponse({ error: "invalid_phone_number" }, 400, origin);
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const loginId = randomDigits(10);
    const emailAlias = `${loginId}@${LOGIN_DOMAIN}`;
    const { data: existingLogin, error: lookupError } = await serviceClient
      .from("account_login_ids")
      .select("user_id")
      .eq("login_id", loginId)
      .maybeSingle();
    if (lookupError) return jsonResponse({ error: "login_id_lookup_failed" }, 500, origin);
    if (existingLogin) continue;

    const temporaryPassword = generateTemporaryPassword();
    const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
      email: emailAlias,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError) {
      if (createError.code === "email_exists") continue;
      return jsonResponse({ error: "auth_user_creation_failed" }, 500, origin);
    }

    const userId = created.user.id;
    const { error: loginInsertError } = await serviceClient
      .from("account_login_ids")
      .insert({ user_id: userId, login_id: loginId });
    if (loginInsertError) {
      await serviceClient.auth.admin.deleteUser(userId);
      if (loginInsertError.code === "23505") continue;
      return jsonResponse({ error: "login_id_save_failed" }, 500, origin);
    }

    const { error: profileUpdateError } = await serviceClient
      .from("profiles")
      .update({ full_name: fullName, subject, department: department || null, phone_number: phoneNumber || null, role: "teacher", is_active: true })
      .eq("id", userId);
    if (profileUpdateError) {
      await serviceClient.auth.admin.deleteUser(userId);
      return jsonResponse({ error: "teacher_profile_save_failed" }, 500, origin);
    }

    const { error: auditError } = await serviceClient.from("audit_logs").insert({
      actor_id: authData.user.id,
      action: "teacher_created",
      entity_type: "profile",
      entity_id: userId,
      details: { role: "teacher" },
    });
    if (auditError) {
      await serviceClient.auth.admin.deleteUser(userId);
      return jsonResponse({ error: "audit_log_save_failed" }, 500, origin);
    }

    return jsonResponse({
      login_id: loginId,
      temporary_password: temporaryPassword,
      full_name: fullName,
      subject,
      department,
      phone_number: phoneNumber || null,
    }, 201, origin);
  }

  return jsonResponse({ error: "login_id_generation_exhausted" }, 503, origin);
});
