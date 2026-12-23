import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES=new Set(["community_registrar","district_reader","commission_reporter","technical_admin"]);
const HOST="spontaneous-shortbread-ba0f54.netlify.app";
function allowed(origin:string|null){if(!origin)return true;try{const u=new URL(origin);return (u.protocol==="https:"||u.hostname==="localhost")&&(u.hostname===HOST||u.hostname==="main--"+HOST||new RegExp("^(?:deploy-preview-[0-9]+|[a-z0-9-]+)--"+HOST.replaceAll(".","\\\\.")+"$").test(u.hostname)||u.hostname==="localhost");}catch{return false;}}
function cors(origin:string|null){const h:Record<string,string>={"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin"};if(origin&&allowed(origin))h["Access-Control-Allow-Origin"]=origin;return h;}
function reply(data:unknown,status:number,h:Record<string,string>){return new Response(JSON.stringify(data),{status,headers:{...h,"Content-Type":"application/json","Cache-Control":"no-store"}});}
const uuid=(x:unknown):x is string=>typeof x==="string"&&UUID.test(x);
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin"),h=cors(origin);
 if(req.method==="OPTIONS"){if(origin&&!allowed(origin))return reply({error:"Origine non autorisée."},403,h);return new Response(null,{status:204,headers:h});}
 if(req.method!=="POST")return reply({error:"Méthode non autorisée."},405,h);
 if(origin&&!allowed(origin))return reply({error:"Origine non autorisée."},403,h);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??Deno.env.get("SUPABASE_SECRET_KEY");
 if(!url||!anon||!service)return reply({error:"Provisionnement V17 non configuré côté serveur."},503,h);
 const auth=req.headers.get("Authorization")??"";if(!auth.startsWith("Bearer "))return reply({error:"Connexion requise."},401,h);
 const caller=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await caller.auth.getUser();if(userError||!userData.user)return reply({error:"Session invalide."},401,h);
 const {data:isAdmin,error:checkError}=await caller.rpc("v17_is_admin");if(checkError||isAdmin!==true)return reply({error:"Provisionnement réservé aux administrateurs techniques V17."},403,h);
 let b:Record<string,unknown>;try{const x=await req.json();if(!x||typeof x!=="object"||Array.isArray(x))throw 0;b=x as Record<string,unknown>;}catch{return reply({error:"Corps JSON invalide."},400,h);}
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),action=b.action;
 if(action==="list"){
  const [users,roles,assignments,communities,audit,commissions,commissionAssignments]=await Promise.all([
   db.auth.admin.listUsers({page:1,perPage:1000}),
   db.from("v17_user_roles").select("id,user_id,role_code,active,valid_from,valid_until,created_at,created_by").order("created_at",{ascending:false}),
   db.from("v17_community_assignments").select("id,user_id,community_id,assignment_code,active,valid_from,valid_until,created_at,created_by").order("created_at",{ascending:false}),
   db.from("communities").select("id,name").order("name"),
   db.from("v17_audit_log").select("id,actor_id,action,target_id,details,created_at").order("created_at",{ascending:false}).limit(100),
   db.from("v17_commissions").select("id,code,name,description,active,created_at").order("name"),
   db.from("v17_commission_assignments").select("id,commission_id,user_id,active,valid_from,valid_until,created_at").order("created_at",{ascending:false})
  ]);
  if(users.error||roles.error||assignments.error||communities.error||audit.error||commissions.error||commissionAssignments.error)return reply({error:"Lecture du registre administratif impossible. Vérifiez les migrations V17."},500,h);
  return reply({users:users.data.users.map(u=>({id:u.id,email:u.email??"",created_at:u.created_at,last_sign_in_at:u.last_sign_in_at})),roles:roles.data,assignments:assignments.data,communities:communities.data,audit:audit.data,commissions:commissions.data,commissionAssignments:commissionAssignments.data},200,h);
 }
 if(action==="commission_create"){
  const code=typeof b.code==="string"?b.code.trim().toUpperCase():"",name=typeof b.name==="string"?b.name.trim():"",description=typeof b.description==="string"?b.description.trim():null;
  if(!/^[A-Z0-9_-]{2,40}$/.test(code)||name.length<2||name.length>120||(description&&description.length>500))return reply({error:"Code, nom ou description invalide."},400,h);
  const {data,error}=await db.from("v17_commissions").insert({code,name,description,created_by:userData.user.id}).select("id,code,name").single();if(error)return reply({error:"Création impossible ; vérifiez que le code est unique."},400,h);return reply({ok:true,commission:data},200,h);
 }
 if(action==="commission_assign"||action==="commission_revoke"){
  const commission=b.commission_id,target=b.user_id;if(!uuid(commission)||!uuid(target))return reply({error:"Commission ou compte invalide."},400,h);
  if(action==="commission_assign"){const {error}=await db.from("v17_commission_assignments").upsert({commission_id:commission,user_id:target,created_by:userData.user.id,active:true,valid_from:new Date().toISOString(),valid_until:null},{onConflict:"commission_id,user_id"});if(error)return reply({error:"Affectation impossible."},400,h);}
  else{const {error}=await db.from("v17_commission_assignments").update({active:false,valid_until:new Date().toISOString()}).eq("commission_id",commission).eq("user_id",target).eq("active",true);if(error)return reply({error:"Retrait impossible."},400,h);}
  return reply({ok:true,action,commission_id:commission,user_id:target},200,h);
 }
 const target=b.user_id,role=b.role_code,community=b.community_id??null;
 if(!["grant","revoke"].includes(String(action))||!uuid(target)||typeof role!=="string"||!ROLES.has(role))return reply({error:"Action, compte ou rôle invalide."},400,h);
 if((role==="community_registrar"&&!uuid(community))||(role!=="community_registrar"&&community!==null))return reply({error:"Une communauté est obligatoire uniquement pour un responsable de communauté."},400,h);
 const {error}=await db.rpc("v17_apply_role_change",{p_action:action,p_actor_id:userData.user.id,p_target_user_id:target,p_role_code:role,p_community_id:community});
 if(error){const known=["Invalid action","Invalid role","Invalid community scope","Unknown actor or target user","Unknown community"],bad=known.some(x=>error.message.includes(x));return reply({error:bad?"Paramètres du mandat invalides.":"Modification impossible ; aucune modification partielle conservée."},bad?400:500,h);}
 return reply({ok:true,action,user_id:target,role_code:role,community_id:community},200,h);
});