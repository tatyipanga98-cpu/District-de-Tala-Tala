(() => {
  const cfg = window.V17_CONFIG;
  const STORAGE_KEY = 'v17_session';
  let session = null;
  let mode = 'login';
  const $ = (id) => document.getElementById(id);
  const say = (id, text, cls) => { const el = $(id); el.textContent = text; el.className = 'msg ' + (cls || ''); };
  const STATUS = { pending: 'En attente', approved: 'Validée', rejected: 'Refusée' };
  const ROLE = { community_registrar: 'Responsable de communauté', commission_reporter: 'Responsable de commission', district_reader: 'Lecture district' };

  function friendly(body) {
    const m = (body && (body.msg || body.error_description || body.message)) || '';
    if (/already registered|already exists|user_already_exists/i.test(m)) return 'Un compte existe déjà avec cette adresse. Connectez-vous.';
    if (/invalid login|invalid_grant|invalid_credentials/i.test(m)) return 'Adresse ou mot de passe incorrect.';
    if (/password.*(short|least|weak)/i.test(m)) return 'Le mot de passe est trop court ou trop faible.';
    if (/duplicate key|23505/i.test(m)) return 'Vous avez déjà une demande en attente pour ce rôle et cette communauté.';
    if (/violates row-level|42501|permission denied/i.test(m)) return 'Action refusée.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau.';
    return m || 'Erreur inattendue.';
  }

  async function api(path, opts = {}) {
    const headers = { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (session) headers.Authorization = 'Bearer ' + session.access_token;
    const res = await fetch(cfg.SUPABASE_URL + path, { ...opts, headers });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw body || { message: 'HTTP ' + res.status };
    return body;
  }

  function setMode(next) {
    mode = next;
    const login = next === 'login';
    $('tab-login').setAttribute('aria-selected', String(login));
    $('tab-signup').setAttribute('aria-selected', String(!login));
    $('auth-submit').textContent = login ? 'Se connecter' : 'Créer mon compte';
    $('password').autocomplete = login ? 'current-password' : 'new-password';
    say('auth-msg', '');
  }

  async function signUp(email, password) {
    const r = await fetch(cfg.SUPABASE_URL + '/auth/v1/signup', {
      method: 'POST', headers: { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await r.json();
    if (!r.ok) throw body;
    return body;
  }

  async function signIn(email, password) {
    const r = await fetch(cfg.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await r.json();
    if (!r.ok) throw body;
    return body;
  }

  function saveSession(s) { session = s; try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token, email: s.user && s.user.email, user_id: s.user && s.user.id })); } catch (_) {} }
  function clearSession() { session = null; try { localStorage.removeItem(STORAGE_KEY); } catch (_) {} }

  async function showLoggedIn() {
    $('auth-card').hidden = true;
    $('request-card').hidden = false;
    $('mine-card').hidden = false;
    $('who').textContent = 'Connecté : ' + (session.user && session.user.email || '');
    await loadRoles();
    await loadCommunities();
    await loadMine();
  }

  async function loadRoles() {
    try {
      const rows = await api('/rest/v1/v17_user_roles?select=role_code,valid_until&active=eq.true');
      const list = $('roles-list');
      list.textContent = '';
      if (rows.length === 0) { say('roles-msg', 'Aucun rôle V17 pour le moment.'); }
      for (const r of rows) {
        const li = document.createElement('li');
        li.textContent = (ROLE[r.role_code] || (r.role_code === 'technical_admin' ? 'Administrateur technique' : r.role_code))
          + (r.valid_until ? ' (jusqu’au ' + new Date(r.valid_until).toLocaleDateString('fr-FR') + ')' : '');
        list.appendChild(li);
      }
      $('admin-link').hidden = !rows.some((r) => r.role_code === 'technical_admin');
      $('roles-card').hidden = false;
    } catch (e) { say('roles-msg', friendly(e), 'err'); }
  }

  function updateCommunityBlock() { $('community-block').hidden = $('role').value !== 'community_registrar'; }

  async function loadCommunities() {
    try {
      const rows = await api('/rest/v1/communities?select=id,name&order=name.asc');
      const sel = $('community');
      sel.textContent = '';
      for (const c of rows) { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o); }
    } catch (e) { say('request-msg', friendly(e), 'err'); }
    updateCommunityBlock();
  }

  async function loadMine() {
    say('mine-msg', 'Chargement…');
    try {
      const rows = await api('/rest/v1/v17_role_requests?select=requested_role,requested_at,status&order=requested_at.desc');
      const tbody = $('mine-rows');
      tbody.textContent = '';
      if (rows.length === 0) { say('mine-msg', 'Aucune demande pour le moment.'); return; }
      for (const r of rows) {
        const tr = document.createElement('tr');
        [ROLE[r.requested_role] || r.requested_role, new Date(r.requested_at).toLocaleString('fr-FR'), STATUS[r.status] || r.status]
          .forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
        tbody.appendChild(tr);
      }
      say('mine-msg', '');
    } catch (e) { say('mine-msg', friendly(e), 'err'); }
  }

  $('tab-login').addEventListener('click', () => setMode('login'));
  $('tab-signup').addEventListener('click', () => setMode('signup'));

  $('auth-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = $('email').value.trim(), password = $('password').value;
    $('auth-submit').disabled = true;
    try {
      if (mode === 'signup') {
        const created = await signUp(email, password);
        if (created.access_token) { saveSession(created); await showLoggedIn(); return; }
        say('auth-msg', 'Compte créé. Si une confirmation par e-mail est demandée, validez-la, puis connectez-vous.', 'ok');
        setMode('login');
      } else {
        saveSession(await signIn(email, password));
        await showLoggedIn();
      }
    } catch (e) { say('auth-msg', friendly(e), 'err'); }
    finally { $('auth-submit').disabled = false; }
  });

  $('role').addEventListener('change', updateCommunityBlock);

  $('request-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const role = $('role').value;
    const body = { user_id: session.user.id, requested_role: role, justification: $('justification').value.trim() || null };
    if (role === 'community_registrar') body.community_id = $('community').value;
    try {
      await api('/rest/v1/v17_role_requests', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      say('request-msg', 'Demande envoyée. Elle sera examinée par un administrateur.', 'ok');
      $('justification').value = '';
      await loadMine();
    } catch (e) { say('request-msg', friendly(e), 'err'); }
  });

  $('signout').addEventListener('click', () => { clearSession(); location.reload(); });

  // Reprise de session existante (jeton déjà présent dans ce navigateur)
  (async () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      session = { access_token: saved.access_token, refresh_token: saved.refresh_token, user: { id: saved.user_id, email: saved.email } };
      await api('/auth/v1/user');
      await showLoggedIn();
    } catch (_) { clearSession(); }
  })();
})();
