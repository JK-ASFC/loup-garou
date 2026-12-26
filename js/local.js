/* =============================================================
   Loup Garou — un seul téléphone, sans Internet
   Le téléphone passe de main en main : chacun regarde sa carte, puis
   joue sa nuit en secret. Les villageois ont aussi un choix (factice)
   pour que personne ne devine qui a un pouvoir.
   ============================================================= */
(function () {
  "use strict";
  const KEY = "lg.local";
  let x = null, L = null, E = null;
  const LG = window.LG;
  const roleList = () => LG.ROLE_ORDER.filter((r) => r !== "girl"); // la petite fille n'a pas de sens ici

  const save = () => x.store.set(KEY, L && L.stage !== "setup" ? L : { stage: "setup", names: L.names, set: L.set, at: Date.now() });
  const g = () => L.S.g;
  const pname = (id) => { const p = L.S.players.find((q) => q.id === id); return p ? p.name : "?"; };
  const t = (k, p) => x.t(k, p), esc = (s) => x.esc(s);
  const pub = () => (L && L.S && L.stage !== "setup" ? E.pub() : null);
  const tell = (k, base) => window.LGStory.line(k, pub(), base, () => null);

  function engine() { E = new LG.Engine(L.S); }
  function fresh(names) { return { stage: "setup", names, set: { auto: true, roles: {}, story: "classic", age: "all", soft: false } }; }

  function open(guests) {
    if (L) return;
    const old = x.store.get(KEY, null);
    L = old && old.names ? old : fresh([]);
    if (L.stage !== "setup") engine();
    x.LG = LG;
    apply();
    if (guests.length && (L.stage === "setup" || confirm(t("local.replace")))) {
      if (L.stage !== "setup") L = Object.assign(fresh([]), { set: L.set });
      const l = []; guests.slice(0, LG.MAX_PLAYERS).forEach((n) => add(l, n));
      L.names = l; save();
    }
  }
  const apply = () => window.LGI18n.soft(!!L.set.soft);
  function add(list, name) {
    name = String(name).replace(/\s+/g, " ").trim().slice(0, 18);
    if (!name || list.length >= LG.MAX_PLAYERS) return;
    let n = name, i = 2;
    while (list.some((y) => y.toLowerCase() === n.toLowerCase())) n = name.slice(0, 15) + " " + i++;
    list.push(n);
  }
  function roles() {
    if (!L.set.auto) return L.set.roles;
    const r = LG.autoRoles(L.names.length);
    r.villager += r.girl; r.girl = 0;
    return r;
  }
  const total = (r) => Object.values(r).reduce((a, b) => a + b, 0);

  /* ---------- Déroulement ---------- */
  function start() {
    const S = LG.newState("LOCAL", { id: "j0" });
    const last = L.last || {};
    L.S = S; engine();
    L.names.forEach((n, i) => E.join({ id: "j" + i, name: n, av: ["🐺", "🦊", "🐻", "🦉", "🐗", "🦌", "🐇", "🦇", "🐸", "🐴", "🐮", "🐷", "🐔", "🦄", "🐲", "👻", "🎃", "🧙", "🧛", "🤠", "👑", "🌙", "⭐", "🔥", "🍄", "🌻", "🍀", "🎭", "💀", "🐙"][i % 30], col: ["#e63946", "#f4a261", "#2a9d8f", "#4cc9f0", "#7209b7", "#f72585", "#57cc99", "#c8a24a"][i % 8] }));
    // noms gardés tels quels d'une partie à l'autre : le rôle précédent est connu par nom
    S.players.forEach((p) => { if (last[p.name]) S.last[p.id] = last[p.name]; });
    Object.assign(S.settings, { auto: false, roles: Object.assign({}, roles()), narrator: "table", manual: true, voice: "host", mayor: false, circle: true, seats: S.players.map((p) => p.id), story: L.set.story, age: L.set.age, soft: L.set.soft });
    E.start("j0");
    const bad = S.toasts.j0;
    if (!S.g) return x.toast(t(bad.k, bad.p));
    L.last = {}; S.players.forEach((p) => (L.last[p.name] = S.g.roles[p.id]));
    L.stage = "deal"; L.i = 0; L.open = false; L.plan = {};
    x.keepAwake(true);
  }
  const passers = () => g().seat.filter((id) => g().alive[id]);
  // Choix à demander cette nuit à ce joueur, dans l'ordre des étapes
  function asks(id) {
    return g().queue.filter((q) => q.t !== "fake" && q.t !== "dawn" && !LG.MEET.includes(q.t) && E.actors({ t: q.t, data: {} }).includes(id)).map((q) => q.t);
  }
  function toNight() { L.stage = "night"; L.i = 0; L.open = false; L.plan = {}; L.ask = 0; L.sel = []; L.res = null; x.A.setAmbient("night"); }
  function sync() {
    const S = L.S;
    if (S.phase === "night") return toNight();
    L.stage = S.phase === "end" ? "end" : "day";
    L.sel = [];
    if (S.phase === "end") { x.keepAwake(false); x.A.setAmbient("lobby"); x.A.play("win"); }
    else x.A.setAmbient("day");
    if (S.g.step.t === "discuss") L.until = Date.now() + S.settings.discussSec * 1000;
  }
  function next() { E.skip(); sync(); }

  /* ---------- Écrans ---------- */
  const face = (id, cls) => { const p = L.S.players.find((q) => q.id === id); return `<span class="av ${cls || ""}" style="--c:${esc(p.col)}">${esc(p.av)}</span>`; };
  const tile = (id, o) => `<button class="tile ${o.sel ? "sel" : ""} ${o.dis ? "dis" : ""} ${g().alive[id] ? "" : "dead"}" ${o.dis ? "disabled" : `data-a="${o.a || "l-sel"}" data-id="${id}"`} data-k="lt-${id}">${face(id)}<span class="t-name">${esc(pname(id))}</span>${o.badge ? `<span class="t-badges">${o.badge}</span>` : ""}${o.role ? `<span class="t-role"><img src="${x.art(o.role)}" alt="">${esc(x.roleName(o.role))}</span>` : ""}</button>`;
  const big = (a, label, dis) => `<button class="btn btn-big btn-gold" data-a="${a}" ${dis ? "disabled" : ""}>${label}</button>`;

  function view() {
    if (!L) return "";
    const body = { setup, deal, night, day, end }[L.stage]();
    return `<section class="game local" data-k="local-${L.stage}">
      <div class="hud"><span class="hud-phase">📱 ${esc(L.stage === "setup" ? t("home.local") : L.stage === "deal" ? t("step.deal") : L.stage === "end" ? t("step.end") : L.stage === "night" ? t("hud.night", { n: g().n }) : t("hud.day", { n: g().day }))}</span><button class="btn btn-xs" data-a="l-quit">✕</button></div>${body}</section>`;
  }
  function setup() {
    const r = roles(), n = L.names.length, ok = n >= LG.MIN_PLAYERS && total(r) === n;
    const S = window.LGStory;
    return `<div class="panel"><h2>${esc(t("lobby.players"))} <span class="count">${n}</span></h2>
        <p class="hint">${esc(t("local.order"))}</p>
        <div class="plist">${L.names.map((p, i) => `<div class="pl" data-k="ln-${i}"><span class="pl-name">${i + 1}. ${esc(p)}</span><button class="pl-x" data-a="l-del" data-v="${i}" aria-label="${esc(t("lobby.kick"))}">✕</button></div>`).join("")}</div>
        <form class="chat-form" data-a="l-add"><input id="localName" maxlength="18" autocomplete="off" placeholder="${esc(t("home.namePh"))}"><button class="btn btn-gold" type="submit">＋</button></form></div>
      <div class="panel settings"><h2>${esc(t("lobby.compo"))} <span class="count ${ok ? "ok" : "bad"}">${total(r)}/${n}</span></h2>
        <label class="mini-toggle"><input type="checkbox" data-a="l-auto" ${L.set.auto ? "checked" : ""}> ${esc(t("opt.auto"))}</label>
        <div class="role-rows">${roleList().map((k) => { const by = LG.ROLES[k].group || 1, c = r[k] || 0; return `<div class="role-row ${c ? "on" : ""}" style="--rc:${x.meta(k).color}"><span class="rr-art"><img src="${x.art(k)}" alt=""></span><span class="rr-name">${esc(x.roleName(k))}</span><div class="stepper"><button data-a="l-role" data-v="${k}" data-d="${-by}" ${c <= 0 ? "disabled" : ""}>−</button><b>${c}</b><button data-a="l-role" data-v="${k}" data-d="${by}" ${c >= LG.ROLES[k].max ? "disabled" : ""}>+</button></div></div>`; }).join("")}</div>
        <div class="set-row"><span>🎂 ${esc(t("adv.age"))}</span><select data-a="l-age">${LG.AGES.map((k) => `<option value="${k}" ${L.set.age === k ? "selected" : ""}>${esc(t("age." + k))}</option>`).join("")}</select></div>
        <div class="set-row"><span>🏰 ${esc(t("adv.which"))}</span><select data-a="l-story">${LG.STORIES.filter((k) => S.fits(k, L.set.age)).map((k) => `<option value="${k}" ${L.set.story === k ? "selected" : ""}>${esc(t("story." + k))}</option>`).join("")}</select></div>
        <label class="set-row"><span>🧸 ${esc(t("opt.soft"))}</span><input type="checkbox" data-a="l-soft" ${L.set.soft ? "checked" : ""}></label>
        <button class="btn btn-big btn-fire" data-a="l-start" ${ok ? "" : "disabled"}>🌕 ${esc(t("lobby.start"))}</button>
        <p class="hint">${esc(t("local.how"))}</p></div>`;
  }
  // Écran neutre pendant que le téléphone change de main
  const handTo = (id, k) => `<div class="center-msg handover">${face(id, "av-xl")}<h2>${esc(t("local.pass", { name: pname(id) }))}</h2><p class="hint">${esc(t(k))}</p>${big("l-open", "👁️ " + esc(t("local.me", { name: pname(id) })))}</div>`;

  function secrets(id) {
    const pv = E.priv(id), k = pv.know || [], nm = (l) => l.map(pname).join(", ");
    return [
      pv.pack && pv.pack.length > 1 ? `🐺 ${t("deal.pack")} ${nm(pv.pack.filter((y) => y !== id))}` : "",
      pv.kin && pv.kin.length > 1 ? `👭 ${nm(pv.kin.filter((y) => y !== id))}` : "",
      pv.lover ? `💘 ${t("lovers.text", { name: pname(pv.lover) })}` : "",
      pv.model ? `⭐ ${t("peek.model", { name: pname(pv.model) })}` : "",
      k.some((y) => y.k === "turned") ? `🌿🐺 ${t("peek.turned")}` : "",
      pv.charmed && pv.charmed.length ? `🎶 ${t("peek.charmed", { names: nm(pv.charmed) })}` : "",
      pv.guardLast ? `🛡️ ${t("act.guard.last", { name: pname(pv.guardLast) })}` : "",
      pv.potions ? `🧪 ${pv.potions.heal ? "✓" : "✗"} · ☠️ ${pv.potions.poison ? "✓" : "✗"}` : ""
    ].concat(k.filter((y) => y.k === "seer").map((y) => `🔮 ${pname(y.p)} : ${x.roleName(y.r)}`), k.filter((y) => y.k === "fox").map((y) => `🦊 ${nm(y.near)} : ${y.yes ? "🐺" : "🌿"}`))
      .filter(Boolean).map((s) => `<p>${esc(s)}</p>`).join("");
  }
  function deal() {
    const id = passers()[L.i];
    if (!L.open) return handTo(id, "local.dealHint");
    const r = g().roles[id];
    return `<div class="deal">${x.roleCard(r, { team: true, cls: "big reveal-in" })}<div class="explain panel" style="--rc:${x.meta(r).color}"><h3>${esc(t("deal.youAre", { role: x.roleName(r) }))}</h3><p>${esc(x.roleDesc(r))}</p><p class="goal">🎯 ${esc(x.goal(r))}</p>${secrets(id)}${big("l-hide", "🙈 " + esc(t("local.hide")))}</div></div>`;
  }
  function night() {
    const id = passers()[L.i];
    if (!L.open) return `<div class="subtitle"><span>📜</span> ${esc(tell("sleep", t("n.nightfall")))}</div>` + handTo(id, "local.nightHint");
    const r = g().roles[id], list = asks(id), a = list[L.ask], sel = L.sel;
    const head = `<div class="act-head" style="--rc:${x.meta(r).color}"><img src="${x.art(r)}" alt=""><div><h2>${esc(x.roleName(r))}</h2>`;
    if (L.res) return `<div class="act">${head}</div></div><div class="vision"><p>${esc(L.res)}</p></div>${big("l-hide", "🙈 " + esc(t("local.hide")))}</div>`;
    const alive = passers();
    if (a === "witch") {
      const pot = g().potions, w = L.w || (L.w = { save: false });
      return `<div class="act">${head}<p>${esc(t("local.witch"))}</p></div></div>${secrets(id)}
        <label class="set-row"><span>🧪 ${esc(t("local.witchSave"))}</span><input type="checkbox" data-a="l-save" ${w.save ? "checked" : ""} ${pot.heal ? "" : "disabled"}></label>
        <p class="hint">☠️ ${esc(pot.poison ? t("act.witch.pick") : t("act.witch.used"))}</p>
        ${pot.poison ? `<div class="tiles">${alive.map((p) => tile(p, { dis: p === id, sel: sel[0] === p })).join("")}</div>` : ""}
        ${big("l-ok", esc(sel[0] || w.save ? t("act.confirm") : t("act.witch.nothing")))}</div>`;
    }
    const need = a === "cupid" ? 2 : a === "piper" ? Math.min(2, E.optionsFor("piper", id).length) : 1;
    const opts = a ? E.optionsFor(a, id) : alive.filter((p) => p !== id);
    const skip = a === "raven" || a === "lonewolf";
    const pack = a === "wolves" ? Object.keys(L.plan).map((w) => L.plan[w].wolves && `${pname(w)} → ${pname(L.plan[w].wolves[0])}`).filter(Boolean) : [];
    return `<div class="act">${head}<p>${esc(a ? t("act." + a + ".title") : t("local.fake"))}</p></div></div>${secrets(id)}
      ${a ? `<p class="hint">${esc(t("act." + a + ".hint"))}</p>` : ""}${pack.length ? `<p class="recall">🐺 ${esc(pack.join(" · "))}</p>` : ""}
      <div class="tiles">${alive.map((p) => tile(p, { dis: !opts.includes(p), sel: sel.includes(p) })).join("")}</div>
      <div class="act-btns">${skip ? `<button class="btn" data-a="l-none">${esc(t("act.skip"))}</button>` : ""}${big("l-ok", esc(t("act.confirm")) + (need > 1 ? ` (${sel.length}/${need})` : ""), sel.length !== need)}</div></div>`;
  }
  const deaths = (l) => (l || []).map((d) => `<div class="death"><div class="death-av">${face(d.id, "av-l")}</div><div class="death-txt"><b>${esc(pname(d.id))}</b><span>${esc(t("cause." + d.cause))}</span></div>${d.role ? `<div class="death-role"><img src="${x.art(d.role)}" alt=""><span>${esc(x.roleName(d.role))}</span></div>` : ""}</div>`).join("");
  function dawnText(st) {
    return tell("wake", t("n.dawn")) + " " + (st.deaths.length ? st.deaths.map((d) => t("n.death." + d.cause, { name: pname(d.id) })).join(" ") : tell("calm", t("n.dawn.none"))) + (st.bear ? " " + t("n.bear") : "") + (st.raven ? " " + t("n.raven", { name: pname(st.raven) }) : "");
  }
  function day() {
    const st = E.pub().g.step, go = big("l-next", "▶ " + esc(t("narr.next")));
    if (st.t === "dawn") return `<div class="subtitle"><span>📜</span> ${esc(dawnText(st))}</div><div class="dawn"><h2 class="stage-title">${esc(t("dawn.title"))}</h2>${deaths(st.deaths) || `<div class="big-emo">🌅</div>`}</div>${go}`;
    if (st.t === "hunter" && st.sub === "act") return `<div class="act"><h2>${esc(t("n.hunter", { name: pname(st.pid) }))}</h2><div class="tiles">${passers().map((p) => tile(p, { sel: L.sel[0] === p })).join("")}</div>${big("l-shoot", esc(t("act.confirm")), !L.sel.length)}</div>`;
    if (st.t === "hunter") return `<div class="center-msg"><div class="big-emo">🎯</div><h2>${esc(st.target ? t("n.shot", { name: pname(st.target) }) : t("n.shot.none"))}</h2>${deaths(st.deaths)}</div>${go}`;
    if (st.t === "discuss") return `<div class="center-msg"><h2>🗣️ ${esc(t("discuss.title"))}</h2><p>${esc(tell("discuss", t("n.discuss")))}</p><div class="timer" data-ends="${L.until}" data-k="ltm"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="tr-bg"/><circle cx="18" cy="18" r="16" class="tr-fg" pathLength="100"/></svg><span>…</span></div></div>${big("l-next", "🗳️ " + esc(t("discuss.ready")))}`;
    if (st.t === "vote") return `<div class="vote"><h2 class="stage-title">⚖️ ${esc(t("vote.title"))}</h2><p class="hint">${esc(t("local.vote"))}${st.raven || Object.keys(st.extra).length ? " " + esc(Object.keys(st.extra).map((p) => `${pname(p)} +${st.extra[p]}`).join(", ")) : ""}</p><div class="tiles">${passers().map((p) => tile(p, { sel: L.sel[0] === p })).join("")}</div>${big("l-vote", esc(L.sel.length ? t("local.out", { name: pname(L.sel[0]) }) : t("local.nobody")))}</div>`;
    if (st.t === "verdict") return `<div class="verdict"><h2 class="stage-title">${esc(st.res.none ? t("n.verdict.none") : st.res.idiot ? t("n.verdict.idiot", { name: pname(st.res.id) }) : t("n.verdict.out", { name: pname(st.res.id) }))}</h2>${deaths(st.res.deaths)}</div>${go}`;
    return go;
  }
  function end() {
    const G = g();
    return `<div class="end"><h2 class="end-title">${esc(t("end." + G.winner))}</h2><p>${esc(t("n.win." + G.winner))}</p><div class="tiles end-tiles">${G.seat.map((id) => tile(id, { dis: true, role: G.roles[id], badge: G.winners.includes(id) ? "🏆" : "" })).join("")}</div>
      <div class="act-btns">${big("l-again", "🎴 " + esc(t("end.same")))}<button class="btn" data-a="l-setup">⚙️ ${esc(t("end.lobby"))}</button></div></div>`;
  }

  /* ---------- Actions ---------- */
  function confirmAsk() {
    const id = passers()[L.i], a = asks(id)[L.ask], mine = (L.plan[id] = L.plan[id] || {});
    if (a === "witch") mine.witch = { save: !!L.w.save, kill: L.sel[0] || null };
    else if (a) mine[a] = L.sel.slice();
    const who = L.sel[0];
    if (a === "seer") L.res = t("act.seer.result", { name: pname(who) }) + " " + x.roleName(g().roles[who]);
    if (a === "fox") { const f = E.sniff(who); L.res = t(f.found ? "act.fox.yes" : "act.fox.no", { names: f.near.map(pname).join(", ") }); }
    L.sel = []; L.w = null; L.ask++;
    if (!L.res && L.ask >= asks(id).length) hide();
  }
  function hide() {
    L.open = false; L.sel = []; L.ask = 0; L.res = null; L.w = null; L.i++;
    if (L.i < passers().length) return;
    if (L.stage === "deal") { E.skip(); return sync(); }
    E.playNight(L.plan);
    sync();
    if (L.S.phase !== "end" && x.A.prefs().voice) x.say(dawnText(E.pub().g.step));
    x.A.play("rooster");
  }
  function click(a, v, id, el) {
    switch (a) {
      case "l-quit":
        if (L.stage !== "setup" && L.stage !== "end" && !confirm(t("local.quit"))) return false;
        save(); L = null; E = null; x.home(); return true;
      case "l-del": L.names.splice(+v, 1); break;
      case "l-role": {
        const r = Object.assign({}, roles());
        r[v] = Math.max(0, Math.min(LG.ROLES[v].max, (r[v] || 0) + +el.dataset.d));
        L.set.auto = false; L.set.roles = r; break;
      }
      case "l-start": case "l-again": start(); break;
      case "l-setup": L.stage = "setup"; break;
      case "l-open": L.open = true; break;
      case "l-hide": hide(); break;
      case "l-sel": {
        const ask = L.stage === "night" && asks(passers()[L.i])[L.ask], many = ask === "cupid" || ask === "piper" ? 2 : 1;
        L.sel = L.sel.includes(id) ? L.sel.filter((y) => y !== id) : L.sel.concat(id).slice(-many); break;
      }
      case "l-none": L.sel = [null]; confirmAsk(); break;
      case "l-ok": confirmAsk(); break;
      case "l-next": next(); break;
      case "l-shoot": E.handle(g().step.data.pid, { t: "pick", ids: [L.sel[0]] }); next(); break;
      case "l-vote": E.tableVote(L.sel[0] || null); L.sel = []; break;
      default: return false;
    }
    save();
    return true;
  }
  document.addEventListener("change", (e) => {
    if (!L) return;
    const el = e.target.closest("[data-a]"), a = el && el.dataset.a;
    if (a === "l-auto") { L.set.roles = Object.assign({}, roles()); L.set.auto = el.checked; }
    else if (a === "l-age") { L.set.age = el.value; if (el.value === "kids") L.set.soft = true; if (!window.LGStory.fits(L.set.story, el.value)) L.set.story = "classic"; }
    else if (a === "l-story") L.set.story = el.value;
    else if (a === "l-soft") L.set.soft = el.checked;
    else if (a === "l-save") L.w.save = el.checked;
    else return;
    apply(); save(); x.render();
  });
  document.addEventListener("submit", (e) => {
    if (!L || !e.target.closest("form[data-a=l-add]")) return;
    e.preventDefault();
    const f = e.target.querySelector("input");
    f.value.split(",").forEach((n) => add(L.names, n)); // plusieurs prénoms d'un coup, séparés par des virgules
    f.value = "";
    save(); x.render(); f.focus();
  });

  window.LGLocal = { init(ctx) { x = ctx; }, open, view, click, input() {}, pub };
})();
