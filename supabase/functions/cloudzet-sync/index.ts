import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

function safePayload(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (Array.isArray(value)) return value.length <= 200 && value.every(v => safePayload(v, depth + 1));
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (/password|passphrase|card.?number|cvv|cvc|security.?code|secret|access.?token|refresh.?token/i.test(key)) return false;
      if (!safePayload(child, depth + 1)) return false;
    }
    return true;
  }
  if (typeof value === "string") return value.length <= 10000;
  return value === null || ["number", "boolean"].includes(typeof value);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return json({ error: "Sign-in required" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "Session invalid" }, 401);
  const userId = userData.user.id;
  const { data: role, error: roleError } = await admin
    .from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (roleError || role?.role !== "admin") return json({ error: "CloudZet sync is restricted to PLUM TV administrators" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  if (body?.action === "snapshot") {
    const [profilesResult, membershipsResult, plansResult, titlesResult, episodesResult] = await Promise.all([
      admin.from("plum_user_profiles").select("user_id,username,username_normalized").limit(1000),
      admin.from("plum_pay_memberships").select("id,user_id,plan_code,starts_at,expires_at,status,created_at").limit(1000),
      admin.from("plum_pay_plans").select("code,name,amount_cents,currency,duration_days,includes_downloads,includes_locked_catalogue").limit(100),
      admin.from("titles").select("id,title,category,release_year,is_published,updated_at").order("updated_at", { ascending: false }).limit(1000),
      admin.from("episodes").select("id,title_id,season,episode_number,name,description,source_type,created_at").order("created_at", { ascending: false }).limit(2000),
    ]);
    if (profilesResult.error || membershipsResult.error || plansResult.error || titlesResult.error || episodesResult.error) {
      return json({ error: "Could not read the PLUM TV administrator snapshot" }, 500);
    }
    // Supabase Auth listUsers is paginated; collect every page rather than silently stopping at 1,000.
    const users: any[] = [];
    for (let page = 1; page <= 100; page++) {
      const usersPage = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (usersPage.error) return json({ error: "Could not read PLUM TV accounts" }, 500);
      const batch = usersPage.data.users || [];
      users.push(...batch);
      if (batch.length < 1000) break;
    }
    const profiles = new Map<string, any>((profilesResult.data || []).map((p: any) => [p.user_id, p] as [string, any]));
    const plans = new Map<string, any>((plansResult.data || []).map((p: any) => [p.code, p] as [string, any]));
    const accounts = users.map((u: any) => {
      const p: any = profiles.get(u.id) || {};
      return { id: u.id, email: u.email || "", username: p.username || "", created_at: u.created_at || "", last_sign_in_at: u.last_sign_in_at || "" };
    });
    const emailById = new Map<string, string>(users.map((u: any) => [u.id, u.email || ""] as [string, string]));
    const subscriptions = (membershipsResult.data || []).map((m: any) => {
      const plan: any = plans.get(m.plan_code) || {};
      return { id: m.id, user_email: emailById.get(m.user_id) || "", plan_code: m.plan_code,
        plan_name: plan.name || m.plan_code, amount_cents: plan.amount_cents || 0, currency: plan.currency || "ZAR",
        starts_at: m.starts_at, expires_at: m.expires_at, status: m.status, created_at: m.created_at };
    });
    const content = (titlesResult.data || []).map((t: any) => ({
      id: t.id, title: t.title, category: t.category, release_year: t.release_year,
      is_published: t.is_published, updated_at: t.updated_at
    }));
    const episodes = (episodesResult.data || []).map((e: any) => ({
      id: e.id, title_id: e.title_id, season: e.season, episode_number: e.episode_number,
      name: e.name, description: e.description, source_type: e.source_type, created_at: e.created_at
    }));
    return json({ ok: true, generatedAt: new Date().toISOString(), content, episodes, accounts, subscriptions });
  }

  if (body?.action === "push") {
    const deviceId = String(body.deviceId || "");
    const events = body.events;
    if (!/^[A-Za-z0-9_-]{8,100}$/.test(deviceId) || !Array.isArray(events) || events.length > 100) {
      return json({ error: "Invalid device or event batch" }, 400);
    }
    const rows: Array<Record<string, unknown>> = [];
    for (const e of events) {
      if (!e || !/^[0-9a-f-]{36}$/i.test(String(e.eventId || "")) ||
          !["content","accounts","subscriptions","payment-references"].includes(e.collection) ||
          !/^[A-Za-z0-9_-]{1,100}$/.test(String(e.recordId || "")) ||
          !["upsert","delete"].includes(e.operation) ||
          !safePayload(e.payload ?? {}) ||
          new TextEncoder().encode(JSON.stringify(e.payload ?? {})).length > 50000) {
        return json({ error: "Invalid or sensitive event payload" }, 400);
      }
      rows.push({
        event_id: e.eventId, owner_id: userId, device_id: deviceId,
        collection: e.collection, record_id: e.recordId,
        operation: e.operation, payload: e.payload ?? {},
      });
    }
    if (rows.length) {
      const { error: eventError } = await admin.from("cloudzet_sync_events")
        .upsert(rows, { onConflict: "event_id", ignoreDuplicates: true });
      if (eventError) return json({ error: "Could not store sync batch" }, 500);

      // Keep a queryable current-state projection for the web dashboard.
      // The append-only event log remains the source for device-to-device sync.
      const records = rows.map((e: any) => ({
        owner_id: userId,
        collection: e.collection,
        record_id: e.record_id,
        device_id: deviceId,
        payload: e.operation === "delete" ? {} : e.payload,
        is_deleted: e.operation === "delete",
        last_event_id: e.event_id,
        updated_at: new Date().toISOString(),
      }));
      const { error: recordError } = await admin.from("cloudzet_records")
        .upsert(records, { onConflict: "owner_id,collection,record_id" });
      if (recordError) return json({ error: "Events were received but the dashboard projection could not be updated" }, 500);
    }
    return json({ ok: true, accepted: rows.map((x: any) => x.event_id) });
  }

  if (body?.action === "pull") {
    const c = body.cursor || {};
    const since = typeof c.createdAt === "string" ? c.createdAt : "1970-01-01T00:00:00.000Z";
    const eventId = typeof c.eventId === "string" && /^[0-9a-f-]{36}$/i.test(c.eventId)
      ? c.eventId : "00000000-0000-0000-0000-000000000000";
    const limit = Math.min(200, Math.max(1, Number(body.limit) || 100));
    if (Number.isNaN(Date.parse(since))) return json({ error: "Invalid sync cursor" }, 400);
    const filter = "created_at.gt." + since + ",and(created_at.eq." + since + ",event_id.gt." + eventId + ")";
    const { data, error } = await admin.from("cloudzet_sync_events")
      .select("event_id,device_id,collection,record_id,operation,payload,created_at")
      .eq("owner_id", userId).or(filter)
      .order("created_at", { ascending: true }).order("event_id", { ascending: true }).limit(limit);
    if (error) return json({ error: "Could not read sync events" }, 500);
    const last = data?.at(-1);
    return json({
      ok: true,
      events: data || [],
      nextCursor: last
        ? { createdAt: last.created_at, eventId: last.event_id }
        : { createdAt: since, eventId },
    });
  }
  return json({ error: "Unknown action" }, 400);
});
