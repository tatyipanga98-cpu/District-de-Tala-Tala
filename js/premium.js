/* Habillage « premium » : rosace des huit communautés et accueil après connexion. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  /* Huit rayons, un par communauté, autour du sceau du district. */
  function rays() {
    var svg = el("svg", { class: "rays", viewBox: "-200 -200 400 400", "aria-hidden": "true", focusable: "false" });
    [118, 150, 186].forEach(function (r, i) { el("circle", { r: r, class: "orbit o" + i }, svg); });
    for (var i = 0; i < 8; i++) {
      var g = el("g", { transform: "rotate(" + (i * 45 + 22.5) + ")" }, svg);
      el("path", { class: "beam b" + i, d: "M0 -112 L-13 -230 L13 -230 Z" }, g);
      el("circle", { class: "star s" + i, cx: "0", cy: "-150", r: "4.5" }, g);
    }
    return svg;
  }
  function welcome(text) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var o = document.createElement("div");
    o.className = "welcome"; o.setAttribute("aria-hidden", "true");
    var stage = document.createElement("div"); stage.className = "stage"; stage.appendChild(rays());
    var seal = document.createElement("img"); seal.className = "seal"; seal.src = "icons/logo.png"; seal.alt = ""; stage.appendChild(seal);
    var t = document.createElement("p"); t.textContent = text;
    var s = document.createElement("small"); s.textContent = "District de Tala-Tala";
    o.append(stage, t, s);
    function close() { o.classList.add("out"); setTimeout(function () { o.remove(); }, 500); }
    o.addEventListener("click", close);
    document.body.appendChild(o);
    setTimeout(close, 2300);
  }
  window.TTPremium = { rays: rays, welcome: welcome };
})();
