(() => {
"use strict";
const cfg=window.TT_CONFIG||{},base=String(cfg.SUPABASE_URL||"").replace(/\/$/,""),key=cfg.SUPABASE_KEY||"";
const $=id=>document.getElementById(id),state={token:null,refresh:null,user:null,roles:[],assignments:[],commissionAssignments:[],organizationAssignments:[],organizationFunctions:[],communities:[],communityId:null,communityName:"",current:"dashboard",sessionSource:null,people:[],families:[],activities:[],offerings:[],secretariat:[],archives:[],stats:[]};
const sessionKey="tt_v17_workspace";
const roleNames={technical_admin:"Administrateur technique",district_reader:"Lecture agrégée du district",community_registrar:"Saisie communautaire",commission_reporter:"Rapporteur de commission"};
const moduleNames={dashboard:"Vue d’ensemble",directory:"Répertoire des fidèles",families:"Familles",activities:"Activités",offerings:"Offrandes",secretariat:"Secrétariat",archives:"Archives",commissions:"Commissions",admin:"Administration"};
let toastTimer;
function toast(text){$("toast").textContent=text;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3000);}
function message(id,text,bad=false){const n=$(id);if(n){n.textContent=text;n.classList.toggle("error",bad);}}
function active(x){const now=Date.now();return x.active&&new Date(x.valid_from)<=now&&(!x.valid_until||new Date(x.valid_until)>now);}
function qs(obj){return new URLSearchParams(obj).toString();}
async function api(path,opt={},session=true){
 if(!base||!key)throw new Error("Configuration Supabase absente.");
 const headers=new Headers(opt.headers||{});headers.set("apikey",key);
 if(session&&state.token)headers.set("Authorization","Bearer "+state.token);
 if(opt.body&&!(opt.body instanceof FormData)&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 let r=await fetch(base+path,{...opt,headers,cache:"no-store"});
 if(r.status===401&&session&&state.refresh){await refreshSession();headers.set("Authorization","Bearer "+state.token);r=await fetch(base+path,{...opt,headers,cache:"no-store"});}
 const raw=await r.text();let data=null;try{data=raw?JSON.parse(raw):null;}catch{data=raw;}
 if(!r.ok)throw new Error(data?.message||data?.msg||data?.error_description||data?.details||"Opération refusée ("+r.status+").");
 return data;
}
async function refreshSession(){const d=await api("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:state.refresh})},false);state.token=d.access_token;state.refresh=d.refresh_token;state.user=d.user;saveSession();}
function saveSession(){sessionStorage.setItem(sessionKey,JSON.stringify({access_token:state.token,refresh_token:state.refresh,user:state.user,session_source:state.sessionSource||"v17"}));}
async function signIn(email,password){
 const d=await api("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})},false);
 if(!d.access_token||!d.user?.id)throw new Error("Authentification incomplète.");
 state.token=d.access_token;state.refresh=d.refresh_token;state.user=d.user;state.sessionSource="v17";saveSession();
 await resolveAccess();
}
async function resolveAccess(){
 const uid=state.user.id;
 const [roles,assignments,commissionAssignments,communities,orgAssignments]=await Promise.all([
  api("/rest/v1/v17_user_roles?select=role_code,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&active=eq.true"),
  api("/rest/v1/v17_community_assignments?select=community_id,assignment_code,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&active=eq.true"),
  api("/rest/v1/v17_commission_assignments?select=commission_id,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&active=eq.true"),
  api("/rest/v1/rpc/v17_list_communities",{method:"POST",body:"{}"}),
  api("/rest/v1/v17_organization_assignments?select=function_code,community_id,commission_id,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(uid)+"&active=eq.true")
 ]);
 state.roles=(roles||[]).filter(active).map(x=>x.role_code);
 state.assignments=(assignments||[]).filter(active);
 state.commissionAssignments=(commissionAssignments||[]).filter(active);
 state.organizationAssignments=(orgAssignments||[]).filter(active);
 state.organizationFunctions=state.organizationAssignments.map(x=>x.function_code);
 state.communities=communities||[];
 if(!state.roles.length&&!state.organizationFunctions.length)throw new Error("Aucun mandat V17 actif n’est associé à ce compte.");
 const own=state.assignments.filter(x=>x.assignment_code==="community_registrar");
 const rc=state.organizationAssignments.filter(x=>x.function_code==="RC");
 if(canAdmin()){state.communityId=null;state.communityName="Périmètre district";}
 else if(own.length===1&&rc.length<=1&&(!rc.length||rc[0].community_id===own[0].community_id)){state.communityId=own[0].community_id;state.communityName=state.communities.find(c=>c.id===state.communityId)?.name||"Communauté affectée";}
 else if(!own.length&&rc.length===1){state.communityId=rc[0].community_id;state.communityName=state.communities.find(c=>c.id===state.communityId)?.name||"Communauté affectée";}
 else if(own.length>1||rc.length>1||(own.length===1&&rc.length===1&&rc[0].community_id!==own[0].community_id))throw new Error("Le périmètre communautaire est multiple ou contradictoire. L’administration doit le clarifier.");
 else {state.communityId=null;state.communityName="Périmètre district";}
 renderNavigation();
 $("loginScreen").hidden=true;$("app").hidden=false;
 $("userEmail").textContent=state.user.email||"Compte connecté";
 $("userInitials").textContent=(state.user.email||"TT").slice(0,2).toUpperCase();
 $("userScope").textContent=[...state.roles.map(r=>roleNames[r]||r),...state.organizationFunctions.map(x=>({RD:"Responsable de district",SRD:"Suppléant du responsable de district",CO:"Chargé d’organisation",RC:"Responsable de communauté",commission_responsible:"Responsable de commission"}[x]||x))].join(" · ");
 $("today").textContent=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 await navigate("dashboard");
}
function signOut(){state.token=null;state.refresh=null;state.user=null;state.sessionSource=null;state.roles=[];state.assignments=[];state.communityId=null;sessionStorage.removeItem(sessionKey);localStorage.removeItem("tt_session");$("app").hidden=true;$("loginScreen").hidden=false;$("loginPassword").value="";}
function canAdmin(){return state.roles.includes("technical_admin");}
function canAuthority(){return state.organizationFunctions.some(x=>["RD","SRD","CO"].includes(x));}
function canDistrict(){return canAdmin()||state.roles.includes("district_reader")||canAuthority();}
function canCommunity(){return state.roles.includes("community_registrar")||state.organizationFunctions.includes("RC");}
function canCommission(){return canAdmin()||state.roles.includes("commission_reporter")||state.organizationFunctions.includes("commission_responsible");}
function navItems(){
 const out=[["dashboard","⌂"]];
 if(canAdmin()||canCommunity())out.push(["directory","♙"],["families","⌂"]);
 if(canAdmin()||canCommunity()||canDistrict())out.push(["activities","▤"],["offerings","◇"],["archives","▣"]);
 if(canAdmin()||canAuthority())out.push(["secretariat","✉"]);
 if(canCommission()||state.roles.includes("district_reader"))out.push(["commissions","✳"]);
  if(canAdmin())out.push(["admin","⚙"]);
 return out;
}
function renderNavigation(){
 const nav=$("navigation");nav.replaceChildren();const list=document.createElement("div");list.className="nav-list";
 navItems().forEach(([id,icon])=>{const b=document.createElement("button");b.className="nav-item";b.dataset.tab=id;b.innerHTML='<span class="nav-icon">'+icon+'</span>';b.append(document.createTextNode(moduleNames[id]));b.addEventListener("click",()=>navigate(id));list.append(b);});const legacy=document.createElement("a");legacy.className="nav-item nav-v16-link";legacy.href="/v16.html";legacy.innerHTML='<span class="nav-icon">▤</span><span>Rapports V16</span>';list.append(legacy);nav.append(list);
}
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function panel(title,subtitle){const p=node("section","panel");const h=node("div","panel-head");const d=node("div");d.append(node("h2","",title));if(subtitle)d.append(node("p","sub",subtitle));h.append(d);p.append(h);return p;}
function table(headers,rows,empty="Aucun enregistrement pour le moment."){const wrap=node("div","table-wrap");if(!rows.length){wrap.append(node("div","empty",empty));return wrap;}const t=document.createElement("table"),thead=document.createElement("thead"),tr=document.createElement("tr");headers.forEach(h=>tr.append(node("th","",h)));thead.append(tr);t.append(thead);const body=document.createElement("tbody");rows.forEach(row=>{const r=document.createElement("tr");row.forEach(v=>r.append(node("td","",v??"—")));body.append(r);});t.append(body);wrap.append(t);return wrap;}
function statCard(label,value,caption){const c=node("article","stat");c.append(node("span","",label),node("strong","",String(value)),node("small","",caption));return c;}
function field(label,name,type="text",required=false,options=null){const l=node("label","field");l.append(node("span","",label));let input;if(options){input=document.createElement("select");options.forEach(o=>input.add(new Option(o.label,o.value)));}else{input=document.createElement(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;}input.name=name;input.id="f_"+name;if(required)input.required=true;l.append(input);return l;}
function actionButton(text,handler,cls="action"){const b=node("button",cls,text);b.type="button";b.addEventListener("click",handler);return b;}
function setPage(id,eyebrow,description){state.current=id;$("pageTitle").textContent=moduleNames[id];$("pageCrumb").textContent=moduleNames[id];$("pageEyebrow").textContent=eyebrow;$("pageDescription").textContent=description;$("pageAlert").hidden=true;$("content").replaceChildren();document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));}
async function navigate(id){
 if(!navItems().some(x=>x[0]===id))return;
 $("sidebar").classList.remove("open");
 try{
  if(id==="dashboard")await renderDashboard();
  else if(id==="directory")await renderDirectory();
  else if(id==="families")await renderFamilies();
  else if(id==="activities")await renderActivities();
  else if(id==="offerings")await renderOfferings();
  else if(id==="secretariat")await renderSecretariat();
  else if(id==="archives")await renderArchives();
  else if(id==="commissions"){window.location.href="./commission.html";return;}
   else if(id==="admin"){window.location.href="./admin.html";return;}
 }catch(e){$("pageAlert").hidden=false;$("pageAlert").textContent=e.message||"Impossible de charger ce module. Vérifiez les autorisations et le déploiement de son schéma."; }
}
async function renderDashboard(){
 setPage("dashboard","PILOTAGE · DONNÉES RÉELLES","Indicateurs calculés à partir des enregistrements accessibles à votre compte. Aucun chiffre de démonstration.");
 const c=$("content"),cards=node("div","grid");
 if(canDistrict()){
  const stats=await api("/rest/v1/rpc/v17_district_stats",{method:"POST",body:"{}"});
  state.stats=stats||[];
  const totals=state.stats.reduce((a,x)=>({active:a.active+Number(x.active_count||0),draft:a.draft+Number(x.draft_count||0),archived:a.archived+Number(x.archived_count||0)}),{active:0,draft:0,archived:0});
  cards.append(statCard("Communautés",state.stats.length,"Périmètre du district"),statCard("Fiches actives",totals.active,"Dossiers individuels actifs"),statCard("Brouillons",totals.draft,"À vérifier ou compléter"),statCard("Fiches archivées",totals.archived,"Archivage non destructif"));
  c.append(cards);
  const p=panel("Situation par communauté","Données agrégées uniquement. Les informations individuelles restent soumises à des autorisations distinctes.");
  p.append(table(["Communauté","Fiches actives","Brouillons","Archivées","Baptêmes d’eau"],state.stats.map(x=>[x.community_name,x.active_count,x.draft_count,x.archived_count,x.baptised_count])));
  c.append(p);
 }else if(canCommunity()){
  const cid=state.communityId;
  const [people,families,activities,offerings]=await Promise.all([
   api("/rest/v1/v17_people?select=id&community_id=eq."+cid+"&record_status=neq.archived"),
   api("/rest/v1/v17_families?select=id&community_id=eq."+cid+"&status=eq.active"),
   api("/rest/v1/v17_activities?select=id&community_id=eq."+cid),
   api("/rest/v1/v17_offerings?select=id&community_id=eq."+cid)
  ]);
  cards.append(statCard("Communauté",state.communityName,"Votre périmètre autorisé"),statCard("Fidèles",people.length,"Fiches visibles"),statCard("Familles",families.length,"Dossiers actifs"),statCard("Activités",activities.length,"Enregistrements accessibles"));
  c.append(cards);
  const p=panel("Votre espace communautaire","Les fiches et les opérations sont limitées à votre affectation.");
  p.append(table(["Module","Accès"],[["Répertoire","Consultation et mise à jour"],["Familles","Dossiers et liens déclarés"],["Activités","Planification communautaire"],["Offrandes","Saisie et suivi"],["Archives","Documents du périmètre"]]));
  c.append(p);
 }else{
  cards.append(statCard("Commissions",state.commissionAssignments.length,"Affectations actives"),statCard("Mandats",state.roles.length,"Droits techniques actifs"));
  c.append(cards);
  const p=panel("Espace de commission","Les rapports sont transmis directement aux autorités du district.");p.append(actionButton("Ouvrir les rapports des commissions",()=>window.location.href="./commission.html","primary"));c.append(p);
 }
 if(canAdmin()){const p=panel("Administration technique","Gestion des comptes et des permissions techniques. Les rôles ne constituent pas des nominations organisationnelles.");p.append(actionButton("Ouvrir la console d’administration",()=>window.location.href="./admin.html"));c.append(p);}
}
async function renderDirectory(){
 setPage("directory","RÉPERTOIRE DES FIDÈLES","Une fiche unique par fidèle, avec rattachement communautaire et historique des modifications.");
 const q="select=id,community_id,first_name,last_name,preferred_name,birth_date,phone,arrival_date,family_situation,record_status,verification_status,created_at";
 const filter=state.communityId?"&community_id=eq."+state.communityId:"";
 state.people=await api("/rest/v1/v17_people?"+q+filter+"&order=last_name.asc,first_name.asc");
 const p=panel("Fiches individuelles",state.communityId?state.communityName:"Vue consolidée autorisée");
 const bar=node("div","toolbar"),search=document.createElement("input");search.className="search";search.placeholder="Rechercher un nom…";search.type="search";bar.append(search);
 if(canCommunity()||canAdmin())bar.append(actionButton("＋ Nouvelle fiche",()=>personForm()));
 p.append(bar);
 const list=node("div","table-wrap");p.append(list);
 function draw(){const term=search.value.toLocaleLowerCase("fr");const rows=state.people.filter(x=>(x.first_name+" "+x.last_name+" "+(x.preferred_name||"")).toLocaleLowerCase("fr").includes(term));list.replaceChildren(table(["Nom complet","Communauté","Date de naissance","Téléphone","État","Vérification",""],rows.map(x=>{const comm=state.communities.find(c=>c.id===x.community_id)?.name||"—";return [[x.last_name,x.first_name].join(" "),comm,x.birth_date||"—",x.phone||"—",x.record_status,x.verification_status,"Ouvrir"]; })));list.querySelectorAll("tbody tr").forEach((tr,i)=>{const person=rows[i];const td=tr.lastElementChild;td.replaceChildren(actionButton("Ouvrir",()=>personForm(person)));});}
 search.addEventListener("input",draw);draw();$("content").append(p);
}
async function personForm(person=null){
 const c=$("content");const p=panel(person?"Modifier une fiche":"Créer une fiche","Les modifications sont limitées au périmètre de votre compte et journalisées.");
 const form=document.createElement("form");form.className="form-grid";
 const fLast=field("Nom","last_name","text",true),fFirst=field("Prénom / postnom","first_name","text",true),fPreferred=field("Nom d’usage","preferred_name"),fBirth=field("Date de naissance","birth_date","date"),fPhone=field("Téléphone","phone","tel"),fArrival=field("Date d’arrivée","arrival_date","date"),fFamily=field("Situation familiale déclarée","family_situation"),fStatus=field("État du dossier","record_status","",true,[{label:"Brouillon",value:"draft"},{label:"Actif",value:"active"}]),fVerification=field("Vérification","verification_status","",true,[{label:"À confirmer",value:"to_confirm"},{label:"Déclaré",value:"declared"},{label:"Partiellement vérifié",value:"partially_verified"},{label:"Vérifié",value:"verified"}]);
 [fLast,fFirst,fPreferred,fBirth,fPhone,fArrival,fFamily,fStatus,fVerification].forEach(x=>form.append(x));fLast.querySelector("input").maxLength=100;fFirst.querySelector("input").maxLength=100;fPreferred.querySelector("input").maxLength=100;fPhone.querySelector("input").maxLength=40;
 let fCommunity=null;if(canAdmin()){fCommunity=field("Communauté","community_id","",true,state.communities.map(x=>({label:x.name,value:x.id})));form.append(fCommunity);}
 const actions=node("div","form-actions");actions.append(actionButton("Annuler",()=>p.remove()));const save=node("button","primary","Enregistrer la fiche");save.type="submit";actions.append(save);form.append(actions);
 const vals={last_name:person?.last_name||"",first_name:person?.first_name||"",preferred_name:person?.preferred_name||"",birth_date:person?.birth_date||"",phone:person?.phone||"",arrival_date:person?.arrival_date||"",family_situation:person?.family_situation||"",record_status:person?.record_status||"draft",verification_status:person?.verification_status||"to_confirm"};
 Object.entries(vals).forEach(([k,v])=>{const el=form.elements.namedItem(k);if(el)el.value=v;});
 if(fCommunity){fCommunity.querySelector("select").value=person?.community_id||state.communities[0]?.id||"";fCommunity.querySelector("select").disabled=!!person;}
 form.addEventListener("submit",async e=>{e.preventDefault();const payload={};["last_name","first_name","preferred_name","birth_date","phone","arrival_date","family_situation","record_status","verification_status"].forEach(k=>{const v=form.elements.namedItem(k).value;payload[k]=v||null;});payload.last_name=payload.last_name?.trim();payload.first_name=payload.first_name?.trim();if(!payload.last_name||!payload.first_name)return;if(!person)payload.community_id=canAdmin()?form.elements.namedItem("community_id").value:state.communityId;
  try{if(person){payload.updated_by=state.user.id;await api("/rest/v1/v17_people?id=eq."+person.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});}else{payload.created_by=state.user.id;await api("/rest/v1/v17_people",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});}toast("Fiche enregistrée.");await renderDirectory();}catch(err){toast(err.message);}
 });
 if(person&&(canAdmin()||canCommunity())){const archive=actionButton(person.record_status==="archived"?"Fiche archivée":"Archiver",async()=>{if(!confirm("Archiver cette fiche sans supprimer son historique ?"))return;try{await api("/rest/v1/v17_people?id=eq."+person.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({record_status:"archived",updated_by:state.user.id})});toast("Fiche archivée.");await renderDirectory();}catch(e){toast(e.message);}},"action danger");actions.prepend(archive);}
 p.append(form);c.append(p);p.scrollIntoView({behavior:"smooth",block:"start"});
}
async function renderFamilies(){
 setPage("families","DOSSIERS FAMILIAUX","Liens déclarés entre parents, enfants, conjoints et responsables légaux. Aucun lien n’est déduit automatiquement.");
 const [families,members,people]=await Promise.all([
  api("/rest/v1/v17_families?select=id,community_id,family_label,notes,status,created_at&order=family_label.asc"),
  api("/rest/v1/v17_family_members?select=id,family_id,person_id,relationship_code,relationship_note,active,person:v17_people(id,first_name,last_name)&active=eq.true"),
  api("/rest/v1/v17_people?select=id,first_name,last_name,community_id,record_status&record_status=neq.archived")
 ]);
 state.families=families;const p=panel("Dossiers familiaux","Chaque lien est déclaré et vérifié avant enregistrement.");
 const bar=node("div","toolbar");if(canAdmin()||canCommunity())bar.append(actionButton("＋ Nouveau dossier familial",()=>familyForm(people)));p.append(bar);
 p.append(table(["Dossier","Communauté","Membres","État",""],families.map(f=>[f.family_label,state.communities.find(c=>c.id===f.community_id)?.name||"—",members.filter(m=>m.family_id===f.id).length,f.status,""])));
 p.querySelectorAll("tbody tr").forEach((tr,i)=>{const family=families[i],cell=tr.lastElementChild;cell.replaceChildren();if(canAdmin()||canCommunity()){cell.append(actionButton("Ajouter un membre",()=>addFamilyMember(family,people)));if(family.status==="active")cell.append(actionButton("Archiver",()=>archiveFamily(family),"action danger"));}});
 const mp=panel("Liens familiaux enregistrés","Les liens sont limités à une même communauté et conservés sans supposition.");
 mp.append(table(["Dossier","Fidèle","Lien déclaré","Note"],members.map(m=>[families.find(f=>f.id===m.family_id)?.family_label||"—",m.person?[m.person.last_name,m.person.first_name].join(" "):"—",m.relationship_code,m.relationship_note||"—"])));
 $("content").append(p,mp);
}
async function archiveFamily(family){if(!confirm("Archiver ce dossier familial sans supprimer les liens ni l’historique ?"))return;try{await api("/rest/v1/v17_families?id=eq."+family.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"archived"})});toast("Dossier familial archivé.");await renderFamilies();}catch(e){toast(e.message);}}
async function familyForm(people){
 const p=panel("Nouveau dossier familial","Sélectionnez une communauté et associez uniquement des fidèles déjà enregistrés.");
 const form=document.createElement("form");form.className="form-grid";
 const label=field("Intitulé du dossier","family_label","text",true),notes=field("Note administrative","notes","textarea");
 form.append(label,notes);
 let community=null;if(canAdmin()){community=field("Communauté","community_id","",true,state.communities.map(c=>({label:c.name,value:c.id})));form.append(community);}
 const actions=node("div","form-actions"),save=node("button","primary","Créer le dossier");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();const payload={family_label:form.elements.namedItem("family_label").value.trim(),notes:form.elements.namedItem("notes").value||null,community_id:canAdmin()?form.elements.namedItem("community_id").value:state.communityId,created_by:state.user.id};try{await api("/rest/v1/v17_families",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(payload)});toast("Dossier familial créé.");await renderFamilies();}catch(err){toast(err.message);}});
 p.append(form);$("content").append(p);
}
async function addFamilyMember(family,people){
 const choices=people.filter(p=>p.community_id===family.community_id);
 if(!choices.length){toast("Aucun fidèle actif dans cette communauté.");return;}
 const p=panel("Ajouter un membre · "+family.family_label,"Le lien familial est enregistré uniquement après sélection explicite.");
 const form=document.createElement("form");form.className="form-grid";
 const person=field("Fidèle","person_id","",true,choices.map(x=>({label:x.last_name+" "+x.first_name,value:x.id})));
 const relation=field("Lien déclaré","relationship_code","",true,[{label:"Parent",value:"parent"},{label:"Enfant",value:"child"},{label:"Conjoint(e)",value:"spouse"},{label:"Tuteur / responsable légal",value:"guardian"},{label:"Autre lien",value:"other"}]);
 const note=field("Précision facultative","relationship_note","textarea");form.append(person,relation,note);
 const actions=node("div","form-actions"),save=node("button","primary","Ajouter le lien");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();try{await api("/rest/v1/v17_family_members",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({family_id:family.id,person_id:form.elements.namedItem("person_id").value,relationship_code:form.elements.namedItem("relationship_code").value,relationship_note:form.elements.namedItem("relationship_note").value||null,created_by:state.user.id})});toast("Lien familial ajouté.");await renderFamilies();}catch(err){toast(err.message);}});
 p.append(form);$("content").append(p);p.scrollIntoView({behavior:"smooth",block:"start"});
}
async function renderActivities(){
 setPage("activities","CALENDRIER ET ACTIVITÉS","Planifier et suivre les activités du district et des communautés.");
 const filter=state.communityId?"&community_id=eq."+state.communityId:"";
 state.activities=await api("/rest/v1/v17_activities?select=id,community_id,title,activity_type,activity_date,start_time,end_time,location,status&order=activity_date.desc"+filter);
 const p=panel("Calendrier des activités","Les activités du district sont visibles aux comptes autorisés en lecture agrégée.");
 const bar=node("div","toolbar");if(canAdmin()||canCommunity())bar.append(actionButton("＋ Ajouter une activité",()=>activityForm()));p.append(bar);
 p.append(table(["Date","Activité","Type","Lieu","Communauté","État",""],state.activities.map(x=>[x.activity_date,x.title,x.activity_type,x.location||"—",state.communities.find(c=>c.id===x.community_id)?.name||"District",x.status,""])));
 p.querySelectorAll("tbody tr").forEach((tr,i)=>{const item=state.activities[i],cell=tr.lastElementChild;cell.replaceChildren();if((canAdmin()||canCommunity())&&item.status==="planned"){cell.append(actionButton("Marquer réalisée",()=>updateActivity(item,"completed")));cell.append(actionButton("Annuler",()=>updateActivity(item,"cancelled"),"action danger"));}});
 $("content").append(p);
}
async function updateActivity(item,status){try{await api("/rest/v1/v17_activities?id=eq."+item.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status})});toast("État de l’activité mis à jour.");await renderActivities();}catch(e){toast(e.message);}}
async function activityForm(){
 const p=panel("Nouvelle activité","Les activités sans communauté sont réservées à l’administration technique.");
 const form=document.createElement("form");form.className="form-grid";
 const title=field("Intitulé","title","text",true),type=field("Type d’activité","activity_type","text",true),date=field("Date","activity_date","date",true),start=field("Heure de début","start_time","time"),end=field("Heure de fin","end_time","time"),location=field("Lieu","location"),desc=field("Description","description","textarea"),status=field("État","status","",true,[{label:"Prévue",value:"planned"},{label:"Réalisée",value:"completed"},{label:"Annulée",value:"cancelled"}]);
 [title,type,date,start,end,location,desc,status].forEach(x=>form.append(x));
 if(canAdmin()){const comm=field("Communauté (laisser vide pour activité du district)","community_id","",false,[{label:"District",value:""},...state.communities.map(c=>({label:c.name,value:c.id}))]);form.append(comm);}
 const actions=node("div","form-actions"),save=node("button","primary","Enregistrer");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();const payload={title:form.elements.namedItem("title").value.trim(),activity_type:form.elements.namedItem("activity_type").value.trim(),activity_date:form.elements.namedItem("activity_date").value,start_time:form.elements.namedItem("start_time").value||null,end_time:form.elements.namedItem("end_time").value||null,location:form.elements.namedItem("location").value||null,description:form.elements.namedItem("description").value||null,status:form.elements.namedItem("status").value,community_id:canAdmin()?(form.elements.namedItem("community_id")?.value||null):state.communityId,created_by:state.user.id};try{await api("/rest/v1/v17_activities",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});toast("Activité enregistrée.");await renderActivities();}catch(err){toast(err.message);}});
 p.append(form);$("content").append(p);
}
async function renderOfferings(){
 setPage("offerings","SUIVI DES OFFRANDES","Suivi des offrandes uniquement. Les montants CDF et USD sont conservés séparément.");
 const filter=state.communityId?"&community_id=eq."+state.communityId:"";
 state.offerings=await api("/rest/v1/v17_offerings?select=id,community_id,offering_date,offering_type,amount_cdf,amount_usd,status&order=offering_date.desc"+filter);
 const p=panel("Registre des offrandes","Aucune dépense, dette ou opération de caisse générale n’est enregistrée ici.");
 const bar=node("div","toolbar");if(canAdmin()||canCommunity())bar.append(actionButton("＋ Enregistrer une offrande",()=>offeringForm()));p.append(bar);
 p.append(table(["Date","Communauté","Nature","Montant CDF","Montant USD","État",""],state.offerings.map(x=>[x.offering_date,state.communities.find(c=>c.id===x.community_id)?.name||"—",x.offering_type,Number(x.amount_cdf).toLocaleString("fr-FR"),Number(x.amount_usd).toLocaleString("en-US"),x.status,""])));
 p.querySelectorAll("tbody tr").forEach((tr,i)=>{const item=state.offerings[i],cell=tr.lastElementChild;cell.replaceChildren();if(item.status==="draft"&&(canAdmin()||canCommunity()))cell.append(actionButton("Soumettre",()=>updateOffering(item,"submitted")));if(item.status==="submitted"&&canAdmin())cell.append(actionButton("Valider",()=>updateOffering(item,"validated")));});
 $("content").append(p);
}
async function updateOffering(item,status){try{await api("/rest/v1/v17_offerings?id=eq."+item.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status})});toast(status==="validated"?"Offrande validée.":"Offrande soumise.");await renderOfferings();}catch(e){toast(e.message);}}
async function offeringForm(){
 const p=panel("Enregistrer une offrande","Saisissez un montant dans au moins une devise.");
 const form=document.createElement("form");form.className="form-grid";
 const date=field("Date","offering_date","date",true),type=field("Nature de l’offrande","offering_type","text",true),cdf=field("Montant en FC","amount_cdf","number"),usd=field("Montant en USD","amount_usd","number"),note=field("Note","note","textarea");
 [date,type,cdf,usd,note].forEach(x=>form.append(x));
 if(canAdmin()){const comm=field("Communauté","community_id","",true,state.communities.map(c=>({label:c.name,value:c.id})));form.append(comm);}
 const actions=node("div","form-actions"),save=node("button","primary","Enregistrer en brouillon");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();const c=Number(form.elements.namedItem("amount_cdf").value||0),u=Number(form.elements.namedItem("amount_usd").value||0);if(c<0||u<0||(!c&&!u)){toast("Indiquez un montant positif en CDF ou en USD.");return;}const payload={offering_date:form.elements.namedItem("offering_date").value,offering_type:form.elements.namedItem("offering_type").value.trim(),amount_cdf:c,amount_usd:u,note:form.elements.namedItem("note").value||null,community_id:canAdmin()?form.elements.namedItem("community_id").value:state.communityId,status:"draft",created_by:state.user.id};try{await api("/rest/v1/v17_offerings",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});toast("Offrande enregistrée.");await renderOfferings();}catch(err){toast(err.message);}});
 p.append(form);$("content").append(p);
}
async function renderSecretariat(){
 setPage("secretariat","SECRÉTARIAT","Registre des correspondances et suivi administratif. Accès réservé à l’administration V17.");
 state.secretariat=await api("/rest/v1/v17_secretariat_records?select=id,direction,reference_number,correspondence_date,correspondent,subject,category,status&order=correspondence_date.desc");
 const p=panel("Registre des correspondances","Enregistrer les courriers reçus et expédiés, puis suivre leur traitement.");
 const bar=node("div","toolbar");bar.append(actionButton("＋ Enregistrer un courrier",()=>secretariatForm()));p.append(bar);
 p.append(table(["Date","Référence","Sens","Correspondant","Objet","Catégorie","État",""],state.secretariat.map(x=>[x.correspondence_date,x.reference_number,x.direction==="incoming"?"Reçu":"Expédié",x.correspondent,x.subject,x.category,x.status,""])));
 p.querySelectorAll("tbody tr").forEach((tr,i)=>{const item=state.secretariat[i],cell=tr.lastElementChild;cell.replaceChildren();if(item.status==="received")cell.append(actionButton("Prendre en charge",()=>updateSecretariat(item,"in_progress")));if(item.status==="in_progress")cell.append(actionButton("Marquer répondu",()=>updateSecretariat(item,"answered")));if(item.status==="answered")cell.append(actionButton("Clôturer",()=>updateSecretariat(item,"closed")));});
 $("content").append(p);
}
async function updateSecretariat(item,status){try{await api("/rest/v1/v17_secretariat_records?id=eq."+item.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status})});toast("Suivi du courrier mis à jour.");await renderSecretariat();}catch(e){toast(e.message);}}
async function secretariatForm(){
 const p=panel("Nouvelle correspondance","Les dossiers du secrétariat sont réservés aux administrateurs techniques habilités.");
 const form=document.createElement("form");form.className="form-grid";
 const direction=field("Sens","direction","",true,[{label:"Courrier reçu",value:"incoming"},{label:"Courrier expédié",value:"outgoing"}]),ref=field("Référence","reference_number","text",true),date=field("Date","correspondence_date","date",true),correspondent=field("Correspondant / destinataire","correspondent","text",true),subject=field("Objet","subject","text",true),category=field("Catégorie","category","text",true),status=field("État","status","",true,[{label:"Reçu",value:"received"},{label:"En cours",value:"in_progress"},{label:"Répondu",value:"answered"},{label:"Clôturé",value:"closed"},{label:"Archivé",value:"archived"}]),summary=field("Résumé / annotation","summary","textarea");
 [direction,ref,date,correspondent,subject,category,status,summary].forEach(x=>form.append(x));
 const actions=node("div","form-actions"),save=node("button","primary","Enregistrer");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();const payload={direction:form.elements.namedItem("direction").value,reference_number:form.elements.namedItem("reference_number").value.trim(),correspondence_date:form.elements.namedItem("correspondence_date").value,correspondent:form.elements.namedItem("correspondent").value.trim(),subject:form.elements.namedItem("subject").value.trim(),category:form.elements.namedItem("category").value.trim(),status:form.elements.namedItem("status").value,summary:form.elements.namedItem("summary").value||null,created_by:state.user.id};try{await api("/rest/v1/v17_secretariat_records",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});toast("Correspondance enregistrée.");await renderSecretariat();}catch(err){toast(err.message);}});
 p.append(form);$("content").append(p);
}
async function renderArchives(){
 setPage("archives","DOCUMENTATION ET ARCHIVES","Documents conservés dans un stockage privé, avec accès limité au périmètre autorisé.");
 const filter=state.communityId?"&community_id=eq."+state.communityId:"";
 state.archives=await api("/rest/v1/v17_archive_documents?select=id,community_id,title,category,file_name,content_type,byte_size,storage_path,visibility,archived_at,created_at&archived_at=is.null&order=created_at.desc"+filter);
 const p=panel("Documents disponibles","Les fichiers sont conservés dans le bucket privé V17. Les liens de téléchargement sont temporaires.");
 const bar=node("div","toolbar");bar.append(node("span","sub",state.archives.length+" document(s) accessible(s)"));if(canAdmin()||canCommunity()||canAuthority())bar.append(actionButton("＋ Déposer un document",()=>archiveForm()));p.append(bar);
 const rows=state.archives.map(x=>[x.title,x.category,state.communities.find(c=>c.id===x.community_id)?.name||"District",x.file_name,(x.byte_size/1024).toFixed(0)+" Ko",x.visibility==="district"?"District":"Communauté","Télécharger"]);
 p.append(table(["Titre","Catégorie","Périmètre","Fichier","Taille","Visibilité",""],rows));
 p.querySelectorAll("tbody tr").forEach((tr,i)=>{const cell=tr.lastElementChild,doc=state.archives[i];cell.replaceChildren(actionButton("Télécharger",()=>downloadArchive(doc)));if(canAdmin()||(canAuthority()&&doc.visibility==="district"))cell.append(actionButton("Archiver",async()=>{if(!confirm("Archiver ce document ? Le fichier reste conservé dans le stockage privé."))return;try{await api("/rest/v1/v17_archive_documents?id=eq."+doc.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({archived_at:new Date().toISOString()})});toast("Document archivé.");await renderArchives();}catch(e){toast(e.message);}},"action danger"));});
 $("content").append(p);
}
async function archiveForm(){
 const p=panel("Déposer un document","PDF, images et documents bureautiques. Taille maximale : 20 Mo. Le stockage est privé.");
 const form=document.createElement("form");form.className="form-grid";
 const title=field("Titre du document","title","text",true),category=field("Catégorie","category","text",true),desc=field("Description","description","textarea"),file=field("Fichier","file","file",true),visibility=field("Visibilité","visibility","",true,[{label:"Communauté",value:"community"},{label:"District",value:"district"}]);
 file.querySelector("input").accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx";
 [title,category,desc,file].forEach(x=>form.append(x));
 if(canAdmin()){form.append(visibility);const comm=field("Communauté (vide pour district)","community_id","",false,[{label:"District",value:""},...state.communities.map(c=>({label:c.name,value:c.id}))]);form.append(comm);visibility.querySelector("select").addEventListener("change",()=>{comm.querySelector("select").required=visibility.querySelector("select").value==="community";});}
 const actions=node("div","form-actions"),save=node("button","primary","Téléverser le document");save.type="submit";actions.append(save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();const f=form.elements.namedItem("file").files[0];if(!f)return;if(f.size>20*1024*1024){toast("Le fichier dépasse 20 Mo.");return;}const allowed=["application/pdf","image/png","image/jpeg","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];if(!allowed.includes(f.type)){toast("Format non autorisé.");return;}
  const communityId=canAdmin()?(form.elements.namedItem("community_id")?.value||null):state.communityId;
  const vis=canAdmin()?(form.elements.namedItem("visibility")?.value||"community"):(canAuthority()?"district":"community");
  if(vis==="district"&&!(canAdmin()||canAuthority())){toast("Seule l’administration ou une autorité du district peut déposer un document de district.");return;}
  if(vis==="community"&&!communityId){toast("Sélectionnez une communauté.");return;}
  const id=crypto.randomUUID(),path=(vis==="district"?"district":communityId)+"/"+id+"/"+f.name;
  try{
   await api("/storage/v1/object/v17-archives/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":f.type,"x-upsert":"false"},body:f});
   const payload={id,community_id:vis==="district"?null:communityId,title:form.elements.namedItem("title").value.trim(),category:form.elements.namedItem("category").value.trim(),description:form.elements.namedItem("description").value||null,file_name:f.name,content_type:f.type,byte_size:f.size,storage_path:path,visibility:vis,created_by:state.user.id};
   await api("/rest/v1/v17_archive_documents",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});
   toast("Document archivé dans l’espace privé.");await renderArchives();
  }catch(err){toast("Téléversement non finalisé : "+err.message);}
 });
 p.append(form);$("content").append(p);
}
async function downloadArchive(doc){
 try{const r=await api("/storage/v1/object/sign/v17-archives/"+doc.storage_path.split("/").map(encodeURIComponent).join("/"),{method:"POST",body:JSON.stringify({expiresIn:300})});const url=base+(r.signedURL.startsWith("/")?r.signedURL:"/"+r.signedURL);const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";a.click();}catch(e){toast("Téléchargement refusé : "+e.message);}
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();message("loginMessage","Vérification de l’identité et des droits…");try{await signIn($("loginEmail").value.trim(),$("loginPassword").value);}catch(err){message("loginMessage",err.message,true);}});
$("signOut").addEventListener("click",signOut);
$("menuToggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
(async()=>{let saved=sessionStorage.getItem(sessionKey);try{let cached=saved?JSON.parse(saved):null;if(cached?.session_source==="v16"){const legacy=JSON.parse(localStorage.getItem("tt_session")||"null");if(legacy?.access_token&&legacy?.refresh_token&&legacy?.user?.id){state.token=legacy.access_token;state.refresh=legacy.refresh_token;state.user=legacy.user;state.sessionSource="v16";saveSession();saved=sessionStorage.getItem(sessionKey);}else{sessionStorage.removeItem(sessionKey);saved=null;}}else if(!saved){const legacy=JSON.parse(localStorage.getItem("tt_session")||"null");if(legacy?.access_token&&legacy?.refresh_token&&legacy?.user?.id){state.token=legacy.access_token;state.refresh=legacy.refresh_token;state.user=legacy.user;state.sessionSource="v16";saveSession();saved=sessionStorage.getItem(sessionKey);}}}catch(e){sessionStorage.removeItem(sessionKey);saved=null;}if(!saved)return;try{const s=JSON.parse(saved);state.token=s.access_token;state.refresh=s.refresh_token;state.user=s.user;state.sessionSource=s.session_source||"v17";await resolveAccess();}catch(e){signOut();message("loginMessage",e.message||"Session expirée. Veuillez vous reconnecter.",true);}})();
window.addEventListener("storage",e=>{if(e.key==="tt_session"&&!e.newValue)signOut();});
})();