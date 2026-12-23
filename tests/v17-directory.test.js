const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8813/V17/prototype/annuaire.html';
const SB = 'https://kpdyowuhxekajsbnormp.supabase.co';
const USER = '10000000-0000-4000-8000-000000000001';
const COMMUNITY = '20000000-0000-4000-8000-000000000001';
const OTHER = '20000000-0000-4000-8000-000000000002';
let failures = 0;
function check(label, ok, detail='') {
  console.log((ok ? 'OK   ' : 'ECHEC') + ' ' + label + (detail ? ' — ' + detail : ''));
  if (!ok) failures++;
}
(async () => {
  const browser = await chromium.launch({headless:true});
  const context = await browser.newContext();
  const page = await context.newPage();
  const calls = [];
  let refreshed = false;
  await context.route(SB + '/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    const auth = req.headers()['authorization'] || '';
    calls.push({path,search:url.search,method:req.method(),auth,body:req.postDataJSON?.()});
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      check('Connexion initiale sans ancien jeton Authorization', !auth);
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'access-1',refresh_token:'refresh-1',user:{id:USER,email:'registre@test.cd'}})});
    }
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      refreshed = true;
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'access-2',refresh_token:'refresh-2',user:{id:USER,email:'registre@test.cd'}})});
    }
    if (path === '/rest/v1/v17_user_roles') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{role_code:'community_registrar',active:true,valid_from:'2026-01-01T00:00:00Z',valid_until:null}])});
    if (path === '/rest/v1/v17_community_assignments') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{community_id:COMMUNITY,active:true,valid_from:'2026-01-01T00:00:00Z',valid_until:null}])});
    if (path === '/rest/v1/communities') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:COMMUNITY,name:'Source de vie'}])});
    if (path === '/rest/v1/v17_people' && req.method() === 'GET') {
      if (!refreshed) {
        return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({message:'JWT expired'})});
      }
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'person-1',first_name:'Déborah',last_name:'MUTOMBO',preferred_name:null,birth_date:null,record_status:'active',verification_status:'to_confirm'}])});
    }
    if (path === '/rest/v1/v17_people' && req.method() === 'POST') return route.fulfill({status:201,body:''});
    if (path.startsWith('/rest/v1/v17_people') && req.method() === 'PATCH') return route.fulfill({status:200,body:''});
    return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({message:'Route de test inconnue: '+path})});
  });
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(BASE);
  await page.fill('#email','registre@test.cd');
  await page.fill('#password','motdepasse-test');
  await page.locator('#loginForm button[type=submit]').click();
  await page.waitForSelector('#directoryPanel:not([hidden])');
  await page.waitForSelector('.op-person');
  check('Renouvellement transparent après expiration du jeton',refreshed);
  check('Accès limité à la communauté affectée',calls.some(c=>c.path==='/rest/v1/v17_people' && c.search.includes('community_id=eq.'+COMMUNITY)) && !calls.some(c=>c.search.includes('community_id=eq.'+OTHER)));
  check('Fiche existante affichée',await page.locator('.op-person strong').innerText()==='MUTOMBO Déborah');
  await page.locator('#addPerson').click();
  await page.fill('#lastName','KABONGO'); await page.fill('#firstName','Grâce');
  await page.locator('#personForm button[type=submit]').click();
  await page.waitForTimeout(100);
  check('Création de fiche avec identité du créateur',calls.some(c=>c.method==='POST' && c.body?.community_id===COMMUNITY && c.body?.created_by===USER));
  await page.locator('.op-person button', {hasText:'Ouvrir'}).click();
  page.once('dialog',d=>d.accept());
  await page.locator('#archivePerson').click();
  await page.waitForTimeout(50);
  check('Archivage par mise à jour du statut',calls.some(c=>c.method==='PATCH' && c.body?.record_status==='archived'));
  check('Aucune erreur JavaScript',errors.length===0,errors.join(' | '));
  await browser.close();
  console.log(failures ? failures+' contrôle(s) en échec.' : 'Tous les tests du parcours Annuaire V17 sont passés.');
  process.exit(failures ? 1 : 0);
})().catch(e=>{console.error(e);process.exit(1);});
