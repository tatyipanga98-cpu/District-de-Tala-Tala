(() => {
  const cfg = window.V17_CONFIG;
  let session = null;
  const $ = (id) => document.getElementById(id);
  const say = (id, text, cls) => { const el = $(id); el.textContent = text; el.className = 'msg ' + (cls || ''); };

  // Message d'erreur lisible à partir de la réponse PostgREST ou Auth
  function friendly(body) {
    const m = (body && (body.message || body.error_description || body.msg)) || '';
    if (/admin required|permission denied|42501/i.test(m)) return 'Accès refusé : ce compte n’est pas administrateur V17.';
    if (/self-approval/i.test(m)) return 'Vous ne pouvez pas valider votre propre demande.';
    if (/already decided/i.test(m)) return 'Cette demande a déjà été traitée.';
    if (/invalid login|invalid_grant/i.test(m)) return 'Identifiants incorrects.';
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

  async function signIn(email, password) {
    const r = await fetch(cfg.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await r.json();
    if (!r.ok) throw body;
    return body;
  }

  async function isAdmin() {
    const roles = await api('/rest/v1/v17_user_roles?select=role_code,active&role_code=eq.technical_admin&active=eq.true');
    return roles.length > 0;
  }

  function fmtDate(iso) { return new Date(iso).toLocaleString('fr-FR'); }

  async function loadPending() {
    say('list-msg', 'Chargement…');
    try {
      const rows = await api('/rest/v1/v17_role_requests?select=id,user_id,requested_role,community_id,justification,requested_at&status=eq.pending&order=requested_at.asc');
      const tbody = $('rows');
      tbody.textContent = '';
      if (rows.length === 0) { say('list-msg', 'Aucune demande en attente.', 'ok'); return; }
      say('list-msg', rows.length + ' demande(s) en attente.');
      for (const r of rows) tbody.appendChild(renderRow(r));
    } catch (e) { say('list-msg', friendly(e), 'err'); }
  }

  function cell(text) { const td = document.createElement('td'); td.textContent = text || '—'; return td; }

  function renderRow(r) {
    const tr = document.createElement('tr');
    const who = document.createElement('td');
    who.innerHTML = '';
    const strong = document.createElement('strong'); strong.textContent = r.requested_role;
    const small = document.createElement('div'); small.className = 'muted'; small.textContent = 'Compte : ' + r.user_id + (r.community_id ? ' · Communauté : ' + r.community_id : '');
    who.append(strong, small);
    const decide = document.createElement('td');
    const note = document.createElement('textarea'); note.rows = 2; note.placeholder = 'Note (facultative)'; note.maxLength = 1000;
    const ok = document.createElement('button'); ok.className = 'primary'; ok.textContent = 'Valider';
    const ko = document.createElement('button'); ko.textContent = 'Refuser';
    const status = document.createElement('div'); status.className = 'msg';
    const act = async (decision) => {
      const label = decision === 'approved' ? 'valider' : 'refuser';
      if (!confirm('Voulez-vous vraiment ' + label + ' cette demande ?')) return;
      ok.disabled = ko.disabled = true;
      try {
        await api('/rest/v1/rpc/v17_decide_role_request', { method: 'POST', body: JSON.stringify({ p_request_id: r.id, p_decision: decision, p_note: note.value || null }) });
        tr.remove();
        say('list-msg', 'Demande traitée.', 'ok');
      } catch (e) { status.textContent = friendly(e); status.className = 'msg err'; ok.disabled = ko.disabled = false; }
    };
    ok.onclick = () => act('approved');
    ko.onclick = () => act('rejected');
    decide.append(note, ok, ko, status);
    tr.append(who, cell(fmtDate(r.requested_at)), cell(r.justification), decide);
    return tr;
  }

  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    say('login-msg', 'Connexion…');
    try {
      session = await signIn($('email').value.trim(), $('password').value);
      if (!(await isAdmin())) { session = null; say('login-msg', 'Accès refusé : ce compte n’est pas administrateur V17.', 'err'); return; }
      $('login-card').hidden = true;
      $('panel').hidden = false;
      $('who').textContent = 'Connecté : ' + $('email').value.trim();
      await loadPending();
    } catch (e) { session = null; say('login-msg', friendly(e), 'err'); }
  });
})();
