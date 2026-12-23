#!/usr/bin/env bash
# Tests HTTP V17 contre PostgREST local (même contrat que l'API Supabase : rôle anon/authenticated,
# JWT HS256 signés avec le secret de test). Base JETABLE uniquement : ne jamais pointer vers la production.
# Base à reconstruire avant chaque passage (stubs + migrations + seed) : les tests supposent un état initial.
# Prérequis : PostgreSQL local (port 5433), binaire postgrest 12.x, psql, node, curl.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../../.." && pwd)"
: "${PGBIN:=/usr/lib/postgresql/16/bin}"; : "${PGHOST:?PGHOST requis (socket de la base de test)}"; : "${POSTGREST:=postgrest}"
export PGPORT=5433 PGUSER=postgres PGDATABASE=v17api
SECRET="tests-locaux-v17-secret-de-plus-de-32-caracteres"
API=http://localhost:3000
tok(){ node -e "const c=require('crypto');const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const h=b({alg:'HS256',typ:'JWT'}),p=b({sub:process.argv[1],role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600});
  console.log(h+'.'+p+'.'+c.createHmac('sha256',process.argv[2]).update(h+'.'+p).digest('base64url'))" "$1" "${2:-$SECRET}"; }
RCA=$(tok 11111111-1111-1111-1111-111111111111); RCB=$(tok 22222222-2222-2222-2222-222222222222)
NOROLE=$(tok 33333333-3333-3333-3333-333333333333); ADMIN=$(tok 44444444-4444-4444-4444-444444444444)
FUTUR=$(tok 55555555-5555-5555-5555-555555555555); FAKE=$(tok 44444444-4444-4444-4444-444444444444 mauvais-secret-qui-ne-convient-pas-du-tout)
FAILS=0
check(){ # label attendu(code) attendu(motif dans le corps ou "") code corps
  local label="$1" want="$2" motif="$3" code="$4" body="$5"
  if [[ "$code" == "$want" ]] && { [[ -z "$motif" ]] || grep -qF -- "$motif" <<<"$body"; }; then echo "PASS $label [$code]"
  else echo "FAIL $label : attendu $want, obtenu $code :: ${body:0:160}"; FAILS=$((FAILS+1)); fi; }
req(){ local out; out=$(curl -s -w '\n%{http_code}' "$@"); REQ_CODE=$(tail -1 <<<"$out"); REQ_BODY=$(sed '$d' <<<"$out"); }

MK2=$(curl -s "$API/communities?slug=eq.makambo-2&select=id" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)[0].id))")

req "$API/v17_people"; check "H1 anonyme lit les fiches" 401 "permission denied" "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $RCA" "$API/v17_people?select=last_name"; check "H2 RC-A ne voit que A-Makambo" 200 'A-Makambo' "$REQ_CODE" "$REQ_BODY"; [[ "$REQ_BODY" != *B-Temps* ]] || { echo "FAIL H2b fuite B-Temps"; FAILS=$((FAILS+1)); }
req -H "Authorization: Bearer $NOROLE" "$API/v17_people?select=last_name"; check "H13 sans rôle : aucune fiche" 200 '[]' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $FAKE" "$API/v17_people"; check "H14 jeton falsifié rejeté" 401 "InvalidSignature" "$REQ_CODE" "$REQ_BODY"
req -X PATCH -H "Authorization: Bearer $RCA" -H "Content-Type: application/json" -H "Prefer: return=representation" -d '{"first_name":"Piraté"}' "$API/v17_people?last_name=eq.B-Temps"; check "H3 RC-A ne modifie pas Temps" 200 '[]' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $RCB" "$API/v17_people?select=first_name&last_name=eq.B-Temps"; check "H3b fiche de Temps intacte" 200 '"Test"' "$REQ_CODE" "$REQ_BODY"
req -X POST -H "Authorization: Bearer $RCA" -H "Content-Type: application/json" -d '{"user_id":"11111111-1111-1111-1111-111111111111","role_code":"technical_admin"}' "$API/v17_user_roles"; check "H4 RC-A ne s'attribue pas admin" 403 "permission denied" "$REQ_CODE" "$REQ_BODY"
req -X POST -H "Authorization: Bearer $FUTUR" -H "Content-Type: application/json" -d "{\"user_id\":\"55555555-5555-5555-5555-555555555555\",\"requested_role\":\"community_registrar\",\"community_id\":\"$MK2\",\"status\":\"approved\"}" "$API/v17_role_requests"; check "H5 auto-approbation par insertion refusée" 403 "permission denied" "$REQ_CODE" "$REQ_BODY"
req -X POST -H "Authorization: Bearer $FUTUR" -H "Content-Type: application/json" -H "Prefer: return=representation" -d "{\"user_id\":\"55555555-5555-5555-5555-555555555555\",\"requested_role\":\"community_registrar\",\"community_id\":\"$MK2\",\"justification\":\"Test\"}" "$API/v17_role_requests"; check "H6 demande valide acceptée" 201 '"pending"' "$REQ_CODE" "$REQ_BODY"
RID=$(curl -s -H "Authorization: Bearer $FUTUR" "$API/v17_role_requests?select=id&status=eq.pending" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)[0].id))")
req -X POST -H "Authorization: Bearer $FUTUR" -H "Content-Type: application/json" -d "{\"p_request_id\":\"$RID\",\"p_decision\":\"approved\"}" "$API/rpc/v17_decide_role_request"; check "H7 auto-validation via RPC refusée" 403 "admin required" "$REQ_CODE" "$REQ_BODY"
req -X POST -H "Authorization: Bearer $ADMIN" -H "Content-Type: application/json" -d "{\"p_request_id\":\"$RID\",\"p_decision\":\"approved\",\"p_note\":\"Validé (test)\"}" "$API/rpc/v17_decide_role_request"; check "H8 admin valide" 200 '"approved"' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $FUTUR" "$API/v17_community_assignments?select=assignment_code"; check "H9 nouveau RC a son mandat" 200 'community_registrar' "$REQ_CODE" "$REQ_BODY"
req -X POST -H "Authorization: Bearer $FUTUR" -H "Content-Type: application/json" -H "Prefer: return=representation" -d "{\"community_id\":\"$MK2\",\"first_name\":\"Test\",\"last_name\":\"C-Makambo2\",\"created_by\":\"55555555-5555-5555-5555-555555555555\"}" "$API/v17_people"; check "H11 nouveau RC crée une fiche à Makambo 2" 201 'C-Makambo2' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $RCA" "$API/v17_people?select=last_name"; check "H12 RC-A ne voit pas Makambo 2" 200 'A-Makambo' "$REQ_CODE" "$REQ_BODY"; [[ "$REQ_BODY" != *C-Makambo2* ]] || { echo "FAIL H12b fuite Makambo 2"; FAILS=$((FAILS+1)); }
req -H "Authorization: Bearer $ADMIN" "$API/v17_audit_log?select=action"; check "H10a admin lit le journal" 200 'role_request_approved' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $FUTUR" "$API/v17_audit_log?select=action"; check "H10b demandeur ne lit pas le journal" 200 '[]' "$REQ_CODE" "$REQ_BODY"
req -H "Authorization: Bearer $RCA" "$API/v17_role_requests?select=user_id"; check "H15 RC-A ne lit pas les demandes d'autrui" 200 '[]' "$REQ_CODE" "$REQ_BODY"
echo "--- échecs : $FAILS"; [[ $FAILS -eq 0 ]]
