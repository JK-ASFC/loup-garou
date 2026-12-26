/* =============================================================
   Loup Garou — à imprimer : cartes, aide des rôles, feuille du
   narrateur. Avec une partie ouverte, seulement sa composition ;
   sinon une carte de chaque rôle.
   ============================================================= */
(function () {
  "use strict";
  const ONCE = ["cupid", "lovers", "sister", "brother", "wildchild"];

  function open(x) {
    const { t, esc, LG, settings } = x;
    const all = LG.ROLE_ORDER.concat(LG.CUSTOM_IDS.filter((r) => x.custom(r)));
    const n = (r) => (settings ? settings.roles[r] || 0 : (LG.ROLES[r] && LG.ROLES[r].group) || 1);
    const list = settings && Object.values(settings.roles).some(Boolean) ? all.filter((r) => n(r) > 0) : all;
    const cards = list.flatMap((r) => Array(Math.max(1, n(r))).fill(r));
    const has = (k) => k === "lovers" ? list.includes("cupid") : k === "charmed" ? list.includes("piper") : k === "wolves" ? list.includes("wolf") : list.includes(k);
    const night = LG.NIGHT_ORDER.filter(has);
    const label = (k) => (LG.ROLES[k] || x.custom(k) ? x.roleName(k) : t("step." + k));
    const call = (k) => (x.custom(k) ? t("n.call.custom", { role: x.roleName(k) }) : t("n.call." + k));
    const cols = t("print.cols").split("|");
    const rows = Math.max(cards.length, 8);

    const d = document.createElement("div");
    d.id = "print";
    d.innerHTML = `<div class="pr-bar"><button class="btn btn-gold" data-p="go">🖨️ ${esc(t("print.go"))}</button><button class="btn" data-p="close">✕ ${esc(t("ui.close"))}</button></div>
      <section><h1>🐺 ${esc(t("print.title"))}</h1><div class="pr-cards">${cards.map((r) => `<div class="pr-card" style="--rc:${x.meta(r).color}"><img src="${x.art(r)}" alt=""><b>${esc(x.roleName(r))}</b><small>${esc(t("team." + x.meta(r).team))}</small><p>${esc(x.roleDesc(r))}</p></div>`).join("")}</div></section>
      <section class="pr-page"><h1>${esc(t("print.aid"))}</h1><div class="pr-aid">${list.map((r) => `<div><img src="${x.art(r)}" alt=""><p><b>${esc(x.roleName(r))}</b> (${esc(t("team." + x.meta(r).team))})<br>${esc(x.roleDesc(r))}<br><i>🎯 ${esc(x.goal(r))}</i></p></div>`).join("")}</div></section>
      <section class="pr-page"><h1>${esc(t("print.narr"))}</h1><h2>${esc(t("print.order"))}</h2><ol>${night.map((k) => `<li>☐ <b>${esc(label(k))}</b>${ONCE.includes(k) ? ` (${esc(t("print.first"))})` : ""} · ${esc(call(k))}</li>`).join("")}</ol>
        <table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${Array(rows).fill("<tr><td></td><td></td><td>☐</td><td></td></tr>").join("")}</tbody></table></section>`;
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-p]");
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.p === "go") window.print();
      else { d.remove(); document.body.classList.remove("printing"); }
    });
    const old = document.getElementById("print");
    if (old) old.remove();
    document.body.appendChild(d);
    document.body.classList.add("printing");
    d.scrollTop = 0;
  }
  window.LGPrint = { open };
})();
