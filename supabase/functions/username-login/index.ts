import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://hunghoang8711.github.io",
  "https://engineering-knowledge-h871.hunghoang87121.workers.dev",
]);
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeaders(origin);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !anon || !service) return json({ error: "SERVER_CONFIGURATION_INCOMPLETE" }, 503);

  let body: { username?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return json({ error: "INVALID_JSON" }, 400); }
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 1 || password.length > 256) {
    return json({ error: "INVALID_CREDENTIALS" }, 400);
  }

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: mapping, error: mapError } = await admin
    .from("hub_usernames").select("user_id").eq("username", username).maybeSingle();
  if (mapError || !mapping) return json({ error: "INVALID_LOGIN" }, 401);

  const { data: account, error: accountError } = await admin.from("hub_user_accounts")
    .select("status").eq("user_id", mapping.user_id).maybeSingle();
  if (accountError || account?.status === "disabled") return json({ error: "INVALID_LOGIN" }, 401);

  const { data: authUser, error: userError } = await admin.auth.admin.getUserById(mapping.user_id);
  if (userError || !authUser.user?.email) return json({ error: "INVALID_LOGIN" }, 401);

  const publicClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await publicClient.auth.signInWithPassword({
    email: authUser.user.email,
    password,
  });
  if (error || !data.session) return json({ error: "INVALID_LOGIN" }, 401);

  return json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
    token_type: data.session.token_type,
  });
});
