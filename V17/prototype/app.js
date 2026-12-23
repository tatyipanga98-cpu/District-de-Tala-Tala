(() => {
  const labels = {
    accueil: ["Vue d’ensemble", "Une lecture claire de la vie du district, de ses communautés et de ses activités."],
    communautes: ["Communautés", "Les huit communautés du district, présentées dans un espace de démonstration."],
    fideles: ["Répertoire des fidèles", "La future recherche et les fiches individuelles seront accessibles dans cet espace."],
    familles: ["Dossiers familiaux", "Une représentation des liens familiaux, avec des autorisations propres à chaque dossier."],
    activites: ["Activités", "Le suivi des activités et des rapports communautaires sera organisé ici."],
    offrandes: ["Offrandes", "Un module consacré exclusivement à la saisie et au suivi des offrandes."],
    commissions: ["Commissions", "Les espaces de travail des commissions et leurs comptes rendus."]
  };
  const navItems = [...document.querySelectorAll("[data-view]")];
  const title = document.getElementById("pageTitle");
  const subtitle = document.getElementById("pageSubtitle");
  const crumb = document.getElementById("crumb");
  const toast = document.getElementById("toast");
  let toastTimer;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function navigate(view) {
    const content = labels[view];
    if (!content) return;
    title.textContent = content[0];
    subtitle.textContent = content[1];
    crumb.textContent = content[0];
    document.querySelectorAll(".nav-item").forEach(item => {
      const active = item.dataset.view === view;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    document.getElementById("sidebar").classList.remove("open");
    if (view !== "accueil") notify("Espace « " + content[0] + " » : écran de démonstration, non connecté aux données.");
  }

  navItems.forEach(item => item.addEventListener("click", () => {
    if (item.dataset.view) navigate(item.dataset.view);
  }));

  document.querySelectorAll("[data-community]").forEach(card => {
    card.addEventListener("click", () => notify("Communauté « " + card.dataset.community + " » — aperçu fictif uniquement."));
  });

  document.getElementById("dismissNotice").addEventListener("click", () => {
    document.querySelector(".notice").hidden = true;
  });

  document.getElementById("mobileMenu").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") document.getElementById("sidebar").classList.remove("open");
  });
})();