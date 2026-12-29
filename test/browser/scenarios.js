const B = require("../browser.js");
const { phone, room, playUntil, phase, click, has, shot, ok, until, wait, toggle } = B;
const start = (h) => click(h, '[data-a="start"]');
const short = (h) => click(h, '[data-a="short"]');

// Partie complète à 7 avec toutes les surprises, et un écran de télé
exports.partie = async () => {
  const { host, l, code } = await room(7, { settings: async (h) => {
    await short(h);
    for (const k of ["runoff", "events", "jobs", "circle", "turns", "secretVote"]) await toggle(h, k);
    await shot(h, "salle");
  } });
  const tv = await phone("", { viewport: { width: 1280, height: 720 } });
  await tv.goto(B.base() + "?tv=" + code);
  await click(tv, '[data-a="tv-start"]');
  await until(() => has(tv, ".tv-join"), "la télé affiche le code");
  await shot(tv, "tele-salle");
  await start(host);
  await until(async () => (await phase(l[3])) !== "lobby", "la partie démarre");
  await shot(l[3], "carte");
  const seen = {};
  const fin = await playUntil(l, async () => {
    const f = await phase(host);
    const st = await l[2].evaluate(() => (document.querySelector("#view .speaker") ? "parole" : document.querySelector("#view .vote") ? "vote" : document.querySelector("#view .verdict") ? "verdict" : document.querySelector("#view .ghost") ? "fantome" : document.body.dataset.phase));
    if (!seen[st]) { seen[st] = 1; await shot(l[2], "jeu-" + st); await shot(tv, "tele-" + st); }
    return f === "end";
  }, 400000);
  ok(fin, "la partie va jusqu'au bout");
  await shot(host, "fin"); await shot(tv, "tele-fin");
  await click(host, '[data-a="again"]');
  await until(async () => (await phase(l[1])) !== "end", "une nouvelle partie s'enchaîne");
};

// Le téléphone de l'hôte se ferme en pleine partie : un autre reprend tout seul
exports.hoteferme = async () => {
  const { host, l } = await room(6, { settings: short });
  await start(host);
  await playUntil(l, async () => (await phase(l[1])) === "night", 30000);
  const role = await l[1].evaluate(() => (document.querySelector("#view") || {}).innerText);
  await wait(2500);
  await host.context().close();
  const rest = l.slice(1);
  await until(async () => { for (const p of rest) if (await has(p, "#takeover")) return true; }, "les autres voient que l'hôte ne répond plus", 25000);
  for (const p of rest) if (await has(p, "#takeover")) { await shot(p, "hote-absent"); break; }
  await until(async () => { for (const p of rest) if (await has(p, '[data-a="hostmenu"]')) return true; }, "un autre téléphone devient l'hôte", 60000);
  const fin = await playUntil(rest, async () => (await phase(rest[0])) === "end" && (await phase(rest[4])) === "end", 240000);
  ok(fin, "la partie continue jusqu'à la fin sans l'ancien hôte");
};

// L'hôte confie la partie, puis recharge sa page et revient en simple joueur
exports.confier = async () => {
  const { host, l } = await room(5, { settings: short });
  await start(host);
  await playUntil(l, async () => (await phase(l[1])) === "night", 30000);
  await wait(1500);
  await click(host, '[data-a="hostmenu"]');
  await click(host, '[data-a="sheet"][data-v="give"]');
  await shot(host, "confier");
  await click(host, '[data-a="give"]');
  await until(async () => !(await has(host, '[data-a="hostmenu"]')), "l'hôte n'a plus la main");
  await until(async () => { for (const p of l.slice(1)) if (await has(p, '[data-a="hostmenu"]')) return true; }, "un autre l'a reçue");
  await host.reload();
  await until(async () => (await phase(host)) !== "home", "l'ancien hôte revient dans la partie");
  ok(await playUntil(l, async () => (await phase(l[0])) === "end" && (await phase(l[4])) === "end", 240000), "la partie se termine");
};

// Un joueur perd le réseau : le jeu avance sans lui, puis il revient
exports.absent = async () => {
  const { host, l } = await room(6, { settings: short });
  await start(host);
  await playUntil(l, async () => (await phase(l[1])) === "night", 30000);
  await l[5].context().close();
  await until(() => has(host, ".away"), "l'hôte voit le joueur déconnecté", 40000);
  await shot(host, "absent");
  await click(host, '[data-a="away-out"]');
  ok(await playUntil(l.slice(0, 5), async () => (await phase(host)) === "end", 240000), "la partie continue sans lui");
};

// Mode colo, même écran de nuit pour tous et fausse action
exports.nuit = async () => {
  const { host, l } = await room(5, { settings: async (h) => { await short(h); for (const k of ["sameNight", "decoy", "soft", "silent"]) await toggle(h, k); } });
  await start(host);
  await playUntil(l, async () => has(l[1], "body.same .act"), 60000);
  const looks = new Set();
  for (const p of l) looks.add(await p.evaluate(() => { const a = document.querySelector("#view .act"); return a ? [a.querySelectorAll(".tile").length, getComputedStyle(a.querySelector(".act-head")).backgroundColor, [...a.querySelectorAll(".act-head img")].some((i) => i.offsetWidth)].join() : "aucun"; }));
  await shot(l[1], "nuit-pareille-1"); await shot(l[2], "nuit-pareille-2");
  ok(looks.size === 1, "les écrans de nuit se ressemblent : " + [...looks].join(" / "));
  ok(await playUntil(l, async () => (await phase(host)) === "end", 240000), "la partie se termine");
};

// Un seul téléphone, prénoms envoyés par LEONE
exports.unseul = async () => {
  const p = await phone("");
  await p.goto(B.base() + "?joueurs=Ana,Bob,Chlo%C3%A9,%3Cb%3Ex,Dan,Eva&retour=leone");
  ok(!(await p.evaluate(() => location.search)), "les prénoms sont retirés de l'adresse");
  ok(await has(p, 'a[href*="portfolio"]'), "retour vers la soirée LEONE");
  await shot(p, "accueil-leone");
  await p.context().setOffline(true);
  await click(p, '[data-a="local"]');
  ok((await p.locator(".local .pl").count()) === 6 && !(await p.locator(".local .pl b").count()), "les 6 prénoms sont repris en texte simple");
  await shot(p, "seul-reglages");
  await click(p, '[data-a="l-start"]');
  let n = 0, seen = {};
  while (!(await has(p, ".local .end")) && n++ < 900) {
    const k = await p.evaluate(() => { const v = document.querySelector("#view"); return v.querySelector('[data-a="l-open"]') ? "passe" : v.querySelector(".deal") ? "carte" : v.querySelector(".act") ? "nuit" : v.querySelector(".vote") ? "vote" : v.querySelector(".dawn") ? "aube" : "autre"; });
    if (!seen[k]) { seen[k] = 1; await shot(p, "seul-" + k); }
    await p.evaluate(() => {
      const q = (s) => [...document.querySelectorAll("#view " + s)].find((e) => !e.disabled);
      const all = [...document.querySelectorAll('#view .tile[data-a="l-sel"]:not(.sel)')].filter((e) => !e.disabled);
      const go = q('[data-a="l-open"]') || q('[data-a="l-hide"]');
      if (go) return go.click();
      if (all.length && (!(q('[data-a="l-ok"]') || q('[data-a="l-shoot"]') || q('[data-a="l-vote"]')) || (q('[data-a="l-vote"]') && !document.querySelector("#view .tile.sel")))) return all[Math.floor(Math.random() * all.length)].click();
      (q('[data-a="l-ok"]') || q('[data-a="l-shoot"]') || q('[data-a="l-vote"]') || q('[data-a="l-next"]')).click();
    });
    await wait(30);
  }
  ok(await has(p, ".local .end"), "partie complète sans Internet");
  await shot(p, "seul-fin");
};

// Cartes à imprimer
exports.impression = async () => {
  const p = await phone("", { viewport: { width: 900, height: 1200 } });
  await p.goto(B.base());
  await click(p, '[data-a="print"]');
  ok((await p.locator(".pr-card").count()) >= 19, "une carte par rôle");
  await shot(p, "impression");
  const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true, path: process.env.SHOTS ? process.env.SHOTS + "/cartes.pdf" : undefined });
  ok(pdf.length > 20000, "le PDF se fabrique");
};

// Narrateur : vue réduite, avertissement en cas d'oubli, retour en arrière, rôle inventé
exports.narrateur = async () => {
  const { host, l } = await room(7, { settings: async (h) => {
    await h.locator('[data-a="cust-new"]').evaluate((e) => e.click());
    await h.locator("#custName").evaluate((e) => { e.value = "<i>Barde"; e.dispatchEvent(new Event("input", { bubbles: true })); });
    await click(h, '[data-a="cust-save"]');
    await until(async () => (await h.locator(".role-row").allInnerTexts()).some((s) => s.includes("Barde")), "le rôle inventé apparaît dans la composition");
    await h.locator('select[data-a="narr"]').evaluate((e) => { e.value = [...e.options].map((o) => o.value).filter((v) => v)[0]; e.dispatchEvent(new Event("change", { bubbles: true })); });
    await shot(h, "rôle-inventé");
  } });
  await start(host);
  let nar = null;
  await until(async () => { for (const p of l) if (await p.evaluate(() => document.body.classList.contains("is-narr"))) { nar = p; return true; } }, "le narrateur a son écran");
  const rest = l.filter((p) => p !== nar);
  await playUntil(rest, async () => (await phase(nar)) === "night", 40000);
  await shot(nar, "narrateur");
  const step = () => nar.evaluate(() => { const e = document.querySelector(".step-name, .mini-top"); return e ? e.innerText.replace(/\s+/g, " ") : ""; });
  await click(nar, '[data-a="nskip"]');
  await until(() => has(nar, '[data-a="nundo"]:not([disabled])'), "l'annulation devient possible");
  const seen = await step();
  await click(nar, '[data-a="nskip"]'); await wait(500);
  await click(nar, '[data-a="nskip"]'); await wait(500);
  if (await has(nar, ".alert")) await shot(nar, "narrateur-oubli");
  const later = await step();
  await click(nar, '[data-a="nundo"]'); await wait(700);
  ok((await step()) !== later || seen === later, `« Annuler » revient en arrière (${later} puis ${await step()})`);
  await click(nar, '[data-a="mini"]');
  await until(() => has(nar, ".narr-mini"), "la vue réduite s'affiche");
  await shot(nar, "narrateur-mini");
  let i = 0;
  ok(await playUntil(rest, async () => { if (i++ % 6 === 5) await nar.evaluate(() => { const b = document.querySelector('[data-a="nskip"]'); if (b) b.click(); }); return (await phase(nar)) === "end"; }, 240000), "la partie se termine");
  await shot(nar, "narrateur-fin");
};

// Très grand groupe : deux villages, puis tout le monde se retrouve
exports.villages = async () => {
  const { host, l } = await room(8, { settings: (h) => click(h, '[data-a="split"][data-v="2"]') });
  const codes = async () => new Set(await Promise.all(l.map((p) => p.locator(".tb-code").innerText().catch(() => ""))));
  await until(async () => { const c = await codes(); return c.size === 2 && !c.has(""); }, "les joueurs sont répartis dans deux villages", 30000);
  await until(async () => (await host.locator(".plist .pl").count()) === 4, "quatre joueurs restent dans le premier", 15000);
  await shot(host, "villages");
};

// Soirée programmée : la partie s'ouvre à l'heure et les inscrits entrent tout seuls
exports.soiree = async () => {
  const url = B.base() + "?soiree=demo-1&titre=Soir%C3%A9e%20loups&heure=" + encodeURIComponent(new Date(Date.now() + 9000).toISOString());
  const org = await phone("Orga"), inv = await phone("Inv");
  for (const p of [org, inv]) { await p.goto(url); await p.fill("#nameIn", p.who); }
  await shot(org, "soiree");
  await click(inv, '[data-a="soir-join"]');
  await click(org, '[data-a="soir-open"]');
  await until(() => has(org, ".code-tiles"), "la partie s'ouvre à l'heure", 25000);
  await until(async () => (await org.locator(".plist .pl").count()) === 2, "l'invité est entré tout seul", 25000);
};

// Un PC crée la partie, présente et raconte ; tout le monde joue sur son téléphone
exports.presentation = async () => {
  const pc = await phone("PC", { viewport: { width: 1366, height: 768 } });
  await pc.context().addInitScript(() => { window.__said = []; const S = window.speechSynthesis; if (S) S.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; });
  await pc.goto(B.base());
  await shot(pc, "pc-accueil");
  await click(pc, '[data-a="create-show"]');
  await until(() => has(pc, ".tv-join"), "le PC affiche le code");
  const code = (await pc.locator(".tb-code").innerText()).trim(), l = [];
  for (let i = 1; i <= 5; i++) {
    const p = await phone("J" + i);
    await p.context().addInitScript(() => { window.__said = []; const S = window.speechSynthesis; if (S) S.speak = (u) => window.__said.push(u.text); });
    await p.goto(B.base() + "?c=" + code); await p.fill("#nameIn", "J" + i); await click(p, '[data-a="join"]'); l.push(p);
  }
  await until(async () => (await pc.locator(".tv .pl").count()) === 5, "5 joueurs, le PC ne compte pas");
  await short(pc);
  await shot(pc, "pc-salle"); await shot(l[0], "pc-salle-telephone");
  await start(pc);
  const leak = [], seen = {};
  const fin = await playUntil(l, async () => {
    const f = await phase(pc);
    const s = await pc.evaluate(() => ({ f: document.body.dataset.phase, role: document.querySelectorAll("#view .tvp:not(.dead) .tvp-role").length, ghost: !!document.querySelector("#view .journal, #view .narr, .chat") }));
    if (s.f !== "end" && (s.role || s.ghost)) leak.push(s.f);
    if (!seen[f]) { seen[f] = 1; await shot(pc, "pc-" + f); }
    return f === "end";
  }, 300000);
  ok(fin, "la partie s'enchaîne toute seule jusqu'au bout");
  ok(!leak.length, "aucun rôle caché montré sur le PC");
  await shot(pc, "pc-fin");
  const said = await pc.evaluate(() => window.__said.filter((s) => s.trim()));
  ok(said.length > 8, `le PC a raconté (${said.length} phrases)`);
  for (const p of l) if ((await p.evaluate(() => window.__said.filter((s) => s.trim()).length))) throw new Error("un téléphone a parlé aussi");
  ok(true, "les téléphones se taisent");
  await click(pc, '[data-a="again"]');
  await until(async () => (await phase(l[1])) !== "end", "revanche lancée depuis le PC");
};

// Le PC qui présente se ferme : un téléphone reprend la partie et la narration
exports.pcferme = async () => {
  const pc = await phone("PC", { viewport: { width: 1366, height: 768 } });
  await pc.goto(B.base());
  await click(pc, '[data-a="create-show"]');
  await until(() => has(pc, ".tv-join"), "le PC affiche le code");
  const code = (await pc.locator(".tb-code").innerText()).trim(), l = [];
  for (let i = 1; i <= 4; i++) {
    const p = await phone("J" + i);
    await p.context().addInitScript(() => { window.__said = []; const S = window.speechSynthesis; if (S) S.speak = (u) => window.__said.push(u.text); });
    await p.goto(B.base() + "?c=" + code); await p.fill("#nameIn", "J" + i); await click(p, '[data-a="join"]'); l.push(p);
  }
  await until(async () => (await pc.locator(".tv .pl").count()) === 4, "4 joueurs");
  await short(pc); await start(pc);
  await playUntil(l, async () => (await phase(l[1])) === "night", 30000);
  await wait(2500);
  await pc.context().close();
  let h = null;
  await until(async () => { for (const p of l) if (await has(p, '[data-a="hostmenu"]')) { h = p; return true; } }, "un téléphone reprend la partie", 60000);
  await playUntil(l, async () => (await h.evaluate(() => window.__said.filter((s) => s.trim()).length)) > 0, 60000);
  ok((await h.evaluate(() => window.__said.filter((s) => s.trim()).length)) > 0, "ce téléphone raconte à la place du PC");
};

// Cupidon et le maire avec un PC qui présente et des iPhone (aucune vibration)
exports.amoureux = async () => {
  const pc = await phone("PC", { viewport: { width: 1920, height: 1080 } });
  await pc.goto(B.base()); await click(pc, '[data-a="create-show"]');
  await until(() => has(pc, ".tv-join"), "le PC affiche le code");
  const code = (await pc.locator(".tb-code").innerText()).trim(), l = [];
  const noms = ["Ana", "Bob", "Chloé", "David", "Emma", "Farid", "Gina", "Hugo"];
  for (const n of noms) {
    const p = await phone(n);
    await p.context().addInitScript(() => { delete Navigator.prototype.vibrate; });
    await p.goto(B.base() + "?c=" + code); await p.fill("#nameIn", n);
    await click(p, '[data-a="join"]'); l.push(p);
  }
  await until(async () => (await pc.locator(".tv .pl").count()) === 8, "8 joueurs");
  if (!(await pc.locator('[data-a="role"][data-v="cupid"][data-d="1"][disabled]').count())) {
    await click(pc, '[data-a="role"][data-v="villager"][data-d="-1"]'); await click(pc, '[data-a="role"][data-v="cupid"][data-d="1"]');
  }
  await until(async () => (await l[0].locator(".cards-fold[open] .gcard p").count()) > 6, "les joueurs lisent les cartes de la partie avant de commencer");
  await l[0].locator(".cards-fold").evaluate((e) => e.scrollIntoView()); await shot(l[0], "am-cartes");
  await until(() => has(pc, '[data-k2="mayorSec"]'), "la durée de l'élection se règle");
  await start(pc);
  ok(await playUntil(l, async () => (await l[0].locator(".secret").count()) > 0, 90000), "tout le monde regarde son téléphone");
  await until(async () => (await Promise.all(l.map((p) => has(p, ".secret")))).every(Boolean), "le même écran partout");
  const vus = await Promise.all(l.map((p) => p.locator("#view .stage").innerHTML()));
  ok(new Set(vus.map((h) => h.replace(/am-\w+/g, ""))).size === 1, "écrans fermés identiques, rien ne trahit les amoureux");
  await shot(l[0], "am-ferme"); await shot(pc, "am-pc-secret");
  let amoureux = 0;
  for (const p of l) {
    await p.locator(".secret").dispatchEvent("pointerdown");
    const oui = /❤️/.test(await p.locator(".secret").innerText()); if (oui) amoureux++;
    if (oui && amoureux === 1) await shot(p, "am-ouvert"); else if (!oui && p === l[l.length - 1]) await shot(p, "am-non");
    await p.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup")));
    if (/❤️/.test(await p.locator(".secret").innerText())) throw new Error("le secret reste affiché");
  }
  ok(amoureux === 2, "deux amoureux prévenus sans vibration");
  const secs = {};
  const jour = await playUntil(l, async () => {
    const k = await pc.evaluate(() => { const e = document.querySelector(".tv-big"); return e ? e.dataset.k : ""; });
    if (k && !secs[k]) { secs[k] = 1; if (/mayor|vote|dawn|verdict|discuss/.test(k)) { await shot(pc, "am-pc-" + k.slice(4)); } }
    if (/mayor|vote/.test(k) && !secs[k + "n"] && (await pc.locator(".tvr").count()) >= 2) { secs[k + "n"] = 1; await shot(pc, "am-pc-" + k.slice(4) + "-voix"); await shot(l[1], "am-tel-" + k.slice(4)); }
    return (secs["tvb-verdict"] && k !== "tvb-verdict") || (await phase(pc)) === "end";
  }, 200000);
  ok(jour && secs["tvb-mayor"], "élection du maire puis vote montrés sur le PC");
};
