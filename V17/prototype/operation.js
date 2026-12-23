(() => {
  "use strict";
  const cfg = window.TT_CONFIG || {};
  const base = String(cfg.SUPABASE_URL || "").replace(/\/$/, "");
  const key = cfg.SUPABASE_KEY || "";
  const $ = id => document.getElementById(id);
  const state = { token: null, refresh: null, user: null, communityId: null, communityName: "", people: [], editing: null };
  const sessionKey = "tt_v17_session";
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function message(id, text, error=false) { const node=$(id); node.textContent=text; node.classList.toggle("error",error); }
  async function request(path, options={}, withSession=true) {
    if (!base || !key) throw new Error("Configuration Supabase publique absente.");
    const headers = new Headers(options.headers || {});
    headers.set("apikey", key);
    if (withSession && state.token) headers.set("Authorization", "Bearer "+state.token);
    if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type","application/json");
    let response = await fetch(base+path,{...options,headers,cache:"no-store"});
    if (response.status === 401 && withSession && state.refresh) {
      await refreshSession();
      headers.set("Authorization", "Bearer "+state.token);
      response = await fetch(base+path,{...options,headers,cache:"no-store"});
    }
    const raw = await response.text(); let data=null;
    try { data=raw ? JSON.parse(raw) : null; } catch { data=raw; }
    if (!response.ok) {
      throw new Error(data?.msg || data?.message || data?.error_description || data?.details || "Opération refusée ("+response.status+").");
    }
    return data;
  }
  async function login(email,password) {
    const data=await request("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})},false);
    if (!data?.access_token || !data?.user?.id) throw new Error("Réponse d’authentification incomplète.");
    state.token=data.access_token; state.refresh=data.refresh_token; state.user=data.user;
    sessionStorage.setItem(sessionKey,JSON.stringify({access_token:data.access_token,refresh_token:data.refresh_token,user:data.user}));
    try { await resolveAccess(); } catch (error) { signOut(); throw error; }
  }
  async function refreshSession() {
    if (!state.refresh) return;
    const data=await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:state.refresh})},false);
    state.token=data.access_token; state.refresh=data.refresh_token; state.user=data.user;
    sessionStorage.setItem(sessionKey,JSON.stringify({access_token:data.access_token,refresh_token:data.refresh_token,user:data.user}));
  }
  async function resolveAccess() {
    const uid=state.user.id;
    const roles=await request("/rest/v1/v17_user_roles?select=role_code,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&active=eq.true");
    const valid=roles.filter(r=>new Date(r.valid_from)<=new Date() && (!r.valid_until || new Date(r.valid_until)>new Date()));
    const registrar=valid.find(r=>r.role_code==="community_registrar");
    if (!registrar) throw new Error("Aucun accès technique actif de saisie communautaire n’est associé à ce compte.");
    const assignments=await request("/rest/v1/v17_community_assignments?select=community_id,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&assignment_code=eq.community_registrar&active=eq.true");
    const allowed=assignments.filter(a=>new Date(a.valid_from)<=new Date() && (!a.valid_until || new Date(a.valid_until)>new Date()));
    if (allowed.length!==1) throw new Error("Votre affectation technique à une communauté est absente ou ambiguë. Contactez l’administration.");
    state.communityId=allowed[0].community_id;
    const communities=await request("/rest/v1/communities?select=id,name&id=eq."+encodeURIComponent(state.communityId));
    state.communityName=communities?.[0]?.name || "Communauté affectée";
    $("loginPanel").hidden=true; $("directoryPanel").hidden=false; $("signOut").hidden=false;
    $("sessionLabel").textContent=state.user.email || "Compte connecté";
    $("communityCaption").textContent=state.communityName+" · périmètre technique de consultation et de saisie";
    await loadPeople();
  }
  function signOut(clear=true) {
    state.token=null;state.refresh=null;state.user=null;state.communityId=null;state.people=[];
    if(clear) sessionStorage.removeItem(sessionKey);
    $("directoryPanel").hidden=true;$("loginPanel").hidden=false;$("signOut").hidden=true;$("sessionLabel").textContent="Accès sécurisé";
    $("peopleList").replaceChildren();$("personForm").hidden=true;
  }
  async function loadPeople() {
    const rows=await request("/rest/v1/v17_people?select=id,first_name,last_name,preferred_name,birth_date,record_status,verification_status,created_at&community_id=eq."+encodeURIComponent(state.communityId)+"&record_status=neq.archived&order=last_name.asc,first_name.asc");
    state.people=Array.isArray(rows)?rows:[];
    renderPeople();
  }
  function renderPeople() {
    const query=$("searchPeople").value.trim().toLocaleLowerCase("fr");
    const rows=state.people.filter(p=>(p.first_name+" "+p.last_name+" "+(p.preferred_name||"")).toLocaleLowerCase("fr").includes(query));
    $("peopleCount").textContent=String(state.people.length);
    const list=$("peopleList");list.replaceChildren();
    if(!rows.length){const empty=document.createElement("div");empty.className="op-empty";empty.textContent=query?"Aucun résultat pour cette recherche.":"Aucune fiche active dans ce périmètre. Vous pouvez créer la première fiche.";list.append(empty);return;}
    rows.forEach(p=>{
      const card=document.createElement("article");card.className="op-person";
      const initials=(p.first_name?.[0]||"")+(p.last_name?.[0]||"");
      const avatar=document.createElement("span");avatar.className="op-avatar";avatar.textContent=initials.toLocaleUpperCase("fr");
      const info=document.createElement("div");info.className="op-person-info";
      const name=document.createElement("strong");name.textContent=[p.last_name,p.first_name].filter(Boolean).join(" ");
      const detail=document.createElement("small");detail.textContent=[p.preferred_name,p.birth_date?new Date(p.birth_date+"T00:00:00").toLocaleDateString("fr-FR"):null].filter(Boolean).join(" · ") || "Informations complémentaires non renseignées";
      info.append(name,detail);
      const status=document.createElement("span");status.className="op-tag";status.textContent=p.record_status==="active"?"ACTIF":"BROUILLON";
      const edit=document.createElement("button");edit.className="op-quiet";edit.type="button";edit.textContent="Ouvrir";edit.addEventListener("click",()=>openEditor(p));
      card.append(avatar,info,status,edit);list.append(card);
    });
  }
  function openEditor(p=null) {
    state.editing=p?.id||null;$("personId").value=p?.id||"";
    $("editorTitle").textContent=p?"Modifier la fiche":"Nouvelle fiche";
    $("lastName").value=p?.last_name||"";$("firstName").value=p?.first_name||"";
    $("preferredName").value=p?.preferred_name||"";$("birthDate").value=p?.birth_date||"";
    $("recordStatus").value=p?.record_status==="active"?"active":"draft";
    $("archivePerson").hidden=!p;$("personForm").hidden=false;$("editorMessage").textContent="";
    $("personForm").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function savePerson(event) {
    event.preventDefault();
    const payload={last_name:$("lastName").value.trim(),first_name:$("firstName").value.trim(),preferred_name:$("preferredName").value.trim()||null,birth_date:$("birthDate").value||null,record_status:$("recordStatus").value};
    if(!payload.last_name||!payload.first_name){message("editorMessage","Le nom et le prénom sont obligatoires.",true);return;}
    try{
      if(state.editing){
        payload.updated_by=state.user.id;
        await request("/rest/v1/v17_people?id=eq."+encodeURIComponent(state.editing)+"&community_id=eq."+encodeURIComponent(state.communityId),{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify(payload)});
      }else{
        payload.community_id=state.communityId;payload.created_by=state.user.id;
        await request("/rest/v1/v17_people",{method:"POST",headers:{"Prefer":"return=minimal"},body:JSON.stringify(payload)});
      }
      $("personForm").hidden=true;await loadPeople();message("directoryNotice","Fiche enregistrée.");
    }catch(e){message("editorMessage",e.message,true);}
  }
  async function archivePerson(){
    if(!state.editing||!confirm("Archiver cette fiche ? Elle ne sera plus affichée dans le répertoire actif."))return;
    try{await request("/rest/v1/v17_people?id=eq."+encodeURIComponent(state.editing)+"&community_id=eq."+encodeURIComponent(state.communityId),{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({record_status:"archived",updated_by:state.user.id})});$("personForm").hidden=true;await loadPeople();}
    catch(e){message("editorMessage",e.message,true);}
  }
  $("loginForm").addEventListener("submit",async e=>{e.preventDefault();message("loginMessage","Vérification des accès…");try{await login($("email").value.trim(),$("password").value);}catch(err){message("loginMessage",err.message,true);}});
  $("signOut").addEventListener("click",()=>signOut());$("addPerson").addEventListener("click",()=>openEditor());
  $("closeEditor").addEventListener("click",()=>$("personForm").hidden=true);
  $("personForm").addEventListener("submit",savePerson);$("archivePerson").addEventListener("click",archivePerson);
  $("searchPeople").addEventListener("input",renderPeople);
  (async()=>{const saved=sessionStorage.getItem(sessionKey);if(!saved)return;try{const s=JSON.parse(saved);state.token=s.access_token;state.refresh=s.refresh_token;state.user=s.user;try{await resolveAccess();}catch(firstError){if(!state.refresh)throw firstError;await refreshSession();await resolveAccess();}}catch(e){signOut();message("loginMessage",e.message||"Session expirée ou accès non disponible. Connectez-vous à nouveau.",true);}})();
})();