(() => {
"use strict";
const cfg=window.TT_CONFIG||{},base=String(cfg.SUPABASE_URL||"").replace(/\/$/,""),key=cfg.SUPABASE_KEY||"", $=id=>document.getElementById(id);
const st={token:null,refresh:null,user:null,roles:[],organizationAssignments:[],isAdmin:false,isDistrict:false,canSubmit:false,commissions:[],reports:[],members:[],programs:[],activities:[],editing:null};
function say(id,t,bad=false){$(id).textContent=t;$(id).classList.toggle("error",bad);}
async function call(path,opt={},session=true){
 const h=new Headers(opt.headers||{});h.set("apikey",key);if(session&&st.token)h.set("Authorization","Bearer "+st.token);
 if(opt.body&&!(opt.body instanceof File)&&!h.has("Content-Type"))h.set("Content-Type","application/json");
 let r=await fetch(base+path,{...opt,headers:h,cache:"no-store"});
 if(r.status===401&&session&&st.refresh){const d=await fetch(base+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{"apikey":key,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:st.refresh})}).then(x=>x.json());if(d.access_token){st.token=d.access_token;st.refresh=d.refresh_token;st.user=d.user;h.set("Authorization","Bearer "+st.token);r=await fetch(base+path,{...opt,headers:h,cache:"no-store"});}}
 const raw=await r.text();let d=null;try{d=raw?JSON.parse(raw):null;}catch{d=raw;}if(!r.ok)throw new Error(d?.message||d?.msg||d?.details||"Opération refusée ("+r.status+").");return d;
}
function active(x){const now=Date.now();return x.active&&new Date(x.valid_from)<=now&&(!x.valid_until||new Date(x.valid_until)>now);}
async function activateSession(d){
 st.token=d.access_token;st.refresh=d.refresh_token;st.user=d.user;
 const [rows,org]=await Promise.all([
  call("/rest/v1/v17_user_roles?select=role_code,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(st.user.id)+"&active=eq.true"),
  call("/rest/v1/v17_organization_assignments?select=function_code,commission_id,active,valid_from,valid_until&user_id=eq."+encodeURIComponent(st.user.id)+"&active=eq.true")
 ]);
 st.roles=(rows||[]).filter(active).map(x=>x.role_code);
 st.organizationAssignments=(org||[]).filter(active);
 st.isAdmin=st.roles.includes("technical_admin");
 st.isDistrict=st.roles.includes("district_reader")||st.organizationAssignments.some(x=>["RD","SRD","CO"].includes(x.function_code));
 st.canSubmit=st.isAdmin||st.roles.includes("commission_reporter")||st.organizationAssignments.some(x=>x.function_code==="commission_responsible");
 if(!st.canSubmit&&!st.isDistrict)throw new Error("Aucun mandat actif ne permet de consulter ou transmettre les rapports des commissions.");
 await load();$("loginPanel").hidden=true;$("reportPanel").hidden=false;$("signOut").hidden=false;$("sessionLabel").textContent=st.user.email||"Compte connecté";
}
async function login(email,password){const d=await call("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})},false);await activateSession(d);}
(async()=>{try{const saved=JSON.parse(sessionStorage.getItem("tt_v17_workspace")||"null");if(saved?.access_token&&saved?.user?.id)await activateSession(saved);}catch(e){say("loginMessage",e.message||"Session non disponible. Reconnectez-vous.",true);}})();
async function load(){
 const [commissions,reports,members,programs,activities]=await Promise.all([
  call("/rest/v1/v17_commissions?select=id,code,name&active=eq.true&order=name"),
  call("/rest/v1/v17_commission_reports?select=id,commission_id,title,reporting_period_start,reporting_period_end,status,created_at,submitted_at,content,recipient_codes,created_by&order=created_at.desc"),
  call("/rest/v1/v17_commission_members?select=id,commission_id,user_id,member_function,active&active=eq.true"),
  call("/rest/v1/v17_commission_programs?select=id,commission_id,title,description,start_date,end_date,status,created_by&order=start_date.desc"),
  call("/rest/v1/v17_commission_activities?select=id,commission_id,program_id,title,activity_date,location,description,status,created_by&order=activity_date.desc")
 ]);
 st.commissions=commissions||[];st.reports=reports||[];st.members=members||[];st.programs=programs||[];st.activities=activities||[];render();
}
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function fillSelect(id,rows,label,includeBlank=false){const select=$(id);select.replaceChildren();if(includeBlank)select.add(new Option("Aucun programme associé",""));rows.forEach(x=>select.add(new Option(label(x),x.id)));}
function render(){
 fillSelect("reportCommission",st.commissions,x=>x.name);
 fillSelect("programCommission",st.commissions,x=>x.name);
 fillSelect("activityCommission",st.commissions,x=>x.name);
 const programsForActivity=st.programs;
 fillSelect("activityProgram",programsForActivity,x=>x.title,true);
 const cards=$("commissionCards");cards.replaceChildren();
 if(!st.commissions.length)cards.append(el("p","op-empty",st.isDistrict?"Aucune commission active.":"Aucune affectation de commission active pour ce compte."));
 st.commissions.forEach(c=>{const n=el("div","admin-line"),i=el("div","admin-line-info");i.append(el("strong","",c.name),el("small","",c.code));n.append(i,el("span","op-tag",st.isDistrict?"CONSULTATION DISTRICT":"AFFECTATION ACTIVE"));cards.append(n);});
 $("reportCount").textContent=st.reports.length;
 const members=$("membersList");members.replaceChildren();
 if(!st.members.length)members.append(el("p","op-empty","Aucun membre de commission renseigné."));
 st.members.forEach(m=>{const c=st.commissions.find(x=>x.id===m.commission_id),line=el("div","admin-line"),info=el("div","admin-line-info");info.append(el("strong","",m.user_id),el("small","",(c?.name||"Commission")+" · "+(m.member_function==="responsable"?"Responsable":"Membre")));line.append(info);members.append(line);});
 const programs=$("programsList");programs.replaceChildren();
 if(!st.programs.length)programs.append(el("p","op-empty","Aucun programme enregistré."));
 st.programs.forEach(p=>{const c=st.commissions.find(x=>x.id===p.commission_id),line=el("div","admin-line"),info=el("div","admin-line-info");info.append(el("strong","",p.title),el("small","",(c?.name||"Commission")+" · "+(p.start_date||"Date à préciser")+" → "+(p.end_date||"")+" · "+p.status));line.append(info);if(st.canSubmit){if(p.status==="planned")line.append(action("Démarrer",()=>updateProgram(p,"in_progress")));if(p.status==="in_progress")line.append(action("Terminer",()=>updateProgram(p,"completed")));}programs.append(line);});
 const activities=$("commissionActivitiesList");activities.replaceChildren();
 if(!st.activities.length)activities.append(el("p","op-empty","Aucune activité planifiée."));
 st.activities.forEach(a=>{const c=st.commissions.find(x=>x.id===a.commission_id),line=el("div","admin-line"),info=el("div","admin-line-info");info.append(el("strong","",a.title),el("small","",(c?.name||"Commission")+" · "+a.activity_date+" · "+(a.location||"Lieu à préciser")+" · "+a.status));line.append(info);if(st.canSubmit&&a.status==="planned")line.append(action("Marquer réalisée",()=>updateActivity(a,"completed")));activities.append(line);});
 const list=$("reportsList");list.replaceChildren();
 if(!st.reports.length)list.append(el("p","op-empty","Aucun rapport accessible pour le moment."));
 st.reports.forEach(r=>{const c=st.commissions.find(x=>x.id===r.commission_id),n=el("div","admin-line"),i=el("div","admin-line-info");i.append(el("strong","",r.title),el("small","",(c?.name||"Commission")+" · "+r.reporting_period_start+" — "+r.reporting_period_end+" · "+r.status+" · Destinataires : "+(r.recipient_codes||["RD","SRD","C.O"]).join(" / ")));n.append(i);if(st.canSubmit&&["draft","returned"].includes(r.status)&&(r.created_by===st.user.id||st.isAdmin)){n.append(action("Modifier",()=>open(r),"op-quiet"));}if(st.isDistrict&&r.status==="submitted"){n.append(action("Valider",()=>review(r,"validated"),"op-quiet"),action("Retourner",()=>review(r,"returned"),"op-danger"));}list.append(n);});
 $("newReport").hidden=!st.canSubmit;$("newProgram").hidden=!st.canSubmit;$("newCommissionActivity").hidden=!st.canSubmit;
 if(!st.canSubmit){$("reportForm").hidden=true;$("programForm").hidden=true;$("commissionActivityForm").hidden=true;}
}
function action(label,fn,cls="op-quiet"){const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
async function updateProgram(p,status){try{await call("/rest/v1/v17_commission_programs?id=eq."+encodeURIComponent(p.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status,updated_by:st.user.id})});await load();}catch(e){say("programMessage",e.message,true);}}
async function updateActivity(a,status){try{await call("/rest/v1/v17_commission_activities?id=eq."+encodeURIComponent(a.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status,updated_by:st.user.id})});await load();}catch(e){say("commissionActivityMessage",e.message,true);}}
async function review(report,status){const label=status==="validated"?"valider":"retourner pour correction";if(!confirm("Confirmer la décision : "+label+" ?"))return;try{await call("/rest/v1/v17_commission_reports?id=eq."+encodeURIComponent(report.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status,updated_by:st.user.id})});say("reportMessage",status==="validated"?"Rapport validé.":"Rapport retourné pour correction.");await load();}catch(e){say("reportMessage",e.message,true);}}
function open(r=null){st.editing=r?.id||null;$("reportForm").hidden=false;$("reportTitle").value=r?.title||"";$("reportCommission").value=r?.commission_id||st.commissions[0]?.id||"";$("periodStart").value=r?.reporting_period_start||"";$("periodEnd").value=r?.reporting_period_end||"";$("reportContent").value=r?.content||"";$("reportMessage").textContent="";$("reportForm").scrollIntoView({behavior:"smooth",block:"start"});}
async function save(status){const payload={commission_id:$("reportCommission").value,title:$("reportTitle").value.trim(),reporting_period_start:$("periodStart").value,reporting_period_end:$("periodEnd").value,content:$("reportContent").value.trim(),status,created_by:st.user.id,updated_by:st.user.id};if(!payload.commission_id||!payload.title||!payload.reporting_period_start||!payload.reporting_period_end||!payload.content){say("reportMessage","Complétez tous les champs avant l’enregistrement.",true);return;}if(payload.reporting_period_end<payload.reporting_period_start){say("reportMessage","La date de fin doit être postérieure ou égale à la date de début.",true);return;}try{if(st.editing){await call("/rest/v1/v17_commission_reports?id=eq."+encodeURIComponent(st.editing),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({...payload,created_by:undefined})});}else{await call("/rest/v1/v17_commission_reports",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});}say("reportMessage",status==="submitted"?"Rapport soumis. Il est désormais adressé aux autorités du district.":"Brouillon enregistré.");st.editing=null;await load();}catch(e){say("reportMessage",e.message,true);}}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();say("loginMessage","Vérification des accès…");try{await login($("email").value.trim(),$("password").value);}catch(err){say("loginMessage",err.message,true);}});
$("signOut").addEventListener("click",()=>{st.token=null;st.refresh=null;st.user=null;st.roles=[];st.organizationAssignments=[];st.commissions=[];st.reports=[];st.members=[];st.programs=[];st.activities=[];sessionStorage.removeItem("tt_v17_workspace");localStorage.removeItem("tt_session");$("reportPanel").hidden=true;$("loginPanel").hidden=false;$("signOut").hidden=true;});
$("newReport").addEventListener("click",()=>open());$("saveDraft").addEventListener("click",()=>save("draft"));$("submitReport").addEventListener("click",()=>save("submitted"));
$("newProgram").addEventListener("click",()=>{$("programForm").hidden=false;$("programForm").scrollIntoView({behavior:"smooth",block:"start"});});
$("cancelProgram").addEventListener("click",()=>{$("programForm").hidden=true;});
$("programForm").addEventListener("submit",async e=>{e.preventDefault();const payload={commission_id:$("programCommission").value,title:$("programTitle").value.trim(),description:$("programDescription").value||null,start_date:$("programStart").value||null,end_date:$("programEnd").value||null,status:$("programStatus").value,created_by:st.user.id};if(payload.end_date&&payload.start_date&&payload.end_date<payload.start_date){say("programMessage","La date de fin doit être postérieure ou égale à la date de début.",true);return;}try{await call("/rest/v1/v17_commission_programs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});$("programForm").reset();$("programForm").hidden=true;say("programMessage","Programme enregistré.");await load();}catch(e){say("programMessage",e.message,true);}});
$("newCommissionActivity").addEventListener("click",()=>{$("commissionActivityForm").hidden=false;$("commissionActivityForm").scrollIntoView({behavior:"smooth",block:"start"});});
$("cancelCommissionActivity").addEventListener("click",()=>{$("commissionActivityForm").hidden=true;});
$("activityCommission").addEventListener("change",()=>{const cid=$("activityCommission").value;fillSelect("activityProgram",st.programs.filter(p=>p.commission_id===cid),x=>x.title,true);});
$("commissionActivityForm").addEventListener("submit",async e=>{e.preventDefault();const payload={commission_id:$("activityCommission").value,program_id:$("activityProgram").value||null,title:$("commissionActivityTitle").value.trim(),activity_date:$("commissionActivityDate").value,location:$("commissionActivityLocation").value||null,description:$("commissionActivityDescription").value||null,status:$("commissionActivityStatus").value,created_by:st.user.id};try{await call("/rest/v1/v17_commission_activities",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(payload)});$("commissionActivityForm").reset();$("commissionActivityForm").hidden=true;say("commissionActivityMessage","Activité enregistrée.");await load();}catch(e){say("commissionActivityMessage",e.message,true);}});
})();