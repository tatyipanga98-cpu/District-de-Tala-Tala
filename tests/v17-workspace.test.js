const { chromium } = require('playwright');
const BASE='http://127.0.0.1:8813/V17/prototype/workspace.html';
const SB='https://kpdyowuhxekajsbnormp.supabase.co';
const USER='10000000-0000-4000-8000-000000000001';
const COMMUNITY='20000000-0000-4000-8000-000000000001';
let failures=0;
function check(label,ok,detail=''){console.log((ok?'OK   ':'ECHEC')+' '+label+(detail?' — '+detail:''));if(!ok)failures++;}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage(),calls=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route(SB+'/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  calls.push({path,method:req.method(),body:req.postDataJSON?.(),contentType:req.headers()['content-type']});
  if(path==='/auth/v1/token'){
   check('Authentification envoyée en JSON',String(req.headers()['content-type']||'').includes('application/json'));
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'access-1',refresh_token:'refresh-1',user:{id:USER,email:'registre@test.cd'}})});
  }
  if(path==='/rest/v1/v17_user_roles')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{role_code:'community_registrar',active:true,valid_from:'2026-01-01T00:00:00Z',valid_until:null}])});
  if(path==='/rest/v1/v17_community_assignments')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{community_id:COMMUNITY,assignment_code:'community_registrar',active:true,valid_from:'2026-01-01T00:00:00Z',valid_until:null}])});
  if(path==='/rest/v1/v17_commission_assignments')return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  if(path==='/rest/v1/v17_organization_assignments')return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  if(path==='/rest/v1/rpc/v17_list_communities')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:COMMUNITY,name:'Source de vie'}])});
  if(path.startsWith('/rest/v1/v17_people')||path.startsWith('/rest/v1/v17_families')||path.startsWith('/rest/v1/v17_family_members')||path.startsWith('/rest/v1/v17_activities')||path.startsWith('/rest/v1/v17_offerings')||path.startsWith('/rest/v1/v17_archive_documents'))return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({message:'Route de test inconnue: '+path})});
 });
 await page.goto(BASE);
 await page.fill('#loginEmail','registre@test.cd');await page.fill('#loginPassword','motdepasse-test');
 await page.locator('#loginForm button[type=submit]').click();
 await page.waitForSelector('#app:not([hidden])');
 check('Session ouverte après vérification des rôles',await page.locator('#userEmail').innerText()==='registre@test.cd');
 check('Retour vers les rapports V16 accessible',await page.locator('.nav-v16-link').getAttribute('href')==='/v16.html');
 const scopeText=await page.locator('#userScope').textContent();
  check('Périmètre communautaire affiché',String(scopeText||'').includes('Saisie communautaire'));
 check('Aucune statistique fictive : chiffres réels à zéro',await page.locator('.stat strong').allTextContents().then(x=>x.includes('0')), 'stats='+JSON.stringify(await page.locator('.stat strong').allTextContents())+' alert='+await page.locator('#pageAlert').textContent()+' calls='+calls.map(x=>x.path).join(','));
 check('Secrétariat non exposé à un compte communautaire',await page.locator('[data-tab=secretariat]').count()===0);
 check('Commissions non exposées sans affectation',await page.locator('[data-tab=commissions]').count()===0);
 await page.locator('[data-tab=directory]').evaluate(el=>el.click());await page.waitForTimeout(100);
 check('Répertoire chargé depuis Supabase',calls.some(c=>c.path==='/rest/v1/v17_people'&&c.method==='GET'), 'calls='+calls.map(x=>x.path).join(',')+' alert='+await page.locator('#pageAlert').textContent());
 await page.locator('[data-tab=families]').evaluate(el=>el.click());await page.waitForTimeout(100);
 check('Module familles chargé depuis les tables V17',calls.some(c=>c.path==='/rest/v1/v17_families'), 'calls='+calls.map(x=>x.path).join(',')+' alert='+await page.locator('#pageAlert').textContent());
 await page.locator('[data-tab=activities]').evaluate(el=>el.click());await page.waitForTimeout(100);
 check('Module activités chargé depuis la base V17',calls.some(c=>c.path==='/rest/v1/v17_activities'), 'calls='+calls.map(x=>x.path).join(',')+' alert='+await page.locator('#pageAlert').textContent());
 await page.locator('[data-tab=offerings]').evaluate(el=>el.click());await page.waitForTimeout(100);
 check('Module offrandes chargé depuis la base V17',calls.some(c=>c.path==='/rest/v1/v17_offerings'), 'calls='+calls.map(x=>x.path).join(',')+' alert='+await page.locator('#pageAlert').textContent());
 await page.locator('[data-tab=archives]').evaluate(el=>el.click());await page.waitForTimeout(100);
 check('Module archives chargé depuis le registre privé',calls.some(c=>c.path==='/rest/v1/v17_archive_documents'), 'calls='+calls.map(x=>x.path).join(',')+' alert='+await page.locator('#pageAlert').textContent());
 check('Aucune erreur JavaScript',errors.length===0,errors.join(' | '));
 await browser.close();
 console.log(failures?failures+' contrôle(s) en échec.':'Tous les contrôles navigateur de l’espace V17 sont passés.');
 process.exit(failures?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
