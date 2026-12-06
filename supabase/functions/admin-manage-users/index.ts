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
const validRoles = ["admin", "editor", "viewer"];
const validPassword = (value: unknown) =>
  typeof value === "string" && value.length >= 10 && value.length <= 128;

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
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "AUTHENTICATION_REQUIRED" }, 401);

  const caller = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) return json({ error: "INVALID_SESSION" }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const actorId = callerData.user.id;
  const { data: callerRole, error: roleError } = await admin.from("user_roles")
    .select("role").eq("user_id", actorId).maybeSingle();
  if (roleError) return json({ error: "ROLE_LOOKUP_FAILED" }, 500);
  const { data: callerAccount, error: accountError } = await admin.from("hub_user_accounts")
    .select("status").eq("user_id", actorId).maybeSingle();
  if (accountError) return json({ error: "ACCOUNT_LOOKUP_FAILED" }, 500);
  if (callerRole?.role !== "admin" || callerAccount?.status === "disabled") {
    return json({ error: "ADMIN_REQUIRED" }, 403);
  }

  let body: { action?: unknown; username?: unknown; password?: unknown; role?: unknown; status?: unknown };
  try { body = await req.json(); } catch { return json({ error: "INVALID_JSON" }, 400); }

  const audit = async (targetId: string, action: string, details: Record<string, unknown>) => {
    const { error } = await admin.from("hub_user_audit_log").insert({
      actor_user_id: actorId, target_user_id: targetId, action, details,
    });
    return !error;
  };
  const targetForUsername = async (raw: unknown) => {
    const username = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) return { username: "", userId: null as string | null };
    const { data } = await admin.from("hub_usernames").select("user_id").eq("username", username).maybeSingle();
    return { username, userId: data?.user_id || null };
  };
  const activeAdminCount = async () => {
    const { data: admins, error } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    if (error) throw new Error("ADMIN_COUNT_FAILED");
    const ids = (admins || []).map((r) => r.user_id);
    if (!ids.length) return 0;
    const { data: accounts, error: statusError } = await admin.from("hub_user_accounts")
      .select("user_id,status").in("user_id", ids);
    if (statusError) throw new Error("ADMIN_STATUS_COUNT_FAILED");
    const disabled = new Set((accounts || []).filter((a) => a.status === "disabled").map((a) => a.user_id));
    return ids.filter((id) => !disabled.has(id)).length;
  };

  if (body.action === "audit_list") {
    const { data: logs, error } = await admin.from("hub_user_audit_log")
      .select("id,actor_user_id,target_user_id,action,details,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return json({ error: "AUDIT_LIST_FAILED" }, 500);
    const ids = [...new Set((logs || []).flatMap((row) => [row.actor_user_id, row.target_user_id]).filter(Boolean))];
    const { data: mappings } = await admin.from("hub_usernames").select("username,user_id")
      .in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const names = new Map((mappings || []).map((row) => [row.user_id, row.username]));
    return json({ logs: (logs || []).map((row) => ({
      ...row, actor_username: names.get(row.actor_user_id) || (row.actor_user_id === actorId ? "Current admin" : "Legacy account"),
      target_username: names.get(row.target_user_id) || "Legacy / deleted account",
    })) });
  }

  if (body.action === "list") {
    const { data: mappings, error: listError } = await admin.from("hub_usernames")
      .select("username,user_id,created_at").order("created_at", { ascending: true });
    if (listError) return json({ error: "USER_LIST_FAILED" }, 500);
    const ids = (mappings || []).map((item) => item.user_id);
    const safeIds = ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];
    const [{ data: roles, error: rolesError }, { data: accounts, error: accountsError }] = await Promise.all([
      admin.from("user_roles").select("user_id,role").in("user_id", safeIds),
      admin.from("hub_user_accounts").select("user_id,status,updated_at").in("user_id", safeIds),
    ]);
    if (rolesError || accountsError) return json({ error: "USER_DETAILS_FAILED" }, 500);
    const roleMap = new Map((roles || []).map((item) => [item.user_id, item.role]));
    const accountMap = new Map((accounts || []).map((item) => [item.user_id, item]));
    return json({ users: (mappings || []).map((item) => {
      const account = accountMap.get(item.user_id);
      return {
        username: item.username, role: roleMap.get(item.user_id) || "unassigned",
        status: account?.status || "active", created_at: item.created_at,
        updated_at: account?.updated_at || null,
      };
    }) });
  }

  if (body.action === "create") {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role;
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) return json({ error: "USERNAME_FORMAT_INVALID" }, 400);
    if (!validPassword(password)) return json({ error: "PASSWORD_POLICY", message: "Use a password of 10–128 characters." }, 400);
    if (!validRoles.includes(String(role))) return json({ error: "INVALID_ROLE" }, 400);
    const syntheticEmail = username + "@login.h871.invalid";
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: syntheticEmail, password, email_confirm: true,
      user_metadata: { username, auth_method: "h871_username" },
    });
    if (createError || !created.user) return json({ error: "USER_CREATE_FAILED", message: createError?.message || "Could not create account." }, 409);
    const id = created.user.id;
    const { error: mappingError } = await admin.from("hub_usernames").insert({ username, user_id: id });
    if (mappingError) {
      await admin.auth.admin.deleteUser(id);
      return json({ error: "USERNAME_ALREADY_EXISTS_OR_MAPPING_FAILED" }, 409);
    }
    const { error: roleAssignError } = await admin.from("user_roles").insert({ user_id: id, role });
    const { error: accountCreateError } = await admin.from("hub_user_accounts").insert({ user_id: id, status: "active", updated_by: actorId });
    if (roleAssignError || accountCreateError) {
      await admin.from("hub_user_accounts").delete().eq("user_id", id);
      await admin.from("user_roles").delete().eq("user_id", id);
      await admin.from("hub_usernames").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
      return json({ error: "ACCOUNT_SETUP_FAILED" }, 500);
    }
    await audit(id, "user_created", { username, role });
    return json({ created: true, username, role, status: "active" });
  }

  const target = await targetForUsername(body.username);
  if (!target.userId) return json({ error: "USER_NOT_FOUND" }, 404);
  const targetId = target.userId;

  if (body.action === "update_role") {
    const role = String(body.role || "");
    if (!validRoles.includes(role)) return json({ error: "INVALID_ROLE" }, 400);
    const { data: current, error: currentError } = await admin.from("user_roles")
      .select("role").eq("user_id", targetId).maybeSingle();
    if (currentError || !current) return json({ error: "ROLE_LOOKUP_FAILED" }, 500);
    if (current.role === "admin" && role !== "admin" && await activeAdminCount() <= 1) {
      return json({ error: "LAST_ACTIVE_ADMIN", message: "The last active Admin cannot be demoted." }, 409);
    }
    const { error } = await admin.from("user_roles").update({ role }).eq("user_id", targetId);
    if (error) return json({ error: "ROLE_UPDATE_FAILED" }, 500);
    await audit(targetId, "role_changed", { from: current.role, to: role, username: target.username });
    return json({ updated: true, username: target.username, role });
  }

  if (body.action === "set_status") {
    const status = String(body.status || "");
    if (!["active", "disabled"].includes(status)) return json({ error: "INVALID_STATUS" }, 400);
    if (targetId === actorId && status === "disabled") return json({ error: "CANNOT_DISABLE_SELF" }, 409);
    const { data: currentRoleRow } = await admin.from("user_roles").select("role").eq("user_id", targetId).maybeSingle();
    const { data: currentAccount } = await admin.from("hub_user_accounts").select("status").eq("user_id", targetId).maybeSingle();
    const previousStatus = currentAccount?.status || "active";
    if (previousStatus === status) return json({ updated: true, username: target.username, status });
    if (status === "disabled" && currentRoleRow?.role === "admin" && await activeAdminCount() <= 1) {
      return json({ error: "LAST_ACTIVE_ADMIN", message: "The last active Admin account cannot be disabled." }, 409);
    }
    if (status === "disabled") {
      const { error: dbError } = await admin.from("hub_user_accounts").upsert({
        user_id: targetId, status: "disabled", updated_at: new Date().toISOString(), updated_by: actorId,
      });
      if (dbError) return json({ error: "ACCOUNT_STATUS_UPDATE_FAILED" }, 500);
      const { error: authError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
      if (authError) {
        await admin.from("hub_user_accounts").upsert({ user_id: targetId, status: previousStatus, updated_by: actorId });
        return json({ error: "AUTH_ACCOUNT_DISABLE_FAILED" }, 500);
      }
    } else {
      const { error: authError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: "none" });
      if (authError) return json({ error: "AUTH_ACCOUNT_ENABLE_FAILED" }, 500);
      const { error: dbError } = await admin.from("hub_user_accounts").upsert({
        user_id: targetId, status: "active", updated_at: new Date().toISOString(), updated_by: actorId,
      });
      if (dbError) {
        await admin.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
        return json({ error: "ACCOUNT_STATUS_UPDATE_FAILED" }, 500);
      }
    }
    await audit(targetId, status === "disabled" ? "account_disabled" : "account_enabled", { username: target.username });
    return json({ updated: true, username: target.username, status });
  }

  if (body.action === "reset_password") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!validPassword(password)) return json({ error: "PASSWORD_POLICY", message: "Use a password of 10–128 characters." }, 400);
    const { error } = await admin.auth.admin.updateUserById(targetId, { password });
    if (error) return json({ error: "PASSWORD_RESET_FAILED", message: error.message }, 500);
    await audit(targetId, "password_reset", { username: target.username });
    return json({ updated: true, username: target.username, password_reset: true });
  }

  return json({ error: "INVALID_ACTION" }, 400);
});
