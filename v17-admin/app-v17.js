(() => {
  const cfg = window.V17_CONFIG;
  const KEY = 'v17_session';
  let session = JSON.parse(localStorage.getItem(KEY) || 'null');
  const ctx = { admin:false, reader:false, rc:false, myCommunityIds:[], communities:[], people:[], sacramentsByPerson:{} };
  const $ = (id) => document.getElementById(id);
  const SACRAMENTS = [
    ['saint_bapteme_eau', 'Saint-baptême d’eau'],
    ['saint_scelle', 'Saint-scellé'],
    ['sainte_cene', 'Sainte cène'],
  ];
  const LBL_STATUS = { draft:'Brouillon', active:'Actif', archived:'Archivé' };
  const LBL_VERIF = { declared:'Déclaré', partially_verified:'Partiellement vérifié', verified:'Vérifié', to_confirm:'À confirmer' };
  const LBL_FAMILY = { celibataire:'Célibataire', marie:'Marié(e)', veuf:'Veuf / veuve', separe:'Séparé(e)', autre:'Autre' };
  const LBL_ACTION = { 'v17_people:insert':'Fiche créée', 'v17_people:update':'Fiche modifiée', 'v17_person_sacraments:insert':'Étape enregistrée', 'v17_person_sacraments:update':'Étape modifiée' };

  const el = (tag, props = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined) continue;
      if (typeof v === 'function') n.addEventListener(k.replace(/^on/, ''), v);
      else if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    for (const kid of [].concat(kids)) if (kid) n.append(kid);
    return n;
  };
  const say = (id, text, cls = '') => { const n = $(id); n.textContent = text; n.className = 'msg ' + cls; };
  const fullName = (p) => [p.first_name, p.last_name].filter(Boolean).join(' ') + (p.preferred_name ? ' (« ' + p.preferred_name + ' »)' : '');
  const communityName = (id) => (ctx.communities.find((c) => c.id === id) || {}).name || 'Communauté inconnue';
  const fmtDate = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('fr-FR') : '—';

  function friendly(e) {
    const m = (e && (e.message || e.msg || e.error_description)) || '';
    if (/invalid login|invalid_grant|invalid_credentials/i.test(m)) return 'Adresse ou mot de passe incorrect.';
    if (/JWT expired|jwt expired|PGRST301/i.test(m)) return 'Votre session a expiré. Reconnectez-vous.';
    if (/42501|permission denied|row-level|V17 .*required|V17 access denied/i.test(m)) return 'Action non autorisée avec votre rôle.';
    if (/23514|check constraint/i.test(m)) return 'Une valeur saisie n’est pas acceptée. Vérifiez le formulaire.';
    if (/23505|duplicate key/i.test(m)) return 'Cette étape est déjà enregistrée pour cette fiche.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau.';
    return m || 'Erreur inattendue.';
  }

  async function api(path, opts = {}) {
    const headers = { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (session) headers.Authorization = 'Bearer ' + session.access_token;
    const res = await fetch(cfg.SUPABASE_URL + path, { ...opts, headers });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw Object.assign(new Error((body && (body.message || body.msg)) || ('HTTP ' + res.status)), { body, status: res.status });
    return body;
  }
  const rpc = (name, body = {}) => api('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(body) });

  async function login(email, password) {
    const res = await fetch(cfg.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new Error(body.error_description || body.msg || 'invalid login');
    session = body;
    localStorage.setItem(KEY, JSON.stringify(session));
  }

  function logout() {
    localStorage.removeItem(KEY);
    session = null;
    ctx.admin = ctx.reader = ctx.rc = false;
    ctx.myCommunityIds = []; ctx.communities = []; ctx.people = [];
    location.hash = '';
    render();
  }

  async function loadContext() {
    const roles = await api('/rest/v1/v17_user_roles?select=role_code&active=eq.true');
    const asg = await api('/rest/v1/v17_community_assignments?select=community_id&active=eq.true');
    ctx.admin = roles.some((r) => r.role_code === 'technical_admin');
    ctx.reader = roles.some((r) => r.role_code === 'district_reader');
    ctx.rc = roles.some((r) => r.role_code === 'community_registrar') && asg.length > 0;
    ctx.myCommunityIds = asg.map((a) => a.community_id);
    ctx.communities = await rpc('v17_list_communities');
  }

  function show(view) {
    for (const v of ['tableau','fideles','communautes']) $('view-' + v).classList.toggle('hidden', v !== view);
    document.querySelectorAll('nav a[data-view]').forEach((a) => {
      if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // ---------- Tableau de bord ----------
  async function renderDashboard() {
    const dash = $('dash');
    dash.className = 'loading'; dash.textContent = 'Chargement…';
    if (ctx.admin || ctx.reader) {
      $('dash-sub').textContent = 'Vue consolidée du District. Chiffres agrégés, sans données nominatives.';
      const rows = await rpc('v17_district_stats');
      const tot = rows.reduce((a, r) => ({ act: a.act + r.active_count, dr: a.dr + r.draft_count, ar: a.ar + r.archived_count, bp: a.bp + r.baptised_count }), { act:0, dr:0, ar:0, bp:0 });
      dash.className = '';
      dash.replaceChildren(
        el('div', { class:'kpis' }, [
          kpi(tot.act, 'Fiches actives'), kpi(tot.dr, 'Brouillons à compléter'),
          kpi(tot.bp, 'Baptême d’eau renseigné'), kpi(rows.length, 'Communautés'),
        ]),
        el('div', { class:'card', style:'padding:0;overflow-x:auto' }, [
          el('table', {}, [
            el('thead', {}, [el('tr', {}, [el('th', {text:'Communauté'}), el('th', {class:'num', text:'Actives'}), el('th', {class:'num', text:'Brouillons'}), el('th', {class:'num', text:'Archivées'}), el('th', {class:'num', text:'Baptisées'})])]),
            el('tbody', {}, rows.map((r) => el('tr', {}, [
              el('td', {text:r.community_name}), el('td', {class:'num', text:String(r.active_count)}),
              el('td', {class:'num', text:String(r.draft_count)}), el('td', {class:'num', text:String(r.archived_count)}),
              el('td', {class:'num', text:String(r.baptised_count)}),
            ]))),
          ]),
        ]),
        el('p', { class:'muted', text: tot.act + tot.dr + tot.ar === 0 ? 'Aucune fiche n’est encore enregistrée dans V17. Les effectifs apparaîtront au fur et à mesure de la saisie par les responsables de communauté.' : '' }),
      );
    } else if (ctx.rc) {
      const mine = ctx.communities.filter((c) => ctx.myCommunityIds.includes(c.id));
      $('dash-sub').textContent = 'Votre communauté : ' + mine.map((c) => c.name).join(', ') + '.';
      const people = await api('/rest/v1/v17_people?select=id,record_status');
      const bap = await api('/rest/v1/v17_person_sacraments?select=person_id&sacrament=eq.saint_bapteme_eau');
      const c = (s) => people.filter((p) => p.record_status === s).length;
      dash.className = '';
      dash.replaceChildren(
        el('div', { class:'kpis' }, [
          kpi(c('active'), 'Fiches actives'), kpi(c('draft'), 'Brouillons à compléter'),
          kpi(c('archived'), 'Fiches archivées'), kpi(bap.length, 'Baptême d’eau renseigné'),
        ]),
        el('p', { class:'muted', text: people.length === 0 ? 'Aucune fiche enregistrée pour votre communauté pour le moment. Commencez par la rubrique Fidèles.' : '' }),
      );
    } else {
      $('dash-sub').textContent = 'Aucun rôle opérationnel actif sur ce compte.';
      dash.className = '';
      dash.replaceChildren(el('p', { class:'notice', text:'Votre compte n’a pas encore de rôle actif. Faites une demande depuis « Mon compte », puis attendez la validation de l’administrateur.' }));
    }
  }
  const kpi = (n, label) => el('div', { class:'kpi' }, [el('b', { text:String(n) }), el('span', { text:label })]);

  // ---------- Fidèles ----------
  async function loadPeople() {
    ctx.people = await api('/rest/v1/v17_people?select=id,first_name,last_name,preferred_name,community_id,record_status,verification_status,birth_date&order=last_name.asc,first_name.asc');
    renderPeople();
  }

  function renderPeople() {
    const q = $('q').value.trim().toLowerCase();
    const st = $('f-status').value;
    const rows = ctx.people.filter((p) =>
      (!st || p.record_status === st) &&
      (!q || (p.first_name + ' ' + p.last_name + ' ' + (p.preferred_name || '')).toLowerCase().includes(q)));
    const body = $('people-body');
    body.replaceChildren();
    if (rows.length === 0) {
      const msg = ctx.people.length === 0
        ? (ctx.rc ? 'Aucune fiche pour le moment.' : 'Aucune fiche visible avec votre rôle.')
        : 'Aucune fiche ne correspond à la recherche.';
      body.append(el('tr', {}, [el('td', { colspan:'4', class:'muted', text: msg })]));
      return;
    }
    for (const p of rows) {
      const tr = el('tr', { class:'click', tabindex:'0', 'data-id': p.id }, [
        el('td', { text: fullName(p) }),
        el('td', { text: communityName(p.community_id) }),
        el('td', {}, [el('span', { class:'pill ' + p.record_status, text: LBL_STATUS[p.record_status] || p.record_status })]),
        el('td', { text: LBL_VERIF[p.verification_status] || p.verification_status }),
      ]);
      tr.addEventListener('click', () => { location.hash = 'fiche/' + p.id; });
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = 'fiche/' + p.id; });
      body.append(tr);
    }
  }

  function showListPart() {
    $('list-part').classList.remove('hidden');
    $('detail-part').classList.add('hidden');
    $('form-part').classList.add('hidden');
  }

  async function renderDetail(id) {
    showListPart(); // mise en page de base
    $('list-part').classList.add('hidden');
    $('detail-part').classList.remove('hidden');
    const box = $('detail');
    box.replaceChildren(el('p', { class:'loading', text:'Chargement de la fiche…' }));
    try {
      const [rows, sacs] = await Promise.all([
        api('/rest/v1/v17_people?select=*&id=eq.' + id),
        api('/rest/v1/v17_person_sacraments?select=*&person_id=eq.' + id),
      ]);
      const p = rows[0];
      if (!p) { box.replaceChildren(el('p', { class:'err', text:'Fiche introuvable ou non autorisée.' })); return; }
      const bySac = Object.fromEntries(sacs.map((s) => [s.sacrament, s]));
      const canEdit = p.record_status !== 'archived';
      box.replaceChildren(
        el('h2', { text: fullName(p) }),
        el('p', { class:'muted', text: communityName(p.community_id) + ' · ' + (LBL_STATUS[p.record_status] || '') }),
        el('div', { class:'grid2' }, [
          dl('Date de naissance', fmtDate(p.birth_date)),
          dl('Téléphone', p.phone || 'Non renseigné'),
          dl('Date d’arrivée', fmtDate(p.arrival_date)),
          dl('Situation familiale', LBL_FAMILY[p.family_situation] || 'Non renseignée'),
          dl('Vérification', LBL_VERIF[p.verification_status] || p.verification_status),
        ]),
        el('h2', { style:'margin-top:20px', text:'Historique religieux' }),
        el('table', {}, [
          el('thead', {}, [el('tr', {}, [el('th', { text:'Étape' }), el('th', { text:'Date' }), el('th', { text:'Vérification' })])]),
          el('tbody', {}, SACRAMENTS.map(([code, label]) => {
            const s = bySac[code];
            return el('tr', {}, [
              el('td', { text: label }),
              el('td', { text: s ? fmtDate(s.event_date) : 'Non renseignée (inconnu)' }),
              el('td', { text: s ? (LBL_VERIF[s.verification_status] || '') : '—' }),
            ]);
          })),
        ]),
        el('div', {}, [
          canEdit ? el('button', { class:'primary', type:'button', text:'Modifier', onclick: () => { location.hash = 'modifier/' + id; } }) : null,
          el('button', { type:'button', text:'Voir l’historique des modifications', onclick: () => showHistory(id) }),
          canEdit ? el('button', { class:'danger', type:'button', text:'Archiver la fiche', onclick: () => archivePerson(p) }) : null,
        ]),
        el('div', { id:'hist', class:'muted' }),
      );
    } catch (e) {
      box.replaceChildren(el('p', { class:'err', text: friendly(e) }));
    }
  }
  const dl = (k, v) => el('div', { style:'margin:8px 0' }, [el('div', { class:'muted', text:k }), el('div', { text:v })]);

  async function showHistory(id) {
    const h = $('hist');
    h.textContent = 'Chargement de l’historique…';
    try {
      const rows = await rpc('v17_person_history', { p_person: id });
      if (rows.length === 0) { h.textContent = 'Aucune modification enregistrée.'; return; }
      h.replaceChildren(el('ul', {}, rows.map((r) => el('li', { text: (LBL_ACTION[r.action] || r.action) + ' · ' + new Date(r.created_at).toLocaleString('fr-FR') }))));
    } catch (e) { h.className = 'err'; h.textContent = friendly(e); }
  }

  async function archivePerson(p) {
    if (!confirm('Archiver la fiche de ' + fullName(p) + ' ? Elle restera consultable dans l’historique, mais ne sera plus active.')) return;
    try {
      await api('/rest/v1/v17_people?id=eq.' + p.id, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body: JSON.stringify({ record_status:'archived' }) });
      await loadPeople();
      location.hash = 'fideles';
    } catch (e) { alert(friendly(e)); }
  }

  function fillCommunitySelect(selectId, onlyMine) {
    const sel = $(selectId);
    const list = onlyMine ? ctx.communities.filter((c) => ctx.myCommunityIds.includes(c.id)) : ctx.communities;
    sel.replaceChildren(...list.map((c) => el('option', { value: c.id, text: c.name })));
  }

  async function openForm(id) {
    $('list-part').classList.add('hidden');
    $('detail-part').classList.add('hidden');
    $('form-part').classList.remove('hidden');
    $('person-form').reset();
    say('form-msg', '');
    $('person-form').dataset.id = id || '';
    fillCommunitySelect('f-community', ctx.rc);
    $('f-community').disabled = !!id;
    $('form-title').textContent = id ? 'Modifier la fiche' : 'Nouvelle fiche';
    const sacBox = $('sacrament-fields');
    sacBox.replaceChildren();
    let existing = {};
    if (id) {
      const [p] = await api('/rest/v1/v17_people?select=*&id=eq.' + id);
      const sacs = await api('/rest/v1/v17_person_sacraments?select=*&person_id=eq.' + id);
      existing = Object.fromEntries(sacs.map((s) => [s.sacrament, s]));
      $('f-first').value = p.first_name; $('f-last').value = p.last_name;
      $('f-pref').value = p.preferred_name || ''; $('f-birth').value = p.birth_date || '';
      $('f-phone').value = p.phone || ''; $('f-arrival').value = p.arrival_date || '';
      $('f-community').value = p.community_id; $('f-family').value = p.family_situation || '';
      $('f-record').value = p.record_status === 'archived' ? 'active' : p.record_status;
      $('f-verif').value = p.verification_status;
    }
    for (const [code, label] of SACRAMENTS) {
      const s = existing[code];
      sacBox.append(el('div', { class:'grid2', style:'margin-top:10px' }, [
        el('div', {}, [el('label', { for:'s-date-' + code, text: label + ' — date' }), el('input', { id:'s-date-' + code, type:'date', value: s && s.event_date ? s.event_date : '' })]),
        el('div', {}, [el('label', { for:'s-verif-' + code, text: label + ' — vérification' }), (() => {
          const sel = el('select', { id:'s-verif-' + code });
          for (const [v, t] of Object.entries(LBL_VERIF)) sel.append(el('option', { value:v, text:t }));
          sel.value = s ? s.verification_status : 'to_confirm';
          return sel;
        })()]),
      ]));
    }
    sacBox.dataset.existing = JSON.stringify(existing);
  }

  async function savePerson(e) {
    e.preventDefault();
    const btn = $('save-person');
    const id = $('person-form').dataset.id;
    const first = $('f-first').value.trim(), last = $('f-last').value.trim();
    if (!first || !last) { say('form-msg', 'Le prénom et le nom sont obligatoires.', 'err'); return; }
    const nz = (v) => (v && v.trim() ? v.trim() : null);
    const data = {
      first_name: first, last_name: last, preferred_name: nz($('f-pref').value),
      birth_date: $('f-birth').value || null, phone: nz($('f-phone').value),
      arrival_date: $('f-arrival').value || null, family_situation: $('f-family').value || null,
      record_status: $('f-record').value, verification_status: $('f-verif').value,
    };
    btn.disabled = true; say('form-msg', 'Enregistrement…');
    try {
      let personId = id;
      if (id) {
        await api('/rest/v1/v17_people?id=eq.' + id, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body: JSON.stringify(data) });
      } else {
        data.community_id = $('f-community').value;
        data.created_by = session.user.id;
        const [created] = await api('/rest/v1/v17_people', { method:'POST', headers:{ Prefer:'return=representation' }, body: JSON.stringify(data) });
        personId = created.id;
      }
      await saveSacraments(personId);
      await loadPeople();
      say('form-msg', 'Fiche enregistrée.', 'ok');
      location.hash = 'fiche/' + personId;
    } catch (err) {
      say('form-msg', friendly(err), 'err');
    } finally { btn.disabled = false; }
  }

  // Une étape déjà enregistrée est mise à jour ; une étape vide est créée si une date ou une vérification est saisie.
  async function saveSacraments(personId) {
    const existing = JSON.parse($('sacrament-fields').dataset.existing || '{}');
    for (const [code] of SACRAMENTS) {
      const date = $('s-date-' + code).value || null;
      const verif = $('s-verif-' + code).value;
      const prev = existing[code];
      if (prev) {
        if ((prev.event_date || null) !== date || prev.verification_status !== verif) {
          await api('/rest/v1/v17_person_sacraments?id=eq.' + prev.id, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body: JSON.stringify({ event_date: date, verification_status: verif }) });
        }
      } else if (date || verif !== 'to_confirm') {
        await api('/rest/v1/v17_person_sacraments', { method:'POST', headers:{ Prefer:'return=minimal' }, body: JSON.stringify({ person_id: personId, sacrament: code, event_date: date, verification_status: verif, created_by: session.user.id }) });
      }
    }
  }

  // ---------- Communautés ----------
  function renderCommunities() {
    const body = $('com-body');
    body.replaceChildren(...ctx.communities.map((c) => el('tr', {}, [
      el('td', { text: c.name }),
      el('td', { text: ctx.myCommunityIds.includes(c.id) ? 'Responsable de cette communauté' : '—' }),
    ])));
  }

  // ---------- Routage ----------
  async function route() {
    if (!session) { render(); return; }
    const h = location.hash.replace(/^#/, '');
    const [name, arg] = h.split('/');
    try {
      if (name === 'fideles' || name === '') {
        if (name === '') { location.hash = 'tableau'; return; }
        show('fideles'); showListPart(); await loadPeople();
      } else if (name === 'fiche' && arg) {
        show('fideles'); await renderDetail(arg);
      } else if (name === 'modifier' && arg) {
        show('fideles'); await openForm(arg);
      } else if (name === 'nouvelle') {
        show('fideles'); await openForm(null);
      } else if (name === 'communautes') {
        show('communautes'); renderCommunities();
      } else {
        show('tableau'); await renderDashboard();
      }
    } catch (e) {
      if (/JWT|PGRST301|expired/i.test(e.message || '')) { logout(); say('login-msg', friendly(e), 'err'); return; }
      alert(friendly(e));
    }
  }

  async function render() {
    const authed = !!session;
    $('login-view').classList.toggle('hidden', authed);
    $('nav').classList.toggle('hidden', !authed);
    $('nav-admin').classList.toggle('hidden', !ctx.admin);
    ['view-tableau','view-fideles','view-communautes'].forEach((v) => { if (!authed) $(v).classList.add('hidden'); });
    if (authed) { if (!location.hash) location.hash = 'tableau'; await route(); }
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('email').value.trim(), pw = $('password').value;
    if (!email || !pw) { say('login-msg', 'Adresse et mot de passe requis.', 'err'); return; }
    $('login-submit').disabled = true; say('login-msg', 'Connexion…');
    try {
      await login(email, pw);
      await loadContext();
      say('login-msg', '');
      await render();
    } catch (err) {
      session = null; localStorage.removeItem(KEY);
      say('login-msg', friendly(err), 'err');
    } finally { $('login-submit').disabled = false; }
  });

  $('logout').addEventListener('click', logout);
  $('q').addEventListener('input', renderPeople);
  $('f-status').addEventListener('change', renderPeople);
  $('new-person').addEventListener('click', () => { location.hash = 'nouvelle'; });
  $('back').addEventListener('click', () => { location.hash = 'fideles'; });
  $('form-back').addEventListener('click', () => { location.hash = 'fideles'; });
  $('cancel-form').addEventListener('click', () => { location.hash = 'fideles'; });
  $('person-form').addEventListener('submit', savePerson);
  window.addEventListener('hashchange', route);

  (async () => {
    if (session) {
      try { await loadContext(); } catch (e) { logout(); say('login-msg', friendly(e), 'err'); }
    }
    await render();
  })();
})();
