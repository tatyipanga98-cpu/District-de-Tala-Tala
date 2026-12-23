import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES = new Set(["community_registrar", "district_reader", "commission_reporter", "technical_admin"]);
const encoder = new TextEncoder();

function cors(origin: string | null) {
  const allowed = (Deno.env.get("V17_ALLOWED_ORIGINS") ?? "").split(",").map(x => x.trim()).filter(Boolean);
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function reply(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405, headers);
  const origin = req.headers.get("Origin");
  if (origin && !headers["Access-Control-Allow-Origin"]) return reply({ error: "Origine non autorisée." }, 403, headers);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
  const bootstrapIds = new Set((Deno.env.get("V17_BOOTSTRAP_ADMIN_IDS") ?? "").split(",").map(x => x.trim()).filter(x => UUID.test(x)));
  if (!url || !anonKey || !serviceKey || bootstrapIds.size === 0) {
    return reply({ error: "Provisionnement V17 non configuré côté serveur." }, 503, headers);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Connexion requise." }, 401, headers);
  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ error: "Session invalide." }, 401, headers);
  if (!bootstrapIds.has(authData.user.id)) return reply({ error: "Provisionnement réservé aux administrateurs initiaux autorisés." }, 403, headers);

  let body: { action?: string; user_id?: string; role_code?: string; community_id?: string | null };
  try { body = await req.json(); } catch { return reply({ error: "Corps JSON invalide." }, 400, headers); }
  const action = body.action;
  const targetId = body.user_id ?? "";
  const role = body.role_code ?? "";
  const communityId = body.community_id ?? null;
  if (!["grant", "revoke"].includes(action ?? "") || !UUID.test(targetId) || !ROLES.has(role)) {
    return reply({ error: "Action, compte ou rôle invalide." }, 400, headers);
  }
  if ((role === "community_registrar" && (!communityId || !UUID.test(communityId))) ||
      (role !== "community_registrar" && communityId !== null)) {
    return reply({ error: "Une communauté est obligatoire uniquement pour un responsable de communauté." }, 400, headers);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
  if (targetError || !target.user) return reply({ error: "Compte cible introuvable." }, 404, headers);
  if (communityId) {
    const { data: community, error } = await admin.from("communities").select("id").eq("id", communityId).maybeSingle();
    if (error || !community) return reply({ error: "Communauté inconnue." }, 400, headers);
  }

  if (action === "grant") {
    const { data: existing, error: lookupError } = await admin.from("v17_user_roles")
      .select("id").eq("user_id", targetId).eq("role_code", role).eq("active", true).maybeSingle();
    if (lookupError) return reply({ error: "Vérification du mandat impossible." }, 500, headers);
    if (!existing) {
      const { error } = await admin.from("v17_user_roles").insert({ user_id: targetId, role_code: role, created_by: authData.user.id });
      if (error) return reply({ error: "Attribution du rôle refusée." }, 500, headers);
    }
    if (role === "community_registrar") {
      const { data: assignment, error: assignmentLookup } = await admin.from("v17_community_assignments")
        .select("id").eq("user_id", targetId).eq("community_id", communityId).eq("assignment_code", role).eq("active", true).maybeSingle();
      if (assignmentLookup) return reply({ error: "Vérification de l'affectation impossible." }, 500, headers);
      if (!assignment) {
        const { error } = await admin.from("v17_community_assignments").insert({
          user_id: targetId, community_id: communityId, assignment_code: role, created_by: authData.user.id,
        });
        if (error) {
          await admin.from("v17_user_roles").update({ active: false, valid_until: new Date().toISOString() })
            .eq("user_id", targetId).eq("role_code", role).eq("active", true);
          return reply({ error: "Affectation communautaire refusée ; attribution annulée." }, 500, headers);
        }
      }
    }
  } else {
    let q = admin.from("v17_user_roles").update({ active: false, valid_until: new Date().toISOString() })
      .eq("user_id", targetId).eq("role_code", role).eq("active", true);
    const { error } = await q;
    if (error) return reply({ error: "Révocation du rôle impossible." }, 500, headers);
    if (role === "community_registrar") {
      let aq = admin.from("v17_community_assignments").update({ active: false, valid_until: new Date().toISOString() })
        .eq("user_id", targetId).eq("assignment_code", role).eq("active", true);
      if (communityId) aq = aq.eq("community_id", communityId);
      const { error: assignmentError } = await aq;
      if (assignmentError) return reply({ error: "Rôle révoqué, mais l'affectation nécessite une vérification." }, 500, headers);
    }
  }

  const { error: auditError } = await admin.from("v17_audit_log").insert({
    actor_id: authData.user.id, action: action === "grant" ? "role_granted" : "role_revoked",
    target_user_id: targetId, role_code: role, community_id: communityId,
  });
  if (auditError) return reply({ error: "Action exécutée mais journal non écrit : intervention requise." }, 500, headers);
  return reply({ ok: true, action, user_id: targetId, role_code: role, community_id: communityId }, 200, headers);
});
