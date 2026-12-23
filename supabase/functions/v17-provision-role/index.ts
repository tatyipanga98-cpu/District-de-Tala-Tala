import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES = new Set(["community_registrar", "district_reader", "commission_reporter", "technical_admin"]);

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

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (action === "commission_create") {
    const code = typeof (body as Record<string, unknown>).code === "string" ? String((body as Record<string, unknown>).code).trim().toUpperCase() : "";
    const name = typeof (body as Record<string, unknown>).name === "string" ? String((body as Record<string, unknown>).name).trim() : "";
    const description = typeof (body as Record<string, unknown>).description === "string" ? String((body as Record<string, unknown>).description).trim() : null;
    if (!/^[A-Z0-9_-]{2,40}$/.test(code) || name.length < 2 || name.length > 120) return reply({ error: "Code ou nom de commission invalide." }, 400, headers);
    const { data, error } = await admin.from("v17_commissions").insert({ code, name, description, created_by: authData.user.id }).select("id,code,name").single();
    if (error) return reply({ error: "Création de la commission impossible ; vérifiez que son code est unique." }, 400, headers);
    return reply({ ok: true, commission: data }, 200, headers);
  }
  if (action === "commission_assign" || action === "commission_revoke") {
    const commissionId = typeof (body as Record<string, unknown>).commission_id === "string" ? String((body as Record<string, unknown>).commission_id) : "";
    if (!UUID.test(commissionId) || !UUID.test(targetId)) return reply({ error: "Commission ou compte invalide." }, 400, headers);
    if (action === "commission_assign") {
      const { error } = await admin.from("v17_commission_assignments").upsert({ commission_id: commissionId, user_id: targetId, created_by: authData.user.id, active: true, valid_from: new Date().toISOString(), valid_until: null }, { onConflict: "commission_id,user_id" });
      if (error) return reply({ error: "Affectation du rapporteur impossible." }, 400, headers);
    } else {
      const { error } = await admin.from("v17_commission_assignments").update({ active: false, valid_until: new Date().toISOString() }).eq("commission_id", commissionId).eq("user_id", targetId).eq("active", true);
      if (error) return reply({ error: "Retrait de l'affectation impossible." }, 400, headers);
    }
    return reply({ ok: true, action, commission_id: commissionId, user_id: targetId }, 200, headers);
  }

  if (action === "list") {
    const [usersResult, rolesResult, assignmentsResult, communitiesResult, auditResult, commissionsResult, commissionAssignmentsResult] = await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      admin.from("v17_user_roles").select("id,user_id,role_code,active,valid_from,valid_until,created_at,created_by").order("created_at", { ascending: false }),
      admin.from("v17_community_assignments").select("id,user_id,community_id,assignment_code,active,valid_from,valid_until,created_at,created_by").order("created_at", { ascending: false }),
      admin.from("communities").select("id,name").order("name"),
      admin.from("v17_audit_log").select("id,actor_id,action,target_user_id,role_code,community_id,created_at").order("created_at", { ascending: false }).limit(100),
      admin.from("v17_commissions").select("id,code,name,description,active,created_at").order("name"),
      admin.from("v17_commission_assignments").select("id,commission_id,user_id,active,valid_from,valid_until,created_at").order("created_at", { ascending: false }),
    ]);
    if (usersResult.error || rolesResult.error || assignmentsResult.error || communitiesResult.error || auditResult.error || commissionsResult.error || commissionAssignmentsResult.error) {
      return reply({ error: "Lecture du registre administratif impossible." }, 500, headers);
    }
    return reply({
      users: usersResult.data.users.map(user => ({ id: user.id, email: user.email ?? "", created_at: user.created_at, last_sign_in_at: user.last_sign_in_at })),
      roles: rolesResult.data,
      assignments: assignmentsResult.data,
      communities: communitiesResult.data,
      audit: auditResult.data,
      commissions: commissionsResult.data,
      commissionAssignments: commissionAssignmentsResult.data,
    }, 200, headers);
  }
  if (!["grant", "revoke"].includes(action ?? "") || !UUID.test(targetId) || !ROLES.has(role)) {
    return reply({ error: "Action, compte ou rôle invalide." }, 400, headers);
  }
  if ((role === "community_registrar" && (!communityId || !UUID.test(communityId))) ||
      (role !== "community_registrar" && communityId !== null)) {
    return reply({ error: "Une communauté est obligatoire uniquement pour un responsable de communauté." }, 400, headers);
  }

  const { error: changeError } = await admin.rpc("v17_apply_role_change", {
    p_action: action,
    p_actor_id: authData.user.id,
    p_target_user_id: targetId,
    p_role_code: role,
    p_community_id: communityId,
  });
  if (changeError) {
    const knownValidation = ["Invalid action", "Invalid role", "Invalid community scope", "Unknown actor or target user", "Unknown community"];
    const isValidation = knownValidation.some(message => changeError.message.includes(message));
    return reply({ error: isValidation ? "Les paramètres du mandat sont invalides." : "Modification du mandat impossible ; aucune modification partielle n'a été conservée." }, isValidation ? 400 : 500, headers);
  }
  return reply({ ok: true, action, user_id: targetId, role_code: role, community_id: communityId }, 200, headers);
});
