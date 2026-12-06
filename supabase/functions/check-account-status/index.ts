import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://hunghoang8711.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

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
  const { data, error } = await caller.auth.getUser();
  if (error || !data.user) return json({ error: "INVALID_SESSION" }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: account, error: accountError } = await admin
    .from("hub_user_accounts").select("status").eq("user_id", data.user.id).maybeSingle();
  if (accountError) return json({ error: "ACCOUNT_STATUS_LOOKUP_FAILED" }, 500);
  if (account?.status === "disabled") return json({ error: "ACCOUNT_DISABLED" }, 403);

  const { data: role, error: roleError } = await admin
    .from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle();
  if (roleError) return json({ error: "ROLE_LOOKUP_FAILED" }, 500);
  if (!role?.role) return json({ error: "ROLE_NOT_ASSIGNED" }, 403);

  return json({ active: true, role: role.role });
});
