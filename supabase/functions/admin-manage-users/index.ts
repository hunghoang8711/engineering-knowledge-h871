import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://hunghoang8711.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !anon || !service) return json({ error: "SERVER_CONFIGURATION_INCOMPLETE" }, 503);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "AUTHENTICATION_REQUIRED" }, 401);

  const caller = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) return json({ error: "INVALID_SESSION" }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: callerRole, error: roleError } = await admin.from("user_roles")
    .select("role").eq("user_id", callerData.user.id).maybeSingle();
  if (roleError) return json({ error: "ROLE_LOOKUP_FAILED" }, 500);
  if (callerRole?.role !== "admin") return json({ error: "ADMIN_REQUIRED" }, 403);

  let body: { action?: unknown; username?: unknown; password?: unknown; role?: unknown };
  try { body = await req.json(); } catch { return json({ error: "INVALID_JSON" }, 400); }

  if (body.action === "list") {
    const { data: mappings, error: listError } = await admin.from("hub_usernames")
      .select("username,user_id,created_at").order("created_at", { ascending: true });
    if (listError) return json({ error: "USER_LIST_FAILED" }, 500);
    const ids = (mappings || []).map((item) => item.user_id);
    const { data: roles, error: rolesError } = await admin.from("user_roles")
      .select("user_id,role").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    if (rolesError) return json({ error: "ROLE_LIST_FAILED" }, 500);
    const roleMap = new Map((roles || []).map((item) => [item.user_id, item.role]));
    return json({ users: (mappings || []).map((item) => ({
      username: item.username, role: roleMap.get(item.user_id) || "unassigned",
      created_at: item.created_at,
    })) });
  }

  if (body.action !== "create") return json({ error: "INVALID_ACTION" }, 400);
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = body.role;
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return json({ error: "USERNAME_FORMAT_INVALID" }, 400);
  if (password.length < 10 || password.length > 128) return json({ error: "PASSWORD_POLICY", message: "Use a password of 10–128 characters." }, 400);
  if (!["admin", "editor", "viewer"].includes(String(role))) return json({ error: "INVALID_ROLE" }, 400);

  const syntheticEmail = username + "@login.h871.invalid";
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: syntheticEmail,
    password,
    email_confirm: true,
    user_metadata: { username, auth_method: "h871_username" },
  });
  if (createError || !created.user) {
    return json({ error: "USER_CREATE_FAILED", message: createError?.message || "Could not create account." }, 409);
  }

  const { error: mappingError } = await admin.from("hub_usernames")
    .insert({ username, user_id: created.user.id });
  if (mappingError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: "USERNAME_ALREADY_EXISTS_OR_MAPPING_FAILED" }, 409);
  }
  const { error: assignError } = await admin.from("user_roles")
    .insert({ user_id: created.user.id, role });
  if (assignError) {
    await admin.from("hub_usernames").delete().eq("user_id", created.user.id);
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: "ROLE_ASSIGNMENT_FAILED" }, 500);
  }
  return json({ created: true, username, role });
});
