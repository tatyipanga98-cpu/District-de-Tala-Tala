/* Écran « Membres » (extension V17) : membres du district, serviteurs, historique religieux.
   Chargé après app.js ; construit son contenu à partir des outils fournis par app.js (ctx).
   Les droits sont appliqués par la base (RLS) ; l'interface n'affiche que ce qui est permis. */
(function () {
  "use strict";
  var M = window.TTMembres = {};

  var LEVEL = { apotre: "Apostolat", sacerdotal: "Prêtrise", diaconal: "Diaconat" };
  var SACRAMENTS = [["saint_bapteme_eau", "Saint-baptême d'eau"], ["saint_scelle", "Saint-scellé"], ["sainte_cene", "Sainte cène"]];
  var VERIF = { declared: "Déclaré", partially_verified: "Partiellement vérifié", verified: "Vérifié", to_confirm: "À confirmer" };
  var CATEGORY = { membre: "Membre", orphelin: "Orphelin" };
  var COLS_PEOPLE = "select=id,nom,postnom,prenom,telephone,categorie,observation,date_deces,pere_id,community_id,age_declare&order=nom.asc,prenom.asc";

  function fmt(d) { return d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR") : ""; }
  function fullName(p) { return p ? [p.nom, p.postnom, p.prenom].filter(Boolean).join(" ") : ""; }

  function initials(p) { return ((p.nom || "").charAt(0) + ((p.prenom || p.postnom || "").charAt(0))).toUpperCase() || "?"; }

  M.build = function (ctx) {
    var h = ctx.h, A = ctx.A, TT = ctx.TT, D = ctx.D;
    var isAdmin = ctx.isAdmin;
    var myCom = D.profile && D.profile.community_id;
    var st = { tab: "tableau", q: "", com: "", data: null, detail: null, mode: null };
    var results = null;
    var box = h("div", { class: "membres" }, h("p", { class: "muted", text: "Chargement…" }));

    function communityName(id) { var c = (ctx.communities || []).find(function (x) { return x.id === id; }); return c ? c.name : "—"; }
    function canEdit(personOrCom) { var c = typeof personOrCom === "string" ? personOrCom : personOrCom && personOrCom.community_id; return isAdmin || (!!c && c === myCom); }
    function byId(id) { return st.data.people.find(function (p) { return p.id === id; }); }
    function activeMinister(personId) { return st.data.ministers.find(function (m) { return m.person_id === personId && m.active; }); }
    function codeLabel(code) { var c = st.data.codes.find(function (x) { return x.code === code; }); return c ? c.label_fr : code; }

    async function load() {
      try {
        var people = await A.selectAll("v17_people", COLS_PEOPLE);
        var ministers = await A.select("v17_ministers", "select=id,person_id,ministry_code,community_id,ordained_on,note,active&active=eq.true");
        var codes = await A.select("v17_ministry_codes", "select=code,label_fr,level,sort_order,active_in_district&order=sort_order.asc");
        var sacs = await A.select("v17_person_sacraments", "select=id,person_id,sacrament,event_date,verification_status");
        st.data = { people: people, ministers: ministers, codes: codes, sacs: sacs };
        draw();
      } catch (e) {
        box.replaceChildren(h("p", { class: "err", text: "Impossible de charger les membres : " + (e.message || "erreur") }));
      }
    }

    function avatar(p, extra) {
      var kind = p.date_deces ? " is-dec" : p.categorie === "orphelin" ? " is-orph" : activeMinister(p.id) ? " is-min" : "";
      return h("span", { class: "avatar" + kind + (extra || ""), "aria-hidden": "true", text: initials(p) });
    }
    function personCard(p, subtitle, tags) {
      return h("button", { type: "button", class: "person" + (p.date_deces ? " is-dec" : ""), onclick: function () { openDetail(p.id); } },
        avatar(p),
        h("span", { class: "who" }, h("b", { text: fullName(p) }), subtitle ? h("small", { text: subtitle }) : null, tags && tags.length ? h("span", { class: "tags" }, tags) : null),
        h("span", { class: "chev", "aria-hidden": "true", text: "›" }));
    }
    function groupBlock(name, count, label, cards) {
      return h("section", { class: "group" }, h("h3", {}, h("span", { text: name }), h("em", { text: count + " " + label + (count > 1 ? "s" : "") })),
        h("div", { class: "people" }, cards));
    }
    function hero() {
      return h("header", { class: "m-head" },
        h("h2", { text: "Membres" }),
        h("p", { text: isAdmin ? "Les femmes et les hommes du district" : "Communauté " + communityName(myCom) }));
    }

    /* Menu en médaillons : chaque vue montre son effectif. */
    function tabs() {
      var scope = st.data.people.filter(function (p) { return inCom(p.community_id); });
      var views = [
        ["tableau", "Vue", "✦"],
        ["serviteurs", "Serviteurs", st.data.ministers.filter(function (m) { var p = byId(m.person_id); return m.active !== false && p && !p.date_deces && inCom(m.community_id); }).length],
        ["membres", "Membres", scope.length],
        ["orphelins", "Orphelins", scope.filter(function (p) { return p.categorie === "orphelin"; }).length],
        ["completer", "À compléter", scope.filter(function (p) { return !p.date_deces && missingSacraments(p).length; }).length]
      ];
      return h("div", { class: "medals", role: "group", "aria-label": "Vues des membres" }, views.map(function (t) {
        var on = st.tab === t[0];
        return h("button", { type: "button", class: "medal m-" + t[0] + (on ? " on" : ""), "aria-pressed": String(on),
          onclick: function () { st.tab = t[0]; if (t[0] === "tableau") st.com = ""; st.detail = null; st.mode = null; draw(); } },
          h("b", { text: String(t[2]) }), h("span", { text: t[1] }));
      }));
    }

    function filters() {
      var q = h("input", { type: "search", placeholder: "Rechercher un nom…", value: st.q, "aria-label": "Rechercher un nom",
        oninput: function (e) { st.q = e.target.value; refresh(); } });
      var chips = !isAdmin ? null : h("div", { class: "chips", role: "group", "aria-label": "Communauté" },
        [{ id: "", name: "Toutes" }].concat(ctx.communities || []).map(function (c) {
          return h("button", { type: "button", class: st.com === c.id ? "on" : "", "aria-pressed": String(st.com === c.id), text: c.name,
            onclick: function () { st.com = c.id; draw(); var on = box.querySelector(".chips .on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" }); } });
        }));
      return h("div", { class: "toolbar" }, q, chips);
    }

    /* Une lumière par communauté, d'autant plus grande qu'elle compte de personnes. */
    function galaxy(rows, total) {
      var NS = "http://www.w3.org/2000/svg";
      function el(name, attrs, parent, text) {
        var e = document.createElementNS(NS, name);
        Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
        if (text != null) e.textContent = text;
        if (parent) parent.appendChild(e);
        return e;
      }
      var svg = el("svg", { viewBox: "-200 -172 400 344", class: "galaxy", role: "group", "aria-label": "Effectifs par communauté" });
      el("circle", { r: 104, class: "ring" }, svg);
      var max = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
      rows.forEach(function (r, i) {
        var a = (i / rows.length) * 2 * Math.PI - Math.PI / 2, cos = Math.cos(a), sin = Math.sin(a), x = cos * 104, y = sin * 104;
        var size = 10 + 14 * Math.sqrt(r.total / max);
        function open() { st.com = r.id; st.tab = "membres"; draw(); }
        var g = el("g", { class: "orb-com g" + i, role: "button", tabindex: "0", "aria-label": r.name + " : " + r.total + " personnes" }, svg);
        g.addEventListener("click", open);
        g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
        el("line", { x1: cos * 50, y1: sin * 50, x2: x, y2: y, class: "thread" }, g);
        el("circle", { cx: x, cy: y, r: size, class: "disc" }, g);
        el("text", { x: x, y: y + 5, "text-anchor": "middle", class: "num" }, g, r.total);
        var side = Math.abs(cos) < 0.3 ? "middle" : cos > 0 ? "start" : "end";
        el("text", { x: x + cos * (size + 5), y: y + sin * (size + 12) + 4, "text-anchor": side, class: "name" }, g, r.name);
      });
      el("circle", { r: 46, class: "core" }, svg);
      el("text", { x: 0, y: 6, "text-anchor": "middle", class: "total" }, svg, total);
      el("text", { x: 0, y: 24, "text-anchor": "middle", class: "cap" }, svg, "personnes");
      return h("div", { class: "sky-card" }, svg, h("p", { text: "Touchez une communauté pour voir ses membres." }));
    }

    function inCom(c) { return !st.com || c === st.com; }
    function matches(p) { return !st.q || fullName(p).toLowerCase().indexOf(st.q.toLowerCase()) >= 0; }

    function viewTableau() {
      var people = st.data.people;
      var rows = (ctx.communities || []).filter(function (c) { return isAdmin || c.id === myCom; }).map(function (c) {
        var mine = people.filter(function (p) { return p.community_id === c.id; });
        var alive = mine.filter(function (p) { return !p.date_deces; });
        var serv = alive.filter(function (p) { return activeMinister(p.id); }).length;
        var orph = alive.filter(function (p) { return p.categorie === "orphelin"; }).length;
        return { id: c.id, name: c.name, total: alive.length, serv: serv, orph: orph, other: alive.filter(function (p) { return p.categorie !== "orphelin" && !activeMinister(p.id); }).length, dec: mine.length - alive.length };
      });
      var tot = rows.reduce(function (a, r) { return { total: a.total + r.total, serv: a.serv + r.serv, orph: a.orph + r.orph, dec: a.dec + r.dec }; }, { total: 0, serv: 0, orph: 0, dec: 0 });
      var max = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
      function seg(n, kind) { var el = h("i", { class: kind }); el.style.width = (n / max * 100) + "%"; return el; }
      return [
        isAdmin ? galaxy(rows, tot.total) : null,
        h("div", { class: "legend" }, h("span", { class: "l-min", text: "Serviteurs" }), h("span", { class: "l-orph", text: "Orphelins" }), h("span", { class: "l-mem", text: "Autres membres" })),
        h("div", { class: "coms" }, rows.map(function (r) {
          return h("button", { type: "button", class: "com", onclick: function () { st.com = r.id; st.tab = "membres"; draw(); } },
            h("span", { class: "com-head" }, h("b", { text: r.name }), h("strong", { text: String(r.total) })),
            h("span", { class: "bar", "aria-hidden": "true" }, seg(r.serv, "s-min"), seg(r.orph, "s-orph"), seg(r.other, "s-mem")),
            h("small", { text: r.serv + " serviteur(s) · " + r.orph + " orphelin(s) · " + r.other + " autre(s)" + (r.dec ? " · " + r.dec + " décès" : "") }));
        })),
        tot.dec ? h("p", { class: "muted", text: tot.dec + " décès enregistré(s), non comptés ci-dessus." }) : null
      ];
    }

    function viewServiteurs() {
      var list = st.data.ministers.filter(function (m) { var p = byId(m.person_id); return p && !p.date_deces && inCom(m.community_id) && matches(p); });
      var codeOrder = {}; st.data.codes.forEach(function (c) { codeOrder[c.code] = c.sort_order; });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (m) { return m.community_id === c.id; })
          .sort(function (a, b) { return (codeOrder[a.ministry_code] - codeOrder[b.ministry_code]) || fullName(byId(a.person_id)).localeCompare(fullName(byId(b.person_id))); });
        if (!items.length) return null;
        return groupBlock(c.name, items.length, "serviteur", items.map(function (m) {
          var p = byId(m.person_id); var code = st.data.codes.find(function (x) { return x.code === m.ministry_code; }) || {};
          return personCard(p, p.telephone || "", [h("span", { class: "pill role", text: codeLabel(m.ministry_code) }), h("span", { class: "pill", text: LEVEL[code.level] || "" })]);
        }));
      }).filter(Boolean);
      return groups.length ? groups : [h("p", { class: "empty", text: "Aucun serviteur à afficher avec ces filtres." })];
    }

    function viewMembres() {
      var list = st.data.people.filter(function (p) { return inCom(p.community_id) && matches(p); });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (p) { return p.community_id === c.id; });
        if (!items.length) return null;
        return groupBlock(c.name, items.length, "personne", items.map(function (p) {
          var tags = [];
          if (p.categorie === "orphelin") tags.push(h("span", { class: "pill orph", text: "Orphelin" }));
          var mi = activeMinister(p.id); if (mi) tags.push(h("span", { class: "pill role", text: codeLabel(mi.ministry_code) }));
          if (p.date_deces) tags.push(h("span", { class: "pill dec", text: "Décédé le " + fmt(p.date_deces) }));
          var sub = [p.age_declare ? p.age_declare + " ans" : "", p.pere_id && byId(p.pere_id) ? "Enfant de " + fullName(byId(p.pere_id)) : ""].filter(Boolean).join(" · ");
          return personCard(p, sub, tags);
        }));
      }).filter(Boolean);
      var add = (isAdmin || myCom) ? h("button", { type: "button", class: "btn primary", text: "+ Nouveau membre", onclick: function () { st.mode = { kind: "person", id: null }; draw(); } }) : null;
      return [h("div", { class: "actions" }, add)].concat(groups.length ? groups : [h("p", { class: "empty", text: "Aucun membre à afficher avec ces filtres." })]);
    }

    function viewOrphelins() {
      var list = st.data.people.filter(function (p) { return p.categorie === "orphelin" && inCom(p.community_id) && matches(p); });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (p) { return p.community_id === c.id; });
        if (!items.length) return null;
        return groupBlock(c.name, items.length, "orphelin", items.map(function (p) {
          var parent = p.pere_id && byId(p.pere_id) ? "Parent : " + fullName(byId(p.pere_id)) : "Parent non renseigné";
          var sub = [p.age_declare ? p.age_declare + " ans" : "Âge non renseigné", parent].join(" · ");
          return personCard(p, sub, []);
        }));
      }).filter(Boolean);
      var notice = h("p", { class: "notice", text: "Les orphelins font partie des membres du district. Ils ne peuvent pas être exclus de la liste." });
      return [notice].concat(groups.length ? groups : [h("p", { class: "empty", text: "Aucun orphelin à afficher avec ces filtres." })]);
    }

    function missingSacraments(p) {
      return SACRAMENTS.filter(function (sc) {
        return !st.data.sacs.some(function (s) { return s.person_id === p.id && s.sacrament === sc[0] && s.event_date && s.verification_status !== "to_confirm"; });
      }).map(function (sc) { return sc[1]; });
    }

    function viewACompleter() {
      var list = st.data.people.filter(function (p) { return !p.date_deces && inCom(p.community_id) && matches(p) && missingSacraments(p).length; });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (p) { return p.community_id === c.id; });
        if (!items.length) return null;
        return groupBlock(c.name, items.length, "fiche", items.map(function (p) {
          var tags = missingSacraments(p).map(function (x) { return h("span", { class: "pill dec", text: "À compléter : " + x }); });
          return personCard(p, "", tags);
        }));
      }).filter(Boolean);
      var notice = h("p", { class: "notice", text: list.length + " personne(s) avec un historique religieux incomplet ou non vérifié." });
      return [notice].concat(groups.length ? groups : [h("p", { class: "empty", text: "Tous les historiques sont complets avec ces filtres." })]);
    }

    function openDetail(id) { st.detail = id; st.mode = null; draw(); }

    function field(label, input) { return h("label", { class: "field" }, h("span", { text: label }), input); }
    function inp(attrs) { return h("input", Object.assign({ class: "input" }, attrs)); }
    function sel(attrs, options) {
      var a = Object.assign({ class: "input" }, attrs); var v = a.value; delete a.value;
      var s = h("select", a, options.map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
      if (v !== undefined && v !== null) s.value = v;
      return s;
    }

    function formPerson(p) {
      var comOptions = (ctx.communities || []).filter(function (c) { return isAdmin || c.id === myCom; });
      var f = {
        nom: inp({ value: p ? p.nom : "", required: "required", maxlength: "100" }),
        postnom: inp({ value: p && p.postnom || "", maxlength: "100" }),
        prenom: inp({ value: p && p.prenom || "", maxlength: "100" }),
        telephone: inp({ value: p && p.telephone || "", maxlength: "60" }),
        age: inp({ type: "number", min: "0", max: "120", value: p && p.age_declare || "" }),
        categorie: sel({ value: p ? p.categorie : "membre" }, [["membre", "Membre"], ["orphelin", "Orphelin"]]),
        community: sel({ value: p ? p.community_id : (myCom || "") }, comOptions.map(function (c) { return [c.id, c.name]; })),
        pere: sel({ value: p && p.pere_id || "" }, [["", "Aucun"]].concat(st.data.people.filter(function (x) { return !p || x.id !== p.id; }).map(function (x) { return [x.id, fullName(x)]; }))),
        deces: inp({ type: "date", value: p && p.date_deces || "" }),
        observation: h("textarea", { class: "input", rows: "2" }, p && p.observation || ""),
      };
      var msg = h("p", { class: "msg", role: "status" });
      async function save() {
        var nom = f.nom.value.trim();
        if (!nom) { msg.textContent = "Le nom est obligatoire."; return; }
        var data = { nom: nom, postnom: f.postnom.value.trim() || null, prenom: f.prenom.value.trim() || null, telephone: f.telephone.value.trim() || null,
          age_declare: f.age.value ? Number(f.age.value) : null, categorie: f.categorie.value, community_id: f.community.value,
          pere_id: f.pere.value || null, date_deces: f.deces.value || null, observation: f.observation.value.trim() || null, updated_at: new Date().toISOString() };
        try {
          if (p) { await A.update("v17_people", "id=eq." + p.id, data); }
          else { data.created_by = ctx.userId; var r = await A.insert("v17_people", [data]); p = { id: r[0].id }; }
          st.detail = p.id; st.mode = null; await load();
          TT.toast("Fiche enregistrée.", "good");
        } catch (e) { msg.textContent = e.message || "Enregistrement impossible."; }
      }
      return h("section", { class: "card" }, h("h2", { text: p ? "Modifier la fiche" : "Nouveau membre" }),
        h("div", { class: "grid2" },
          field("Nom *", f.nom), field("Postnom", f.postnom), field("Prénom", f.prenom), field("Téléphone", f.telephone),
          field("Âge déclaré", f.age), field("Catégorie", f.categorie), field("Communauté", f.community),
          field("Parent décédé (père)", f.pere), field("Date de décès", f.deces)),
        field("Observation", f.observation),
        h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", text: "Enregistrer", onclick: save }),
          h("button", { type: "button", class: "btn ghost", text: "Annuler", onclick: function () { st.mode = null; draw(); } })),
        msg);
    }

    function formMinistry(p) {
      var codes = st.data.codes.filter(function (c) { return c.active_in_district; });
      var cur = activeMinister(p.id);
      var f = { code: sel({ value: cur ? cur.ministry_code : "" }, [["", "Choisir…"]].concat(codes.map(function (c) { return [c.code, c.label_fr]; }))),
        ordained: inp({ type: "date", value: "" }), note: inp({ value: "" }) };
      var msg = h("p", { class: "msg", role: "status" });
      async function save() {
        if (!f.code.value) { msg.textContent = "Choisissez un ministère."; return; }
        try {
          if (cur) await A.update("v17_ministers", "id=eq." + cur.id, { active: false, note: (cur.note ? cur.note + " · " : "") + "Remplacé le " + new Date().toLocaleDateString("fr-FR") });
          await A.insert("v17_ministers", [{ person_id: p.id, ministry_code: f.code.value, community_id: p.community_id, ordained_on: f.ordained.value || null, note: f.note.value.trim() || null, created_by: ctx.userId }]);
          st.mode = null; await load(); TT.toast("Ministère enregistré.", "good");
        } catch (e) { msg.textContent = e.message || "Enregistrement impossible."; }
      }
      return h("section", { class: "card" }, h("h2", { text: "Ministère de " + fullName(p) }),
        field("Ministère", f.code), field("Date d'ordination", f.ordained), field("Note", f.note),
        h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", text: "Enregistrer", onclick: save }),
          h("button", { type: "button", class: "btn ghost", text: "Annuler", onclick: function () { st.mode = null; draw(); } })), msg);
    }

    function formSacrament(p) {
      var rows = st.data.sacs.filter(function (s) { return s.person_id === p.id; });
      var fields = SACRAMENTS.map(function (sc) {
        var s = rows.find(function (x) { return x.sacrament === sc[0]; }) || {};
        return { code: sc[0], label: sc[1], id: s.id || null,
          date: inp({ type: "date", value: s.event_date || "" }),
          verif: sel({ value: s.verification_status || "to_confirm" }, Object.keys(VERIF).map(function (k) { return [k, VERIF[k]]; })) };
      });
      var msg = h("p", { class: "msg", role: "status" });
      async function save() {
        try {
          for (var i = 0; i < fields.length; i++) {
            var f = fields[i];
            var d = f.date.value || null, v = f.verif.value;
            if (f.id) await A.update("v17_person_sacraments", "id=eq." + f.id, { event_date: d, verification_status: v, updated_at: new Date().toISOString() });
            else if (d || v !== "to_confirm") await A.insert("v17_person_sacraments", [{ person_id: p.id, sacrament: f.code, event_date: d, verification_status: v, created_by: ctx.userId }]);
          }
          st.mode = null; await load(); TT.toast("Historique enregistré.", "good");
        } catch (e) { msg.textContent = e.message || "Enregistrement impossible."; }
      }
      return h("section", { class: "card" }, h("h2", { text: "Historique religieux de " + fullName(p) }),
        h("div", { class: "grid2" }, fields.map(function (f) { return h("div", {}, h("h3", { text: f.label }), field("Date", f.date), field("Vérification", f.verif)); })),
        h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", text: "Enregistrer", onclick: save }),
          h("button", { type: "button", class: "btn ghost", text: "Annuler", onclick: function () { st.mode = null; draw(); } })), msg);
    }

    function viewDetail() {
      var p = byId(st.detail);
      if (!p) { st.detail = null; return viewMembres(); }
      var mi = activeMinister(p.id);
      var sacs = st.data.sacs.filter(function (s) { return s.person_id === p.id; });
      var editable = canEdit(p);
      var kids = st.data.people.filter(function (x) { return x.pere_id === p.id; });
      var head = [h("button", { type: "button", class: "btn ghost", text: "← Retour", onclick: function () { st.detail = null; st.mode = null; draw(); } })];
      if (st.mode && st.mode.kind === "person") return [head, formPerson(p)];
      if (st.mode && st.mode.kind === "ministry") return [head, formMinistry(p)];
      if (st.mode && st.mode.kind === "sacraments") return [head, formSacrament(p)];
      return [head,
        h("section", { class: "card profile" },
          avatar(p, " big"),
          h("h2", { text: fullName(p) }),
          h("p", { class: "muted", text: communityName(p.community_id) + " · " + (CATEGORY[p.categorie] || "") + (p.age_declare ? " · " + p.age_declare + " ans" : "") }),
          p.date_deces ? h("p", { class: "pill dec", text: "Décédé le " + fmt(p.date_deces) }) : null,
          p.pere_id && byId(p.pere_id) ? h("p", { text: "Enfant de " + fullName(byId(p.pere_id)) }) : null,
          kids.length ? h("p", { text: "Parent de : " + kids.map(fullName).join(", ") }) : null,
          p.telephone ? h("p", { text: "Téléphone : " + p.telephone }) : null,
          p.observation ? h("p", { class: "muted", text: p.observation }) : null,
          editable ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn", text: "Modifier", onclick: function () { st.mode = { kind: "person" }; draw(); } })) : null),
        h("section", { class: "card" }, h("h2", { text: "Ministère" }),
          mi ? h("p", { text: codeLabel(mi.ministry_code) + (mi.ordained_on ? " · ordonné le " + fmt(mi.ordained_on) : "") + (mi.note ? " · " + mi.note : "") }) : h("p", { class: "muted", text: "Aucun ministère enregistré." }),
          editable && !p.date_deces ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn", text: "Changer le ministère", onclick: function () { st.mode = { kind: "ministry" }; draw(); } })) : null),
        h("section", { class: "card" }, h("h2", { text: "Historique religieux" }),
          h("ol", { class: "timeline" }, SACRAMENTS.map(function (sc) {
            var s = sacs.find(function (x) { return x.sacrament === sc[0]; });
            return h("li", { class: s && s.event_date ? "done" : "" }, h("b", { text: sc[1] }),
              h("span", { text: (s && s.event_date ? fmt(s.event_date) : "Date non renseignée") + (s ? " · " + VERIF[s.verification_status] : "") }));
          })),
          editable ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn", text: "Saisir l'historique", onclick: function () { st.mode = { kind: "sacraments" }; draw(); } })) : null)];
    }

    function flat(list) {
      var out = [];
      (function walk(x) { if (x === null || x === undefined || x === false) return; if (Array.isArray(x)) x.forEach(walk); else out.push(x); })(list);
      return out;
    }

    function refresh() {
      if (!results) return draw();
      var view = st.tab === "serviteurs" ? viewServiteurs : st.tab === "orphelins" ? viewOrphelins : st.tab === "completer" ? viewACompleter : viewMembres;
      var nodes = flat(view());
      results.replaceChildren.apply(results, nodes);
    }

    function draw() {
      if (!st.data) return;
      var content;
      results = null;
      if (st.mode && st.mode.kind === "person" && !st.detail) content = [formPerson(null)];
      else if (st.detail) content = viewDetail();
      else if (st.tab === "tableau") content = viewTableau();
      else {
        results = h("div", { class: "results" });
        content = [filters(), results];
        refresh();
      }
      var nodes = flat([hero(), tabs(), content]);
      box.replaceChildren.apply(box, nodes);
    }

    if (!D.profile || !(isAdmin || myCom)) {
      box.replaceChildren(h("p", { class: "notice", text: "Cette rubrique est réservée à l'administrateur du district et aux responsables de communauté." }));
    } else if (!navigator.onLine) {
      box.replaceChildren(h("p", { class: "notice", text: "Une connexion Internet est nécessaire pour consulter les membres." }));
    } else {
      load();
    }
    return box;
  };
})();
