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

  M.build = function (ctx) {
    var h = ctx.h, A = ctx.A, TT = ctx.TT, D = ctx.D;
    var isAdmin = ctx.isAdmin;
    var myCom = D.profile && D.profile.community_id;
    var st = { tab: "tableau", q: "", com: "", data: null, detail: null, mode: null };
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

    function tabs() {
      var names = [["tableau", "Tableau"], ["serviteurs", "Serviteurs"], ["membres", "Membres"]];
      return h("div", { class: "toolbar", role: "group", "aria-label": "Vues des membres" }, names.map(function (t) {
        return h("button", { type: "button", class: "btn small" + (st.tab === t[0] ? " primary" : ""), "aria-pressed": String(st.tab === t[0]), text: t[1],
          onclick: function () { st.tab = t[0]; st.detail = null; st.mode = null; draw(); } });
      }));
    }

    function filters() {
      var sel = h("select", { "aria-label": "Communauté", onchange: function (e) { st.com = e.target.value; draw(); } },
        h("option", { value: "", text: "Toutes les communautés" }),
        (ctx.communities || []).map(function (c) { return h("option", { value: c.id, text: c.name, selected: c.id === st.com ? "selected" : null }); }));
      var q = h("input", { type: "search", placeholder: "Rechercher un nom…", value: st.q, "aria-label": "Rechercher un nom",
        oninput: function (e) { st.q = e.target.value; draw(); } });
      return h("div", { class: "toolbar" }, sel, q);
    }

    function inCom(c) { return !st.com || c === st.com; }
    function matches(p) { return !st.q || fullName(p).toLowerCase().indexOf(st.q.toLowerCase()) >= 0; }

    function viewTableau() {
      var people = st.data.people;
      var rows = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var mine = people.filter(function (p) { return p.community_id === c.id; });
        return { name: c.name,
          serv: st.data.ministers.filter(function (m) { return m.community_id === c.id && !byId(m.person_id).date_deces; }).length,
          mem: mine.filter(function (p) { return p.categorie === "membre" && !p.date_deces; }).length,
          orph: mine.filter(function (p) { return p.categorie === "orphelin" && !p.date_deces; }).length,
          dec: mine.filter(function (p) { return p.date_deces; }).length };
      });
      var tot = rows.reduce(function (a, r) { return { serv: a.serv + r.serv, mem: a.mem + r.mem, orph: a.orph + r.orph, dec: a.dec + r.dec }; }, { serv: 0, mem: 0, orph: 0, dec: 0 });
      function kpi(n, label) { return h("div", { class: "kpi" }, h("b", { text: String(n) }), h("span", { text: label })); }
      return [
        h("div", { class: "kpis" }, kpi(tot.serv, "Serviteurs en fonction"), kpi(tot.mem, "Membres"), kpi(tot.orph, "Orphelins"), kpi(tot.dec, "Décès enregistrés")),
        h("div", { class: "card", style: "padding:0;overflow-x:auto" }, h("table", {},
          h("thead", {}, h("tr", {}, h("th", { text: "Communauté" }), h("th", { class: "num", text: "Serviteurs" }), h("th", { class: "num", text: "Membres" }), h("th", { class: "num", text: "Orphelins" }), h("th", { class: "num", text: "Décédés" }))),
          h("tbody", {}, rows.map(function (r) {
            return h("tr", {}, h("td", { text: r.name }), h("td", { class: "num", text: String(r.serv) }), h("td", { class: "num", text: String(r.mem) }), h("td", { class: "num", text: String(r.orph) }), h("td", { class: "num", text: String(r.dec) }));
          })))),
      ];
    }

    function viewServiteurs() {
      var list = st.data.ministers.filter(function (m) { var p = byId(m.person_id); return p && !p.date_deces && inCom(m.community_id) && matches(p); });
      var codeOrder = {}; st.data.codes.forEach(function (c) { codeOrder[c.code] = c.sort_order; });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (m) { return m.community_id === c.id; })
          .sort(function (a, b) { return (codeOrder[a.ministry_code] - codeOrder[b.ministry_code]) || fullName(byId(a.person_id)).localeCompare(fullName(byId(b.person_id))); });
        if (!items.length) return null;
        return h("div", { class: "group" }, h("h3", { text: c.name + " · " + items.length + " serviteur(s)" }),
          h("div", { class: "card", style: "padding:0;overflow-x:auto" }, h("table", {},
            h("thead", {}, h("tr", {}, h("th", { text: "Nom" }), h("th", { text: "Ministère" }), h("th", { text: "Ordre" }), h("th", { text: "Téléphone" }), h("th", {}))),
            h("tbody", {}, items.map(function (m) {
              var p = byId(m.person_id); var code = st.data.codes.find(function (x) { return x.code === m.ministry_code; }) || {};
              return h("tr", {}, h("td", { text: fullName(p) }), h("td", { text: codeLabel(m.ministry_code) }), h("td", { text: LEVEL[code.level] || "" }), h("td", { text: p.telephone || "" }),
                h("td", {}, h("button", { type: "button", class: "btn small", text: "Ouvrir", onclick: function () { openDetail(p.id); } })));
            })))));
      }).filter(Boolean);
      return groups.length ? groups : [h("p", { class: "muted", text: "Aucun serviteur à afficher avec ces filtres." })];
    }

    function viewMembres() {
      var list = st.data.people.filter(function (p) { return inCom(p.community_id) && matches(p); });
      var groups = (ctx.communities || []).filter(function (c) { return inCom(c.id); }).map(function (c) {
        var items = list.filter(function (p) { return p.community_id === c.id; });
        if (!items.length) return null;
        return h("div", { class: "group" }, h("h3", { text: c.name + " · " + items.length + " personne(s)" }),
          h("div", { class: "card", style: "padding:0;overflow-x:auto" }, h("table", {},
            h("thead", {}, h("tr", {}, h("th", { text: "Nom" }), h("th", { text: "Catégorie" }), h("th", { text: "Âge" }), h("th", { text: "Situation" }), h("th", {}))),
            h("tbody", {}, items.map(function (p) {
              var tags = [];
              if (p.categorie === "orphelin") tags.push(h("span", { class: "pill orph", text: "Orphelin" }));
              if (p.date_deces) tags.push(h("span", { class: "pill dec", text: "Décédé le " + fmt(p.date_deces) }));
              if (p.pere_id && byId(p.pere_id)) tags.push(h("span", { class: "pill", text: "Enfant de " + fullName(byId(p.pere_id)) }));
              var mi = activeMinister(p.id); if (mi) tags.push(h("span", { class: "pill role", text: codeLabel(mi.ministry_code) }));
              return h("tr", {}, h("td", { text: fullName(p) }), h("td", { text: CATEGORY[p.categorie] || p.categorie }), h("td", { text: p.age_declare ? String(p.age_declare) : "" }),
                h("td", {}, tags), h("td", {}, h("button", { type: "button", class: "btn small", text: "Ouvrir", onclick: function () { openDetail(p.id); } })));
            })))));
      }).filter(Boolean);
      var add = (isAdmin || myCom) ? h("button", { type: "button", class: "btn primary", text: "Nouveau membre", onclick: function () { st.mode = { kind: "person", id: null }; draw(); } }) : null;
      return [h("div", { class: "actions" }, add)].concat(groups.length ? groups : [h("p", { class: "muted", text: "Aucun membre à afficher avec ces filtres." })]);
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
        h("section", { class: "card" },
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
          h("table", {}, h("tbody", {}, SACRAMENTS.map(function (sc) {
            var s = sacs.find(function (x) { return x.sacrament === sc[0]; });
            return h("tr", {}, h("td", { text: sc[1] }), h("td", { text: s && s.event_date ? fmt(s.event_date) : "Non renseigné" }), h("td", { text: s ? VERIF[s.verification_status] : "—" }));
          }))),
          editable ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn", text: "Saisir l'historique", onclick: function () { st.mode = { kind: "sacraments" }; draw(); } })) : null)];
    }

    function flat(list) {
      var out = [];
      (function walk(x) { if (x === null || x === undefined || x === false) return; if (Array.isArray(x)) x.forEach(walk); else out.push(x); })(list);
      return out;
    }

    function draw() {
      if (!st.data) return;
      var content;
      if (st.mode && st.mode.kind === "person" && !st.detail) content = [formPerson(null)];
      else if (st.detail) content = viewDetail();
      else if (st.tab === "serviteurs") content = [filters()].concat(viewServiteurs());
      else if (st.tab === "membres") content = [filters()].concat(viewMembres());
      else content = viewTableau();
      var nodes = flat([h("div", { class: "title-row" }, h("h2", { text: "Membres et serviteurs" })), tabs(), content]);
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
