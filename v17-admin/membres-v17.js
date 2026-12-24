(() => {
  const cfg = window.V17_CONFIG;
  const KEY = 'v17_session';
  let session = JSON.parse(localStorage.getItem(KEY) || 'null');
  const st = { profile: null, communities: [], people: [], ministers: [], byId: {} };
  const $ = (id) => document.getElementById(id);

  const el = (tag, props = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    for (const kid of [].concat(kids)) if (kid) n.append(kid);
    return n;
  };
  const say = (id, text, cls = '') => { const n = $(id); n.textContent = text; n.className = 'msg ' + cls; };
  const fmt = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('fr-FR') : '';
  const fullName = (p) => [p.nom, p.postnom, p.prenom].filter(Boolean).join(' ');
  const LEVEL = { apotre: 'Apostolat', sacerdotal: 'Prêtrise', diaconal: 'Diaconat' };

  async function api(path, opts = {}) {
    const headers = { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (session) headers.Authorization = 'Bearer ' + session.access_token;
    const res = await fetch(cfg.SUPABASE_URL + path, { ...opts, headers });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw Object.assign(new Error((body && (body.message || body.msg)) || ('HTTP ' + res.status)), { status: res.status });
    return body;
  }

  async function login(email, password) {
    const res = await fetch(cfg.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new Error('Adresse ou mot de passe incorrect.');
    session = body;
    localStorage.setItem(KEY, JSON.stringify(session));
  }

  function logout() {
    localStorage.removeItem(KEY);
    session = null;
    location.reload();
  }

  async function load() {
    const uid = session.user.id;
    const prof = await api('/rest/v1/profiles?select=role,community_id,active,display_name&id=eq.' + uid);
    st.profile = prof[0] || null;
    $('who').textContent = st.profile && st.profile.active
      ? 'Connecté : ' + (st.profile.display_name || '') + ' · ' + (st.profile.role === 'district_admin' ? 'administrateur du district (tout le district)' : 'responsable de communauté (votre communauté)')
      : '';
    if (!st.profile || !st.profile.active || !['district_admin', 'community_clerk'].includes(st.profile.role)) {
      $('app').classList.remove('hidden');
      $('view-tableau').classList.add('hidden');
      say('page-msg', 'Votre compte n’a pas de rôle d’accès à cette page. Demandez la validation de votre rôle à l’administrateur.', 'err');
      return;
    }
    st.communities = await api('/rest/v1/rpc/v17_list_communities', { method: 'POST', body: '{}' });
    st.people = await api('/rest/v1/v17_people?select=id,nom,postnom,prenom,telephone,categorie,observation,date_deces,pere_id,community_id,age_declare&order=nom.asc,prenom.asc');
    st.ministers = await api('/rest/v1/v17_ministers?select=id,person_id,ministry_code,community_id,note,active,ministry:v17_ministry_codes(label_fr,level,sort_order,active_in_district)&active=eq.true');
    st.byId = Object.fromEntries(st.people.map((p) => [p.id, p]));
    fillCommunities();
    $('app').classList.remove('hidden');
    render();
  }

  function fillCommunities() {
    const sel = $('f-com');
    sel.replaceChildren(el('option', { value: '', text: 'Toutes les communautés' }),
      ...st.communities.map((c) => el('option', { value: c.id, text: c.name })));
  }

  const comName = (id) => (st.communities.find((c) => c.id === id) || {}).name || 'Communauté inconnue';
  const keep = (p) => {
    const f = $('f-com').value;
    const q = $('q').value.trim().toLowerCase();
    return (!f || p.community_id === f) && (!q || fullName(p).toLowerCase().includes(q));
  };
  const keepMinister = (m) => {
    const p = st.byId[m.person_id];
    return p && keep(p) && !p.date_deces;
  };

  function render() {
    if (!st.profile || !st.profile.active) return;
    const current = document.querySelector('[data-tab][aria-pressed="true"]').dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === current)));
    $('view-tableau').classList.toggle('hidden', current !== 'tableau');
    $('view-serviteurs').classList.toggle('hidden', current !== 'serviteurs');
    $('view-membres').classList.toggle('hidden', current !== 'membres');
    if (current === 'tableau') renderTableau();
    if (current === 'serviteurs') renderServiteurs();
    if (current === 'membres') renderMembres();
  }

  function renderTableau() {
    const rows = st.communities.filter((c) => !$('f-com').value || c.id === $('f-com').value).map((c) => {
      const inCom = st.people.filter((p) => p.community_id === c.id);
      const serv = st.ministers.filter((m) => m.community_id === c.id && st.byId[m.person_id] && !st.byId[m.person_id].date_deces).length;
      return {
        name: c.name,
        serv,
        mem: inCom.filter((p) => p.categorie === 'membre' && !p.date_deces).length,
        orph: inCom.filter((p) => p.categorie === 'orphelin' && !p.date_deces).length,
        dec: inCom.filter((p) => p.date_deces).length,
      };
    });
    const tot = rows.reduce((a, r) => ({ serv: a.serv + r.serv, mem: a.mem + r.mem, orph: a.orph + r.orph, dec: a.dec + r.dec }), { serv: 0, mem: 0, orph: 0, dec: 0 });
    const kpi = (n, label) => el('div', { class: 'kpi' }, [el('b', { text: String(n) }), el('span', { text: label })]);
    $('kpis').replaceChildren(kpi(tot.serv, 'Serviteurs en fonction'), kpi(tot.mem, 'Membres'), kpi(tot.orph, 'Orphelins'), kpi(tot.dec, 'Décès enregistrés'));
    $('tab-body').replaceChildren(...rows.map((r) => el('tr', {}, [
      el('td', { text: r.name }),
      el('td', { class: 'num', text: String(r.serv) }),
      el('td', { class: 'num', text: String(r.mem) }),
      el('td', { class: 'num', text: String(r.orph) }),
      el('td', { class: 'num', text: String(r.dec) }),
    ])));
  }

  function renderServiteurs() {
    const box = $('serv-body');
    box.replaceChildren();
    const list = st.ministers.filter(keepMinister);
    for (const c of st.communities) {
      if ($('f-com').value && c.id !== $('f-com').value) continue;
      const items = list.filter((m) => m.community_id === c.id)
        .sort((a, b) => (a.ministry.sort_order - b.ministry.sort_order) || fullName(st.byId[a.person_id]).localeCompare(fullName(st.byId[b.person_id])));
      if (items.length === 0) continue;
      box.append(el('div', { class: 'group' }, [
        el('h3', { text: c.name + ' · ' + items.length + ' serviteur(s)' }),
        el('div', { class: 'card', style: 'padding:0' }, [el('table', {}, [
          el('thead', {}, [el('tr', {}, [el('th', { text: 'Nom' }), el('th', { text: 'Ministère' }), el('th', { text: 'Ordre' }), el('th', { text: 'Téléphone' }), el('th', { text: 'Observation' })])]),
          el('tbody', {}, items.map((m) => {
            const p = st.byId[m.person_id];
            const obs = [p.observation, m.note].filter(Boolean).join(' · ');
            return el('tr', {}, [
              el('td', { text: fullName(p) }),
              el('td', { text: m.ministry.label_fr }),
              el('td', { text: LEVEL[m.ministry.level] || m.ministry.level }),
              el('td', { text: p.telephone || '' }),
              el('td', { text: obs }),
            ]);
          })),
        ])]),
      ]));
    }
    if (box.childElementCount === 0) box.append(el('p', { class: 'muted', text: 'Aucun serviteur à afficher avec ces filtres.' }));
  }

  function renderMembres() {
    const box = $('mem-body');
    box.replaceChildren();
    const list = st.people.filter(keep);
    for (const c of st.communities) {
      if ($('f-com').value && c.id !== $('f-com').value) continue;
      const items = list.filter((p) => p.community_id === c.id);
      if (items.length === 0) continue;
      box.append(el('div', { class: 'group' }, [
        el('h3', { text: c.name + ' · ' + items.length + ' personne(s)' }),
        el('div', { class: 'card', style: 'padding:0' }, [el('table', {}, [
          el('thead', {}, [el('tr', {}, [el('th', { text: 'Nom' }), el('th', { text: 'Catégorie' }), el('th', { text: 'Âge' }), el('th', { text: 'Téléphone' }), el('th', { text: 'Situation' }), el('th', { text: 'Observation' })])]),
          el('tbody', {}, items.map((p) => {
            const tags = [];
            if (p.categorie === 'orphelin') tags.push(el('span', { class: 'pill orph', text: 'Orphelin' }));
            if (p.date_deces) tags.push(el('span', { class: 'pill dec', text: 'Décédé le ' + fmt(p.date_deces) }));
            if (p.pere_id && st.byId[p.pere_id]) tags.push(el('span', { class: 'pill', text: 'Enfant de ' + fullName(st.byId[p.pere_id]) }));
            const ministry = st.ministers.find((m) => m.person_id === p.id);
            if (ministry) tags.push(el('span', { class: 'pill role', text: ministry.ministry.label_fr }));
            return el('tr', {}, [
              el('td', { text: fullName(p) }),
              el('td', { text: p.categorie === 'orphelin' ? 'Orphelin' : 'Membre' }),
              el('td', { text: p.age_declare ? String(p.age_declare) : '' }),
              el('td', { text: p.telephone || '' }),
              el('td', {}, tags),
              el('td', { text: p.observation || '' }),
            ]);
          })),
        ])]),
      ]));
    }
    if (box.childElementCount === 0) box.append(el('p', { class: 'muted', text: 'Aucune personne à afficher avec ces filtres.' }));
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    say('login-msg', 'Connexion…');
    try {
      await login($('email').value.trim(), $('password').value);
      $('login-view').classList.add('hidden');
      $('nav').classList.remove('hidden');
      await load();
      say('login-msg', '');
    } catch (err) {
      session = null; localStorage.removeItem(KEY);
      say('login-msg', err.message, 'err');
    }
  });
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  }));
  $('f-com').addEventListener('change', render);
  $('q').addEventListener('input', render);
  $('logout').addEventListener('click', logout);

  (async () => {
    if (session) {
      $('nav').classList.remove('hidden');
      try { await load(); } catch (e) {
        if (e.status === 401) logout();
        say('page-msg', 'Impossible de charger les données : ' + e.message, 'err');
      }
    } else {
      $('login-view').classList.remove('hidden');
    }
  })();
})();
