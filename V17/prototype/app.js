(() => {
  const labels = {
    accueil: ["Vue d’ensemble", "Une lecture claire de la vie du district, de ses communautés et de ses activités."],
    communautes: ["Communautés", "Huit espaces communautaires, un cadre commun et des responsabilités clairement délimitées."],
    fideles: ["Répertoire des fidèles", "Des fiches individuelles structurées, rattachées à leur communauté et protégées par des droits d’accès."],
    familles: ["Dossiers familiaux", "Des liens familiaux cohérents, sans exposer les informations sensibles à des personnes non autorisées."],
    activites: ["Activités", "Une vue organisée des activités, de leur préparation et de leurs rapports."],
    offrandes: ["Offrandes", "Un suivi limité aux offrandes, avec des montants et des devises conservés séparément."],
    commissions: ["Commissions", "Des espaces de travail dédiés, avec un circuit de compte rendu vers les autorités du district."]
  };
  const communities = ["Makambo 1","Makambo 2","Révélation","Règne","Source de vie","Tala-Tala 1","Tala-Tala 2","Temps"];
  const modules = {
    communautes: {
      kicker:"MAILLAGE DU DISTRICT", title:"Huit communautés. Une même vision.", description:"Chaque communauté dispose de son propre périmètre de travail. Les responsables ne consultent que les dossiers relevant de leur communauté.",
      cards: communities.map((name,i)=>({number:String(i+1).padStart(2,"0"),title:name,tag:"ESPACE COMMUNAUTAIRE",copy:"Répertoire, familles et activités de la communauté.",tone:["sand","blue","green"][i%3]})),
      note:"La vue consolidée du district ne donne pas automatiquement accès aux notes pastorales ni à l’ensemble des données personnelles."
    },
    fideles: {
      kicker:"RÉPERTOIRE", title:"Chaque fidèle, une fiche claire.", description:"Le futur répertoire réunira les informations administratives nécessaires, le rattachement communautaire et les liens vers le dossier familial autorisé.",
      cards:[{number:"01",title:"Identification",tag:"FICHE INDIVIDUELLE",copy:"Identité, coordonnées utiles et statut du dossier.",tone:"sand"},{number:"02",title:"Rattachement",tag:"COMMUNAUTÉ",copy:"Communauté de référence et historique administratif.",tone:"blue"},{number:"03",title:"Accès maîtrisés",tag:"CONFIDENTIALITÉ",copy:"Consultation limitée selon le rôle et le périmètre autorisé.",tone:"green"}],
      note:"Aucun nom réel, aucune photographie et aucune donnée de V16 ne sont chargés dans cette maquette."
    },
    familles: {
      kicker:"STRUCTURE FAMILIALE", title:"Relier les familles avec justesse.", description:"Les dossiers familiaux permettront de représenter les liens entre conjoints, parents, enfants et responsables légaux, sans déduire un lien non confirmé.",
      cards:[{number:"01",title:"Composition",tag:"MEMBRES",copy:"Personnes associées à un même foyer, après vérification.",tone:"sand"},{number:"02",title:"Liens déclarés",tag:"RELATIONS",copy:"Nature du lien et sens de la relation explicitement établis.",tone:"blue"},{number:"03",title:"Protection",tag:"ACCÈS RESTREINT",copy:"Visibilité limitée aux personnes habilitées pour ce dossier.",tone:"green"}],
      note:"Les informations familiales et pastorales ne seront jamais mises en cache hors ligne par défaut."
    },
    activites: {
      kicker:"VIE DU DISTRICT", title:"Préparer, suivre, rendre compte.", description:"Une organisation commune des activités du district et des communautés, depuis la préparation jusqu’au rapport final.",
      cards:[{number:"01",title:"Calendrier",tag:"PLANIFICATION",copy:"Dates, lieux, communautés concernées et responsables.",tone:"sand"},{number:"02",title:"Suivi",tag:"RÉALISATION",copy:"État d’avancement et éléments pratiques de coordination.",tone:"blue"},{number:"03",title:"Rapports",tag:"COMPTE RENDU",copy:"Transmission, contrôle et validation selon le circuit retenu.",tone:"green"}],
      note:"Les circuits de validation seront alignés sur les responsabilités confirmées, sans inventer de hiérarchie entre les autorités du district."
    },
    offrandes: {
      kicker:"GESTION DES OFFRANDES", title:"Un suivi précis, un périmètre maîtrisé.", description:"Le module couvre uniquement l’enregistrement et le suivi des offrandes. Il ne constitue pas une comptabilité générale.",
      cards:[{number:"01",title:"Enregistrement",tag:"SAISIE",copy:"Date, communauté, nature et montant de l’offrande.",tone:"sand"},{number:"02",title:"Devises distinctes",tag:"CDF / USD",copy:"Les montants en francs congolais et en dollars restent séparés.",tone:"blue"},{number:"03",title:"Consultation",tag:"SUIVI",copy:"Synthèses et historiques accessibles selon les autorisations.",tone:"green"}],
      note:"Aucune dépense, paie, dette, caisse générale ou opération bancaire n’entre dans le périmètre de V17."
    },
    commissions: {
      kicker:"ORGANISATION DES COMMISSIONS", title:"Des missions lisibles. Des comptes rendus utiles.", description:"Chaque commission dispose d’un espace de travail adapté à ses activités et transmet ses rapports directement aux autorités du district.",
      cards:[{number:"01",title:"Missions",tag:"ORGANISATION",copy:"Mandat, membres et activités de la commission.",tone:"sand"},{number:"02",title:"Travaux",tag:"SUIVI",copy:"Actions, échéances et documents de travail.",tone:"blue"},{number:"03",title:"Restitution",tag:"RAPPORT DIRECT",copy:"Compte rendu adressé au RD, au SRD et au C.O.",tone:"green"}],
      note:"Les responsables de commission ne sont pas placés sous la responsabilité des RC dans le circuit de rapport défini."
    }
  };
  const navItems = [...document.querySelectorAll("[data-view]")];
  const title = document.getElementById("pageTitle");
  const subtitle = document.getElementById("pageSubtitle");
  const crumb = document.getElementById("crumb");
  const toast = document.getElementById("toast");
  const stage = document.getElementById("moduleStage");
  const homeBlocks = [...document.querySelectorAll(".stats-grid,.content-grid,.lower-panel")];
  let toastTimer;
  function notify(message) {
    toast.textContent = message; toast.classList.add("show"); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }
  function renderModule(view) {
    const data = modules[view];
    if (!data) { stage.hidden = true; return; }
    stage.innerHTML = `
      <div class="module-banner module-${view}">
        <div class="module-banner-copy"><span class="module-kicker">${data.kicker}</span><h2>${data.title}</h2><p>${data.description}</p><span class="module-mark">DISTRICT DE TALA-TALA <b>·</b> V17</span></div>
        <div class="module-art" aria-hidden="true"><span class="art-ring ring-a"></span><span class="art-ring ring-b"></span><span class="art-monogram">${view==="offrandes"?"◇":view==="familles"?"⌂":view==="fideles"?"♙":view==="activites"?"▤":view==="commissions"?"✳":"◈"}</span></div>
      </div>
      <div class="module-section-head"><div><span class="eyebrow">REPÈRES DU MODULE</span><h3>Un fonctionnement pensé pour le terrain</h3></div><span class="module-demo-tag">APERÇU DE CONCEPTION</span></div>
      <div class="module-cards">${data.cards.map(card=>`<article class="module-card"><div class="module-card-top"><span class="module-number">${card.number}</span><span class="module-tone ${card.tone}"></span></div><span class="module-card-tag">${card.tag}</span><h3>${card.title}</h3><p>${card.copy}</p><span class="module-card-rule"></span></article>`).join("")}</div>
      <div class="module-note"><span class="module-note-icon">i</span><p><strong>Point de vigilance.</strong> ${data.note}</p></div>
      <div class="module-bottomline"><span>STRUCTURE FONCTIONNELLE V17</span><span>DONNÉES DE DÉMONSTRATION UNIQUEMENT</span></div>`;
    stage.hidden = false;
  }
  function navigate(view) {
    const content = labels[view]; if (!content) return;
    title.textContent = content[0]; subtitle.textContent = content[1]; crumb.textContent = content[0];
    document.querySelectorAll(".nav-item").forEach(item => {
      const active = item.dataset.view === view; item.classList.toggle("active",active);
      if(active)item.setAttribute("aria-current","page");else item.removeAttribute("aria-current");
    });
    homeBlocks.forEach(block => block.hidden = view !== "accueil");
    document.querySelector(".hero-art").hidden = view !== "accueil";
    renderModule(view);
    document.getElementById("sidebar").classList.remove("open");
    if (view !== "accueil") history.replaceState(null,"","#"+view); else history.replaceState(null,"","#accueil");
  }
  navItems.forEach(item => item.addEventListener("click",()=>{if(item.dataset.view)navigate(item.dataset.view);}));
  document.querySelectorAll("[data-community]").forEach(card=>card.addEventListener("click",()=>{navigate("communautes");notify("Aperçu de la communauté "+card.dataset.community+" — données fictives.");}));
  document.getElementById("dismissNotice").addEventListener("click",()=>{document.querySelector(".notice").hidden=true;});
  document.getElementById("mobileMenu").addEventListener("click",()=>{const sidebar=document.getElementById("sidebar");const opened=sidebar.classList.toggle("open");document.getElementById("mobileMenu").setAttribute("aria-expanded",String(opened));});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"){document.getElementById("sidebar").classList.remove("open");document.getElementById("mobileMenu").setAttribute("aria-expanded","false");}});
  const initial = location.hash.slice(1); if(labels[initial] && initial!=="accueil") navigate(initial);
})();