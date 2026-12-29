/* =============================================================
   Loup Garou — interface
   ============================================================= */
(function () {
  "use strict";
  // Anti-clickjacking : le jeu refuse d'être affiché dans le cadre d'un autre site
  if (window.top !== window.self) {
    try { window.top.location.replace(window.self.location.href); } catch (e) { document.documentElement.innerHTML = ""; return; }
  }
  const LG = window.LG, A = window.LGAudio, I = window.LGI18n;
  const t = (k, p) => I.t(k, p);
  const cfg = window.LG_CONFIG || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const AVATARS = ["🐺", "🦊", "🐻", "🦉", "🐗", "🦌", "🐈‍⬛", "🐇", "🦇", "🐸", "🐴", "🐮", "🐷", "🐔", "🦄", "🐲", "👻", "🎃", "🧙", "🧛", "🧟", "🤠", "👑", "🌙", "⭐", "🔥", "🍄", "🌻", "🍀", "🎭", "💀", "🗡️"];
  const COLORS = ["#e63946", "#f4a261", "#e9c46a", "#2a9d8f", "#57cc99", "#4cc9f0", "#4361ee", "#7209b7", "#f72585", "#b5838d", "#c8a24a", "#adb5bd"];
  const BURSTS = ["🐺", "😱", "😂", "🔥", "❤️", "👏", "🤔", "💀", "🌕", "🙏"];
  const REACTS = ["❤️", "😂", "😮", "😢", "😡", "👍", "🐺", "🔥"];
  const CAUSE_ICON = { wolves: "🐺", poison: "☠️", lone: "🌑", vote: "⚖️", hunter: "🎯", love: "💔", strike: "🗡️", gone: "🚪", dead: "⚰️" };

  /* ---------- Profil ---------- */
  // ?profil=xxx : un joueur distinct par onglet (pour tester à plusieurs sur un seul appareil)
  const PROFILE = (new URLSearchParams(location.search).get("profil") || "").replace(/[^\w-]/g, "").slice(0, 12);
  const ME_KEY = "lg.me" + (PROFILE ? "." + PROFILE : "");
  let me;
  try { me = JSON.parse(localStorage.getItem(ME_KEY) || "null"); } catch (e) { me = null; }
  if (!me || !me.id) {
    const rnd = new Uint8Array(9); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(rnd) : rnd.forEach((_, i) => (rnd[i] = Math.random() * 256));
    me = { id: Array.from(rnd, (b) => b.toString(16).padStart(2, "0")).join(""), name: "", av: AVATARS[Math.floor(Math.random() * AVATARS.length)], col: COLORS[Math.floor(Math.random() * COLORS.length)] };
  }
  const saveMe = () => { try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* ignore */ } };
  saveMe();

  /* ---------- État de l'interface ---------- */
  const ui = {
    screen: "home", sess: null, pub: null, priv: null,
    stepId: null, sel: [], witch: { save: false, kill: null, poisonMode: false },
    chatOpen: false, unread: 0, lastChatId: 0, peek: false, drawer: null,
    lastCue: null, lastBuzz: null, lastToast: null, avatarPick: false, qr: false,
    settingsOpen: true, roleInfo: null, conn: "ok", joining: false, flipped: {},
    hostMenu: false, subtitle: "", wake: null,
    fold: {}, sheet: null, custom: null, tv: false, mini: false, notes: null, seatSel: null, jobPick: false, flat: false, decoyDone: null
  };
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  ui.mini = store.get("lg.mini", false);
  // Débutant : jusqu'à la 3e partie, sauf choix contraire dans les réglages
  const games = () => store.get("lg.games", 0);
  ui.newbie = store.get("lg.newbie", null) == null ? games() < 2 : store.get("lg.newbie", true);

  /* ---------- Morphing DOM (mises à jour sans casser les animations) ---------- */
  function morphAttrs(a, b) {
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  function morphChildren(a, b) {
    const ac = Array.from(a.childNodes), bc = Array.from(b.childNodes);
    for (let i = 0; i < bc.length; i++) {
      const x = ac[i], y = bc[i];
      if (!x) { a.appendChild(y.cloneNode(true)); continue; }
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && (x.getAttribute("data-k") !== y.getAttribute("data-k")))) {
        a.replaceChild(y.cloneNode(true), x); continue;
      }
      if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x === document.activeElement && (x.tagName === "INPUT" || x.tagName === "TEXTAREA")) { continue; }
      morphAttrs(x, y);
      if (x.tagName === "INPUT" && x.type !== "checkbox") { if (y.hasAttribute("value") && x.value !== y.getAttribute("value") && x !== document.activeElement) x.value = y.getAttribute("value"); }
      if (x.tagName === "INPUT" && x.type === "checkbox") x.checked = y.hasAttribute("checked");
      if (x.tagName === "SELECT") { morphChildren(x, y); const sel = y.querySelector("option[selected]"); if (sel) x.value = sel.value; continue; }
      morphChildren(x, y);
    }
    for (let i = ac.length - 1; i >= bc.length; i--) a.removeChild(ac[i]);
  }
  function patch(el, html) {
    if (!el) return;
    if (el.__html === html) return;
    el.__html = html;
    const tmp = document.createElement(el.tagName);
    tmp.innerHTML = html;
    morphChildren(el, tmp);
  }

  /* ---------- Raccourcis ---------- */
  const pub = () => ui.pub, priv = () => ui.priv || {};
  const G = () => (ui.pub && ui.pub.g) || null;
  const player = (id) => (ui.pub && ui.pub.players.find((p) => p.id === id)) || null;
  const pname = (id) => { const p = player(id); return p ? p.name : "?"; };
  const isHost = () => ui.pub && ui.pub.hostId === me.id;
  const isNarr = () => ui.pub && ui.pub.settings.narrator === me.id;
  // Écran de présentation : cet appareil montre la partie à tous et raconte, sans jouer
  const isShow = () => !!(isNarr() && ui.pub.settings.show);
  const onScreen = () => ui.tv || isShow();
  const inGame = () => { const g = G(); return !!(g && g.seat.includes(me.id)); };
  const alive = (id) => { const g = G(); return !!(g && g.alive[id]); };
  // Rôles du jeu ou créés par l'hôte (c1 à c4)
  const custom = (r) => { const p = ui.pub || (window.LGLocal && window.LGLocal.pub()); return (p && p.settings.custom && p.settings.custom[r]) || null; };
  const meta = (r) => LG.META[r] || (custom(r) ? { emoji: custom(r).emoji, color: custom(r).team === "wolves" ? "#a83246" : "#4a7c8c", team: custom(r).team } : {});
  const art = (r) => custom(r) ? LG.artEmoji(custom(r).emoji, meta(r).color) : LG.art(r);
  const roleName = (r) => custom(r) ? custom(r).name : t("role." + r);
  const roleDesc = (r) => {
    const c = custom(r);
    if (!c) return t("desc." + r);
    const l = [c.night !== "none" ? "🌙 " + t("pow." + c.night) : "", c.passive !== "none" ? "✨ " + t("pas." + c.passive) : ""].filter(Boolean);
    return l.join(" · ") || t("pow.none");
  };
  const act = (a) => ui.sess && ui.sess.act(a);
  // Sons des touches : coupés par défaut (réglage « touch »), et toujours muets
  // la nuit, car un clic audible trahirait le joueur ou le narrateur qui agit.
  const tap = (name) => { if (A.prefs().touch && !(pub() && pub().phase === "night")) A.play(name); };

  function avatar(p, cls) {
    if (!p) return "";
    return `<span class="av ${cls || ""}" style="--c:${esc(p.col)}">${esc(p.av)}</span>`;
  }
  function roleCard(r, opts) {
    opts = opts || {};
    const m = meta(r);
    return `<div class="rcard ${opts.cls || ""}" style="--rc:${m.color}" data-k="rc-${r}">
      <img class="rcard-art" src="${art(r)}" alt="">
      <div class="rcard-name">${esc(roleName(r))}</div>
      ${opts.team ? `<div class="rcard-team team-${m.team}">${esc(t("team." + m.team))}</div>` : ""}
    </div>`;
  }

  /* ---------- Narration ---------- */
  function names(ids) { return ids.map(pname).join(", "); }
  function deathLine(d, reveal) {
    let s = t("n.death." + (d.cause === "dead" ? "dead" : d.cause), { name: pname(d.id) });
    if (reveal && d.role) s += " " + t("n.was", { name: pname(d.id), role: roleName(d.role) });
    return s;
  }
  function cueText(c) {
    const p = pub();
    const reveal = p.settings.reveal;
    const tell = (k, base) => window.LGStory.line(k, p, base, custom); // histoire, variantes et textes personnels
    switch (c.k) {
      case "deal": return tell("intro", t("n.deal"));
      case "sleep": return tell("sleep", t("n.nightfall"));
      case "call": return custom(c.role) ? t("n.call.custom", { role: roleName(c.role) }) : t("n.call." + c.role);
      case "sleepRole": return custom(c.role) ? t("n.end.custom", { role: roleName(c.role) }) : t("n.end." + c.role);
      case "wake": {
        const g = G();
        const st = g && g.step && g.step.t === "dawn" ? g.step : null;
        let s = tell("wake", t("n.dawn")) + " ";
        const ds = st ? st.deaths : [];
        s += ds.length ? ds.map((d) => deathLine(d, reveal)).join(" ") : tell("calm", t("n.dawn.none"));
        if (st && st.bear) s += " " + t("n.bear");
        if (st && st.event) s += " " + t("event." + st.event) + ". " + t("event." + st.event + ".d");
        if (st && (st.marks || []).length) s += " " + t("n.curse", { names: names(st.marks) });
        if (st && st.mute) s += " " + t("n.mute", { name: pname(st.mute) });
        if (st && st.raven) s += " " + t("n.raven", { name: pname(st.raven) });
        return s;
      }
      case "hunter": return t("n.hunter", { name: pname(c.pid) });
      case "defense": return t("n.defense", { names: names(c.tied || []) });
      case "shot": return c.target ? t("n.shot", { name: pname(c.target) }) : t("n.shot.none");
      case "successor": return t("n.successor", { name: pname(c.pid) });
      case "newMayor": return t("n.newMayor", { name: pname(c.pid) });
      case "mayor": return t("n.mayor");
      case "elected": return t("n.elected", { name: pname(c.pid) });
      case "discuss": return tell("discuss", t("n.discuss"));
      case "vote": return c.second ? t("n.vote2") : tell("vote", t("n.vote"));
      case "tiebreak": return t("n.tiebreak", { names: names(c.tied || []) });
      case "verdict": {
        const g = G(); const r = g && g.step && g.step.res;
        if (!r) return "";
        if (r.feast) return t("n.verdict.feast");
        if (r.none) return r.tie ? t("n.verdict.tie") : t("n.verdict.none");
        if (r.idiot) return (r.byMayor && r.tie ? t("n.tieMayor", { names: names(r.tie) }) + " " : "") + t("n.verdict.idiot", { name: pname(r.id) });
        let s = (r.byMayor && r.tie ? t("n.tieMayor", { names: names(r.tie) }) + " " : "") + t("n.verdict.out", { name: pname(r.id) });
        r.deaths.forEach((d) => { s += " " + (d.id === r.id ? (reveal && d.role ? t("n.was", { name: pname(d.id), role: roleName(d.role) }) : "") : deathLine(d, reveal)); });
        return s;
      }
      case "win": return tell(c.w === "village" || c.w === "wolves" ? c.w : "win", t("n.win." + c.w));
    }
    return "";
  }

  const showLost = (p) => { const n = p.settings.show && player(p.settings.narrator); return !!(p.settings.show && !(n && n.on)); };
  function onCue(c, fresh) {
    if (!c || c.id === ui.lastCue) return;
    ui.lastCue = c.id;
    const text = cueText(c);
    ui.subtitle = text;
    if (!fresh) return; // ancien événement (connexion en cours de partie)
    const p = pub();
    const v = p.settings.voice;
    // l'écran de présentation a disparu : le téléphone hôte raconte à sa place
    const speak = p.settings.tvSound && !showLost(p) ? onScreen() && v !== "off" : !ui.tv && !isNarr() && (v === "all" || (v === "host" && isHost()));
    const gentle = p.settings.age === "kids"; // petits : pas de bruit de mort ni de hurlement
    switch (c.k) {
      case "deal": A.play("magic"); break;
      case "sleep": A.play(gentle ? "bell" : "howl"); A.setAmbient("night"); break;
      case "call": if (c.role === "wolves" && !gentle) A.play("howl", 0.3); break;
      case "wake": A.play("rooster"); A.play("bell", 1.2); A.setAmbient("day"); if ((c.deaths || []).length && !gentle) A.play("death", 3); { const g = G(); if (g && g.step && g.step.bear) A.play("growl", 2.2); } break;
      case "shot": A.play(gentle ? "gavel" : "shot"); break;
      case "vote": A.play("drum"); A.setAmbient(gentle ? "day" : "vote"); break;
      case "mayor": A.play("drum"); break;
      case "elected": case "newMayor": A.play("reveal"); break;
      case "verdict": A.play("gavel"); { const g = G(); if (g && g.step && g.step.res && g.step.res.deaths && g.step.res.deaths.length && !gentle) A.play("death", 0.9); } A.setAmbient("day"); break;
      case "win": { const g = G(); A.play(onScreen() || (g && g.winners && g.winners.includes(me.id)) ? "win" : "lose"); A.setAmbient("lobby"); break; }
    }
    if (c.vib) A.vibrate(c.k === "sleep" ? "sleep" : c.k === "wake" ? "wake" : c.k === "deal" ? "tap" : "tap");
    if (speak && text) A.say(text);
    // la voix finit sa phrase avant l'étape suivante (même durée que le rôle soit en jeu ou non)
    if (text && v !== "off" && isHost() && ui.sess.host) ui.sess.host.holdFor(Math.min(25000, 1200 + text.length * 72));
  }

  /* ---------- Réception de l'état ---------- */
  function onUpdate(p, pv) {
    const first = !ui.pub;
    const prevPhase = ui.pub && ui.pub.phase;
    ui.pub = p; ui.priv = pv || {};
    I.soft(!!p.settings.soft);
    // Silence des téléphones : la nuit (réglage), ou toute la partie si l'écran commun fait le son
    const quiet = !onScreen() && ((p.settings.silent && p.phase === "night") || (p.settings.tvSound && !(showLost(p) && isHost()) && p.phase !== "lobby"));
    A.hush(quiet, quiet && p.settings.silent && p.phase === "night" && (!!p.settings.narrator || p.settings.voice !== "off"));
    A.night(p.phase === "night");
    if (ui.screen !== "game" && ui.screen !== "lobby") ui.screen = p.phase === "lobby" ? "lobby" : "game";
    else ui.screen = p.phase === "lobby" ? "lobby" : "game";
    // nouvelle étape : remise à zéro des sélections
    const g = p.g;
    const sid = g && g.step ? g.step.id + ":" + g.step.sub : null;
    if (sid !== ui.stepId) {
      ui.stepId = sid; ui.sel = []; ui.jobPick = false; if (!sid || !LG.SECRET.includes(g.step.t)) ui.secretOpen = false; ui.witch = { save: false, kill: null, poisonMode: false };
    }
    // événements sonores / vibrations
    if (p.cue) {
      const age = ui.sess.now() - p.cue.at;
      onCue(p.cue, first ? age < 3000 : age < 15000);
    }
    const b = ui.priv.buzz;
    if (b && ui.lastBuzz !== null && b.id !== ui.lastBuzz) signal(b.pat);
    if (b) ui.lastBuzz = b.id; else if (ui.lastBuzz === null) ui.lastBuzz = 0;
    const tt = ui.priv.toast;
    if (tt && ui.lastToast !== tt.id) { if (ui.lastToast !== null || !first) toast(t(tt.k, tt.p && tt.p.step ? { step: stepLabel({ t: tt.p.step }) } : tt.p)); ui.lastToast = tt.id; }
    else if (!tt && ui.lastToast === null) ui.lastToast = 0;
    // ambiance selon la phase
    if (p.phase === "lobby") A.setAmbient("lobby");
    else if (p.phase === "night") A.setAmbient("night");
    else if (p.phase === "day" && !(g && g.step && g.step.t === "vote")) A.setAmbient("day");
    else if (p.phase === "end") A.setAmbient("lobby");
    if (p.phase !== "lobby" && prevPhase === "lobby") { ui.flipped = {}; keepAwake(true); }
    if (p.phase === "lobby") ui.peek = false;
    if (p.phase === "end" && prevPhase && prevPhase !== "end" && inGame()) { store.set("lg.games", games() + 1); }
    if (p.phase === "lobby" && p.split) hop(p);
    // non-lus
    const msgs = allChat();
    const lastId = msgs.length ? msgs[msgs.length - 1].id : 0;
    if (lastId > ui.lastChatId) {
      const news = msgs.filter((m) => m.id > ui.lastChatId && m.f && m.f !== me.id);
      if (!first && news.length) { if (!ui.chatOpen && ui.screen === "game") ui.unread += news.length; if (p.phase === "lobby") A.play("pop"); else tap("pop"); }
      ui.lastChatId = lastId;
    }
    if (!ui.tv) try { sessionStorage.setItem("lg.active", p.code); localStorage.setItem("lg.last", JSON.stringify({ code: p.code, at: Date.now() })); } catch (e) { /* ignore */ }
    render();
  }

  function allChat() {
    const p = pub(); if (!p) return [];
    return p.chat.concat(priv().chat || []).sort((a, b) => a.id - b.id);
  }

  /* ---------- Rendu principal ---------- */
  function render() {
    document.body.dataset.screen = ui.screen;
    const p = pub();
    const g = G();
    let phase = "lobby";
    const lp = ui.screen === "local" ? window.LGLocal.pub() : null; // partie sur un seul téléphone
    if (lp) phase = lp.phase === "deal" ? "deal" : lp.phase === "day" && lp.g.step && lp.g.step.t === "dawn" ? "dawn" : lp.phase;
    else if (ui.screen === "game" && p) {
      phase = p.phase === "night" ? "night" : p.phase === "end" ? "end" : "day";
      if (g && g.step && g.step.t === "dawn") phase = "dawn";
      if (g && g.step && g.step.t === "nightfall") phase = "dusk";
      if (p.phase === "deal") phase = "deal";
    } else if (ui.screen === "home") phase = "home";
    document.body.dataset.phase = phase;
    document.body.classList.toggle("is-dead", !!(g && inGame() && !alive(me.id) && p.phase !== "end"));
    document.body.classList.toggle("is-narr", !!isNarr() && !isShow());
    document.body.classList.toggle("is-tv", onScreen());
    document.body.classList.toggle("dim", A.prefs().dark && phase === "night" && !onScreen() && !lp && !((ui.priv || {}).secret && LG.SECRET.includes(((g || {}).step || {}).t)));
    document.body.classList.toggle("same", !!(p && p.settings.sameNight));
    document.body.dataset.story = (lp || p || { settings: { story: "classic" } }).settings.story;
    const view = $("#view");
    if (ui.tv) patch(view, V.tv());
    else if (p && isShow() && ui.screen !== "home" && ui.screen !== "local") patch(view, V.tv() + showPanel(p));
    else if (ui.screen === "local") patch(view, window.LGLocal.view());
    else if (ui.screen === "home") patch(view, viewHome());
    else if (ui.screen === "lobby") patch(view, viewLobby());
    else if (ui.screen === "game") patch(view, viewGame());
    renderTop();
    renderChat();
    renderOverlays();
    tickTimers();
  }

  function renderTop() {
    const p = pub();
    const pr = A.prefs();
    const inRoom = ui.screen !== "home" && p;
    patch($("#topbar"), `
      <button class="tb-logo" data-a="${inRoom ? "menu" : "home"}" aria-label="${esc(t("app.title"))}"><span class="moon-ico"></span><span class="tb-title">${esc(t("app.title"))}</span></button>
      ${inRoom ? `<button class="tb-code" data-a="share">${esc(p.code)}</button>` : ""}
      <span class="tb-sp"></span>
      ${ui.conn !== "ok" && inRoom ? `<span class="tb-conn" title="${esc(t("conn." + ui.conn))}">📡</span>` : ""}
      <button class="tb-btn" data-a="sound" aria-label="${esc(t("set.sound"))}">${pr.sound ? "🔊" : "🔇"}</button>
      ${inRoom && ui.screen === "game" ? `<button class="tb-btn tb-chat" data-a="chat" aria-label="${esc(t("chat.title"))}">💬${ui.unread ? `<b class="badge">${ui.unread > 9 ? "9+" : ui.unread}</b>` : ""}</button>` : ""}
      <button class="tb-btn" data-a="prefs" aria-label="${esc(t("set.title"))}">⚙️</button>`);
  }

  /* ================= ACCUEIL ================= */
  function viewHome() {
    let last = null;
    try { last = JSON.parse(localStorage.getItem("lg.last") || "null"); } catch (e) { /* ignore */ }
    const recent = last && Date.now() - last.at < 6 * 3600e3;
    const code = ui.prefill || "";
    return `
    <section class="home" data-k="home">
      <div class="home-hero">
        <h1 class="title"><span>${esc(t("app.title1"))}</span><span class="title-b">${esc(t("app.title2"))}</span></h1>
        <p class="tagline">${esc(t("home.tagline"))}</p>
      </div>
      ${ui.back ? `<a class="link leone" href="${SOIREE_URL}">← ${esc(t("home.backLeone"))}</a>` : ""}
      ${soireeHtml()}
      <div class="panel profile">
        <button class="av-btn" data-a="avatar" aria-label="${esc(t("home.avatar"))}">${avatar(me, "av-xl")}<span class="av-edit">✎</span></button>
        <label class="field"><span>${esc(t("home.name"))}</span>
          <input id="nameIn" maxlength="18" autocomplete="nickname" placeholder="${esc(t("home.namePh"))}" value="${esc(me.name)}"></label>
        ${ui.avatarPick ? `<div class="pick-grid">${AVATARS.map((a) => `<button class="pick ${a === me.av ? "on" : ""}" data-a="setav" data-v="${a}">${a}</button>`).join("")}</div>
          <div class="pick-colors">${COLORS.map((c) => `<button class="dot ${c === me.col ? "on" : ""}" style="--c:${c}" data-a="setcol" data-v="${c}" aria-label="${c}"></button>`).join("")}</div>` : ""}
      </div>
      <div class="panel actions">
        <button class="btn btn-big btn-fire" data-a="create">🔥 ${esc(t("home.create"))}</button>
        <button class="btn show-btn" data-a="create-show"><b>🖥️ ${esc(t("home.show"))}</b><small>${esc(t("home.show.d"))}</small></button>
        <div class="or"><span>${esc(t("home.or"))}</span></div>
        <div class="join-row">
          <input id="codeIn" class="code-in" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="${esc(t("home.codePh"))}" value="${esc(code)}">
          <button class="btn btn-gold" data-a="join">${esc(t("home.join"))}</button>
        </div>
        <button class="btn" data-a="local">📱 ${esc(t("home.local"))}</button>
        ${recent ? `<button class="btn btn-ghost" data-a="resume" data-v="${esc(last.code)}">↩️ ${esc(t("home.resume", { code: last.code }))}</button>` : ""}
      </div>
      <div class="home-links">
        <button class="link" data-a="rules">📜 ${esc(t("home.rules"))}</button>
        <button class="link" data-a="tv">📺 ${esc(t("home.tv"))}</button>
        <button class="link" data-a="print">🖨️ ${esc(t("home.print"))}</button>
        ${cfg.leoneUrl ? `<a class="link leone" href="${esc(cfg.leoneUrl)}" target="_blank" rel="noopener">🏠 ${esc(t("home.leone"))}</a>` : ""}
      </div>
      <p class="fine">${esc(t("home.fine"))}</p>
    </section>`;
  }

  /* ================= SALLE D'ATTENTE ================= */
  function viewLobby() {
    const p = pub();
    if (!p) return `<div class="loading">${esc(t("conn.joining"))}</div>`;
    const st = p.settings;
    const host = isHost();
    const playing = p.players.filter((x) => x.id !== st.narrator);
    const total = Object.values(st.roles).reduce((a, b) => a + b, 0);
    const link = joinLink(p.code);
    const roles = LG.ROLE_ORDER.concat(LG.CUSTOM_IDS).filter((r) => st.roles[r] > 0);
    const wolves = roles.reduce((n, r) => n + (LG.isWolf(r) || meta(r).team === "wolves" ? st.roles[r] : 0), 0);
    return `
    <section class="lobby" data-k="lobby">
      <div class="panel code-panel">
        <div class="code-label">${esc(t("lobby.code"))}</div>
        <button class="code-tiles" data-a="share" aria-label="${esc(t("lobby.share"))}">${p.code.split("").map((c, i) => `<span style="--i:${i}">${c}</span>`).join("")}</button>
        <div class="code-actions">
          <button class="btn btn-sm" data-a="share">📤 ${esc(t("lobby.share"))}</button>
          <button class="btn btn-sm" data-a="qr">${ui.qr ? "✖" : "▦"} QR</button>
        </div>
        ${ui.qr && window.LEONE_QR ? `<div class="qr">${window.LEONE_QR.svg(link, { dark: "#14100c", light: "#f3e3c3" })}</div>` : ""}
      </div>

      <div class="panel">
        <h2>${esc(t("lobby.players"))} <span class="count">${playing.length}</span></h2>
        <div class="plist">
          ${p.players.map((x) => `
            <div class="pl ${x.on ? "" : "off"} ${x.id === me.id ? "me" : ""}" data-k="pl-${x.id}">
              ${avatar(x)}
              <span class="pl-name">${esc(x.name)}</span>
              <span class="pl-tags">${x.id === p.hostId ? `<i title="${esc(t("lobby.host"))}">👑</i>` : ""}${x.id === st.narrator ? `<i title="${esc(t("lobby.narrator"))}">🎙️</i>` : ""}${x.on ? "" : `<i>💤</i>`}</span>
              ${host && x.id !== me.id ? `<button class="pl-x" data-a="kick" data-id="${x.id}" aria-label="${esc(t("lobby.kick"))}">✕</button>` : ""}
            </div>`).join("")}
        </div>
        ${host ? guestsHtml(p) : ""}
        ${playing.length < LG.MIN_PLAYERS ? `<p class="hint">${esc(t("lobby.needMore", { n: LG.MIN_PLAYERS }))}</p>` : ""}
      </div>

      <div class="panel">
        <h2>${esc(t("lobby.compo"))} <span class="count ${total === playing.length ? "ok" : "bad"}">${total}/${playing.length}</span></h2>
        <div class="compo">${roles.map((r) => `<button class="chip-role" data-a="roleinfo" data-v="${r}" style="--rc:${meta(r).color}"><img src="${art(r)}" alt=""><span>${esc(roleName(r))}</span>${st.roles[r] > 1 ? `<b>×${st.roles[r]}</b>` : ""}</button>`).join("")}</div>
        <div class="balance"><span class="b-w" style="flex:${wolves || 0.01}">🐺 ${wolves}</span><span class="b-v" style="flex:${Math.max(total - wolves, 0.01)}">🏡 ${total - wolves}</span></div>
        <div class="opts-sum">
          ${st.show ? `<span>🖥️ ${esc(t("show.on", { name: pname(st.narrator) }))}</span>` : st.narrator ? `<span>🎙️ ${esc(t("lobby.narratorIs", { name: pname(st.narrator) }))}</span>` : `<span>🤖 ${esc(t("lobby.autoNarr"))}</span>`}
          <span>${st.reveal ? "👁️ " + esc(t("opt.revealOn")) : "🙈 " + esc(t("opt.revealOff"))}</span>
          ${st.mayor ? `<span>🎖️ ${esc(t("opt.mayorOn"))}</span>` : ""}
          ${st.story !== "classic" ? `<span>📖 ${esc(t("story." + st.story))}</span>` : ""}
          ${["soft", "runoff", "secretVote", "turns", "events", "jobs", "sameNight", "tvSound"].filter((k) => st[k] && !(k === "tvSound" && st.show)).map((k) => `<span>✔ ${esc(t("opt." + k))}</span>`).join("")}
        </div>
      </div>

      ${gameCards(roles, st, host)}
      ${host ? hostSettings(p, playing.length, total) : `<div class="panel waiting"><div class="wait-fire"></div><p>${esc(t("lobby.waitHost", { name: pname(p.hostId) }))}</p></div>`}

      ${chatPanel("lobby")}
    </section>`;
  }

  // Les cartes de cette partie, expliquées à tous avant de commencer
  function gameCards(roles, st, host) {
    const open = ui.fold.cards === undefined ? !host : ui.fold.cards;
    return `<details class="fold cards-fold" ${open ? "open" : ""} data-k="fold-cards"><summary data-a="fold-cards" data-v="${open ? "" : "1"}">📖 ${esc(t("cards.title"))} <span class="count">${roles.length}</span></summary>
      <div><p class="hint">${esc(t("cards.hint"))}</p>${roles.map((r) => `<div class="gcard" style="--rc:${meta(r).color}" data-k="gc-${r}"><img src="${art(r)}" alt=""><div><b>${esc(roleName(r))}${st.roles[r] > 1 ? ` ×${st.roles[r]}` : ""}</b> <small class="team-${meta(r).team}">${esc(t("team." + meta(r).team))}</small><p>${esc(roleDesc(r))}</p><p class="goal">🎯 ${esc(goal(r))}</p></div></div>`).join("")}</div></details>`;
  }

  function stepper(key, val, min, max, step, unit) {
    return `<div class="stepper"><button data-a="set" data-k2="${key}" data-v="${Math.max(min, val - step)}" ${val <= min ? "disabled" : ""}>−</button><b>${val}${unit || ""}</b><button data-a="set" data-k2="${key}" data-v="${Math.min(max, val + step)}" ${val >= max ? "disabled" : ""}>+</button></div>`;
  }

  function hostSettings(p, nPlaying, total) {
    const st = p.settings;
    const ok = total === nPlaying && nPlaying >= LG.MIN_PLAYERS && Object.keys(st.roles).some((r) => st.roles[r] > 0 && (LG.isWolf(r) || meta(r).team === "wolves"));
    return `
    <div class="panel settings">
      <h2>⚙️ ${esc(t("lobby.settings"))}</h2>
      <label class="set-row"><span>🖥️ ${esc(t("opt.show"))}<small>${esc(t("opt.show.d"))}</small></span><input type="checkbox" data-a="toggle" data-k2="show" ${st.show ? "checked" : ""}></label>
      ${st.show ? `<button class="btn btn-sm" data-a="say-test">🔊 ${esc(t("show.test"))}</button>` : `<div class="set-row">
        <span>🎙️ ${esc(t("opt.narrator"))}</span>
        <select data-a="narr">
          <option value="" ${!st.narrator ? "selected" : ""}>${esc(t("opt.narrNone"))}</option>
          ${p.players.map((x) => `<option value="${x.id}" ${st.narrator === x.id ? "selected" : ""}>${esc(x.av + " " + x.name)}</option>`).join("")}
        </select>
      </div>
      <p class="hint">${esc(st.narrator ? t("opt.narrHint") : t("opt.autoHint"))}</p>
      ${st.narrator ? `<label class="set-row"><span>👆 ${esc(t("opt.manual"))}</span><input type="checkbox" data-a="toggle" data-k2="manual" ${st.manual ? "checked" : ""}></label>` : ""}
      <div class="set-row"><span>🗣️ ${esc(t("opt.voice"))}</span>
        <select data-a="voice">
          ${["host", "all", "screen", "off"].map((v) => `<option value="${v}" ${(st.voice !== "off" && st.tvSound ? "screen" : st.voice) === v ? "selected" : ""}>${esc(t("opt.voice." + v))}</option>`).join("")}
        </select></div>
      ${st.tvSound && st.voice !== "off" ? `<p class="hint">🖥️ ${esc(t("show.how", { code: p.code }))}</p>` : ""}`}

      <h3>${esc(t("lobby.roles"))}
        <label class="mini-toggle"><input type="checkbox" data-a="toggle" data-k2="auto" ${st.auto ? "checked" : ""}> ${esc(t("opt.auto"))}</label></h3>
      <div class="role-rows">
        ${LG.ROLE_ORDER.concat(LG.CUSTOM_IDS.filter(custom)).map((r) => {
          const n = st.roles[r] || 0, max = (LG.ROLES[r] || { max: 5 }).max, by = (LG.ROLES[r] || {}).group || 1;
          return `<div class="role-row ${n ? "on" : ""}" style="--rc:${meta(r).color}">
            <button class="rr-art" data-a="roleinfo" data-v="${r}"><img src="${art(r)}" alt=""></button>
            <span class="rr-name">${esc(roleName(r))}<small class="team-${meta(r).team}">${esc(t("team." + meta(r).team))}</small></span>
            <div class="stepper"><button data-a="role" data-v="${r}" data-d="${-by}" ${n <= 0 ? "disabled" : ""}>−</button><b>${n}</b><button data-a="role" data-v="${r}" data-d="${by}" ${n >= max ? "disabled" : ""}>+</button></div>
          </div>`;
        }).join("")}
      </div>

      <h3>${esc(t("lobby.options"))}</h3>
      <label class="set-row"><span>👁️ ${esc(t("opt.reveal"))}</span><input type="checkbox" data-a="toggle" data-k2="reveal" ${st.reveal ? "checked" : ""}></label>
      <label class="set-row"><span>🎖️ ${esc(t("opt.mayor"))}</span><input type="checkbox" data-a="toggle" data-k2="mayor" ${st.mayor ? "checked" : ""}></label>
      ${st.mayor ? `<div class="set-row"><span>🎖️ ${esc(t("opt.mayorSec"))}</span>${stepper("mayorSec", st.mayorSec || 180, 30, 900, 30, "s")}</div>` : ""}
      <div class="set-row"><span>🌙 ${esc(t("opt.nightSec"))}</span>${stepper("nightSec", st.nightSec, 15, 180, 5, "s")}</div>
      <div class="set-row"><span>💬 ${esc(t("opt.discussSec"))}</span>${stepper("discussSec", st.discussSec, 30, 900, 30, "s")}</div>
      <div class="set-row"><span>🗳️ ${esc(t("opt.voteSec"))}</span>${stepper("voteSec", st.voteSec, 20, 300, 10, "s")}</div>

      ${V.advanced(st)}

      <button class="btn btn-big btn-fire start" data-a="start" ${ok ? "" : "disabled"}>🌕 ${esc(t("lobby.start"))}</button>
      ${!ok ? `<p class="hint bad">${esc(total !== nPlaying ? t("err.count", { r: total, p: nPlaying }) : nPlaying < LG.MIN_PLAYERS ? t("err.min", { n: LG.MIN_PLAYERS }) : t("err.nowolf"))}</p>` : ""}
    </div>`;
  }

  // Sous l'écran de présentation : réglages dans la salle, commandes pendant la partie
  function showPanel(p) {
    const mute = navigator.userActivation && !navigator.userActivation.hasBeenActive ? `<button class="btn btn-gold btn-big" data-a="say-test">🔊 ${esc(t("show.wake"))}</button>` : "";
    const full = document.fullscreenEnabled ? `<button class="btn" data-a="full">⛶ ${esc(t("show.full"))}</button>` : "";
    if (p.phase === "lobby") {
      const playing = p.players.filter((x) => x.id !== p.settings.narrator).length;
      const total = Object.values(p.settings.roles).reduce((a, b) => a + b, 0);
      return `<div class="show-set" data-k="show-lobby">${mute}<div class="show-bar">${full}</div>${isHost() ? hostSettings(p, playing, total) : ""}</div>`;
    }
    const b = (a, label, more) => `<button class="btn" data-a="${a}" ${more || ""}>${label}</button>`;
    return `<div class="show-set" data-k="show-game">${mute}${p.phase === "end" ? "" : V.awayPanel() + V.hands()}<div class="show-bar">${p.phase === "end"
      ? `<button class="btn btn-fire" data-a="again">🎴 ${esc(t("end.same"))}</button>${isHost() ? b("restart", "⚙️ " + esc(t("end.lobby"))) : ""}`
      : b("npause", "⏯ " + esc(t("narr.pause"))) + b("nskip", "⏭ " + esc(t("narr.next"))) + b("nadd", "+30s") + b("nundo", "↶ " + esc(t("narr.undo")), V.boss().undo ? "" : "disabled") + (isHost() ? b("abort", "✖ " + esc(t("host.abort"))) : "")}${full}</div></div>`;
  }

  /* ================= DISCUSSION ================= */
  function chatPanel(where) {
    const p = pub();
    let msgs = allChat();
    if (where === "wolves") msgs = msgs.filter((m) => m.c === "wolves");
    const chan = where === "wolves" ? "wolves" : p && p.phase !== "lobby" && p.phase !== "end" ? priv().chan : "all";
    const canBurst = !(p && p.phase === "night" && inGame() && alive(me.id));
    return `
    <div class="panel chat chat-${where}" data-k="chat-${where}">
      <h2>💬 ${esc(t("chat.title"))} ${chan && chan !== "all" ? `<span class="chan chan-${chan}">${esc(t("chat.chan." + chan))}</span>` : ""}</h2>
      <div class="msgs" id="msgs-${where}">
        ${msgs.length ? msgs.map((m) => msgHtml(m)).join("") : `<p class="empty">${esc(t("chat.empty"))}</p>`}
      </div>
      ${canBurst ? `<div class="bursts">${BURSTS.map((e) => `<button data-a="burst" data-v="${e}">${e}</button>`).join("")}</div>` : ""}
      ${chan ? `<form class="chat-form" data-a="send">
        <input id="chatIn-${where}" maxlength="300" autocomplete="off" placeholder="${esc(t(chan === "wolves" ? "chat.phWolves" : chan === "dead" ? "chat.phDead" : "chat.ph"))}">
        <button class="btn btn-gold" type="submit" aria-label="${esc(t("chat.send"))}">➤</button>
      </form>` : `<p class="hint">${esc(t("chat.sleeping"))}</p>`}
    </div>`;
  }
  function msgHtml(m) {
    if (m.sys) return `<div class="msg sys" data-k="m${m.id}">${esc(t("sys." + m.sys, m.p))}</div>`;
    const p = player(m.f) || { name: "?", av: "❔", col: "#888" };
    const rx = Object.keys(m.r || {});
    return `<div class="msg ${m.f === me.id ? "mine" : ""} c-${m.c}" data-k="m${m.id}">
      ${avatar(p, "av-s")}
      <div class="bubble" data-a="react-open" data-id="${m.id}">
        <b style="color:${esc(p.col)}">${esc(p.name)}${m.c !== "all" ? ` <small>${m.c === "wolves" ? "🐺" : "👻"}</small>` : ""}</b>
        <span>${esc(m.x)}</span>
        ${rx.length ? `<div class="rx">${rx.map((e) => `<button class="${m.r[e].includes(me.id) ? "on" : ""}" data-a="react" data-id="${m.id}" data-v="${e}">${e} ${m.r[e].length}</button>`).join("")}</div>` : ""}
        ${ui.reactFor === m.id ? `<div class="rx-pick">${REACTS.map((e) => `<button data-a="react" data-id="${m.id}" data-v="${e}">${e}</button>`).join("")}</div>` : ""}
      </div>
    </div>`;
  }
  function renderChat() {
    document.querySelectorAll(".msgs").forEach((box) => {
      if (box.__lastCount !== box.childElementCount) { box.__lastCount = box.childElementCount; box.scrollTop = box.scrollHeight; }
    });
  }

  /* ================= PARTIE ================= */
  function timerHtml(step) {
    if (!step || !step.ends) return "";
    return `<div class="timer" data-ends="${step.ends}" data-k="tm-${step.id}-${step.sub}"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="tr-bg"/><circle cx="18" cy="18" r="16" class="tr-fg" pathLength="100"/></svg><span>…</span></div>`;
  }

  function hud(noTimer) {
    const p = pub(), g = G();
    const st = g.step || {};
    const label = p.phase === "night" ? `🌙 ${t("hud.night", { n: g.n })}` : p.phase === "day" ? `☀️ ${t("hud.day", { n: g.day })}` : p.phase === "deal" ? `🃏 ${t("hud.deal")}` : `🏁 ${t("hud.end")}`;
    const nAlive = g.seat.filter((id) => g.alive[id]).length;
    return `<div class="hud" data-k="hud">
      <span class="hud-phase">${esc(label)}</span>
      <span class="hud-alive">❤️ ${nAlive}/${g.seat.length}</span>
      ${g.paused ? `<span class="hud-pause">⏸ ${esc(t("hud.paused"))}</span>` : ""}
      ${V.eventChip()}
      ${noTimer ? "" : timerHtml(st)}
    </div>`;
  }

  function viewGame() {
    const p = pub(), g = G();
    if (!p || !g) return `<div class="loading">…</div>`;
    if (isNarr()) return viewNarrator();
    const st = g.step || {};
    let main = "";
    if (p.phase === "end") main = stageEnd();
    else if (!inGame()) main = stageSpectator();
    else if (st.t === "deal") main = stageDeal();
    else if (p.phase === "night") main = stageNight();
    else main = stageDay();
    const dead = inGame() && !alive(me.id) && p.phase !== "end";
    if (dead) main += V.ghost();
    const bar = inGame() && p.phase !== "end" && st.t !== "deal";
    return `<section class="game${bar ? " has-bar" : ""}${isHost() && !isNarr() && p.phase !== "end" ? " has-hostbar" : ""}" data-k="game">
      ${hud()}
      ${dead ? `<div class="dead-ribbon">💀 ${esc(t("game.youDead"))}</div>` : ""}
      ${p.phase === "night" && g.n === 1 && alive(me.id) && st.t === "nightfall" ? V.guide() : ""}
      ${ui.subtitle && p.phase !== "end" ? `<div class="subtitle" data-k="sub-${ui.lastCue}"><span>📜</span> ${esc(ui.subtitle)}</div>` : ""}
      <div class="stage" data-k="stage-${st.t}-${st.id}">${main}</div>
      ${isHost() && p.phase !== "end" ? V.awayPanel() + V.hands() + V.warn() : ""}
      ${hostBar()}
      ${inGame() && p.phase !== "end" && st.t !== "deal" ? `<div class="bottom-bar">
        <button class="peek-btn" data-hold="peek">🂠 ${esc(t("game.myRole"))}</button>
        <button class="btn btn-sm" data-a="help" aria-label="${esc(t("help.title"))}">❓</button>
        <button class="btn btn-sm" data-a="notes" aria-label="${esc(t("notes.title"))}">📓</button>
        <button class="btn btn-sm" data-a="drawer" data-v="players" aria-label="${esc(t("game.players"))}">👥</button>
      </div>` : ""}
    </section>`;
  }

  function hostBar() {
    const p = pub();
    if (!isHost() || isNarr() || p.phase === "end") return "";
    return `<div class="host-bar">
      <button class="btn btn-xs" data-a="hostmenu">👑 ${esc(t("host.menu"))}</button>
      ${ui.hostMenu ? `<div class="host-menu">
        <button class="btn btn-sm" data-a="nskip">⏭ ${esc(t("narr.next"))}</button>
        <button class="btn btn-sm" data-a="nadd">+30s</button>
        <button class="btn btn-sm" data-a="npause">⏯ ${esc(t("narr.pause"))}</button>
        <button class="btn btn-sm" data-a="nundo" ${V.boss().undo ? "" : "disabled"}>↶ ${esc(t("narr.undo"))}</button>
        <button class="btn btn-sm" data-a="sheet" data-v="give">📲 ${esc(t("host.give"))}</button>
        <button class="btn btn-sm btn-danger" data-a="abort">✖ ${esc(t("host.abort"))}</button>
      </div>` : ""}
    </div>`;
  }

  /* --- Distribution & explication de la carte --- */
  function stageDeal() {
    const pv = priv(), g = G();
    const r = pv.role;
    if (!r) return `<div class="center"><div class="card-back spin"></div></div>`;
    const flipped = !!ui.flipped.deal;
    const m = meta(r);
    return `<div class="deal">
      <h2 class="stage-title">${esc(t("deal.title"))}</h2>
      <p class="hint">${esc(flipped ? t("deal.hide") : t("deal.tap"))}</p>
      <button class="flip ${flipped ? "is-flipped" : ""}" data-a="flip" aria-label="${esc(t("deal.tap"))}">
        <span class="flip-inner">
          <span class="flip-face back"><img src="${art("back")}" alt=""></span>
          <span class="flip-face front">${roleCard(r, { team: true, cls: "big" })}</span>
        </span>
      </button>
      ${flipped ? `<div class="explain panel" style="--rc:${m.color}">
        <h3>${esc(t("deal.youAre", { role: roleName(r) }))}</h3>
        <p>${esc(roleDesc(r))}</p>
        <p class="goal">🎯 ${esc(goal(r))}</p>
        ${g.jobs && g.jobs[me.id] ? `<p>🧰 ${esc(t("deal.job", { job: t("job." + g.jobs[me.id]) }))} ${esc(t("job." + g.jobs[me.id] + ".d"))}</p>` : ""}
        ${pv.pack && pv.pack.length > 1 ? `<p class="pack">🐺 ${esc(t("deal.pack"))} ${pv.pack.filter((x) => x !== me.id).map((x) => avatar(player(x), "av-s") + " " + esc(pname(x))).join(" · ")}</p>` : ""}
        <div class="howto">
          ${pub().settings.sameNight ? `<p>📱 ${esc(t("help.nightSame"))}</p>` : `<p>📳 ${esc(t(A.canVibrate() ? "deal.howVib" : A.prefs().signal === "light" ? "deal.howLight" : "deal.howNoVib"))}</p>
          <p>🙈 ${esc(t("deal.howEyes"))}</p>`}
          <p>🂠 ${esc(t("deal.howPeek"))}</p>
        </div>
        ${V.guide()}
        ${pv.ready ? `<div class="ready-wait"><div class="dots"><i></i><i></i><i></i></div>${esc(t("deal.waiting", { n: g.ready, total: g.seat.length }))}</div>`
          : `<button class="btn btn-big btn-gold" data-a="ready">✓ ${esc(t("deal.ready"))}</button>`}
      </div>` : ""}
    </div>`;
  }

  function goal(r) { return LG.ROLES[r] && r in { piper: 1, angel: 1 } ? t("goal." + r) : t("goal." + meta(r).team); }

  /* --- Nuit --- */
  function stageNight() {
    const pv = priv(), g = G(), st = g.step || {};
    const me_alive = alive(me.id);
    const a = pv.act;
    let body = "";
    if (pv.secret && st.sub !== "end") body = secretPanel(st, pv);
    else if (me_alive && a && st.sub === "act") body = actionPanel(a);
    else if (me_alive && pv.spy && st.sub === "act") body = spyPanel(pv.spy);
    else if (me_alive && st.sub === "act" && st.t === pv.role && pv.kin) body = meetPanel(st.t, pv.kin);
    else if (me_alive && pub().settings.sameNight && st.t !== "nightfall") body = sameNight(st);
    else {
      const myTurn = me_alive && st.sub === "call" && isMyRoleStep(st.t);
      body = `<div class="sleep ${myTurn ? "wake-up" : ""}">
        <div class="moon-big"></div>
        <h2>${esc(myTurn ? t("night.yourTurn") : st.t === "nightfall" ? t("night.fall") : t("night.closeEyes"))}</h2>
        <p class="hint">${esc(myTurn ? t("night.openEyes") : me_alive ? t("night.wait") : t("night.deadWatch"))}</p>
        ${st.t === "wolves" && st.sub !== "end" ? `<div class="eyes-row"><i></i><i></i><i></i></div>` : ""}
      </div>`;
    }
    // résultat de voyante / renard affiché juste après l'action
    return body;
  }
  function isMyRoleStep(t0) {
    const pv = priv(), r = pv.role;
    if (t0 === "wolves") return LG.isWolf(r);
    if (t0 === "wolves" && pv.pack) return true;
    return t0 === r;
  }

  // Secret personnel (amoureux, charmés) : le même écran fermé sur tous les téléphones,
  // il ne montre son contenu que tant que le doigt reste posé
  function secretPanel(st, pv) {
    const k = st.t, done = pv.secret.done, seen = ui.secretSeen === st.id;
    const hit = k === "lovers" ? !!pv.lover : (pv.charmed || []).includes(me.id);
    const inside = !ui.secretOpen ? `<span class="secret-in"><i class="secret-ico">🤫</i><b>${esc(t("secret.hold"))}</b><small>${esc(t("secret.hide"))}</small></span>`
      : !hit ? `<span class="secret-in"><span class="lovers-pair">${avatar(me, "av-l")}</span><b>${esc(t("secret.no." + k))}</b><small>${esc(t("secret.no.d"))}</small></span>`
      : k === "lovers" ? `<span class="secret-in"><span class="lovers-pair">${avatar(me, "av-l")}❤️${avatar(player(pv.lover), "av-l")}</span><b>${esc(t("lovers.title"))}</b><small>${esc(t("lovers.text", { name: pname(pv.lover) }))}</small></span>`
      : `<span class="secret-in"><span class="lovers-pair">${pv.charmed.filter((id) => alive(id)).map((id) => avatar(player(id), "")).join("")}</span><b>${esc(t("meet.charmed"))}</b><small>${esc(names(pv.charmed.filter((id) => alive(id))))}</small></span>`;
    return `<div class="act secret-act"><h2>${esc(t("secret.title"))}</h2>
      <button class="secret" data-hold="secret">${inside}</button>
      ${done ? `<p class="done">✓ ${esc(t("secret.done"))}</p>` : `<button class="btn btn-big btn-gold" data-a="ready" ${seen && st.sub === "act" ? "" : "disabled"}>✓ ${esc(t("secret.seen"))}</button>`}</div>`;
  }

  // Se reconnaître : sœurs, frères
  function meetPanel(k, ids) {
    return `<div class="act lovers"><h2>${esc(t("meet." + k))}</h2><div class="lovers-pair">${ids.filter((id) => alive(id)).map((id) => `<span class="meet">${avatar(player(id), "av-l")}<small>${esc(pname(id))}</small></span>`).join("")}</div></div>`;
  }
  // Même écran pour tous : ceux qui n'ont rien à faire voient la même grille
  function sameNight(st) {
    const p = pub(), g = G(), on = p.settings.decoy && st.sub === "act", done = ui.decoyDone === ui.stepId;
    const sel = ui.sel[0];
    return `<div class="act"><div class="act-head"><div><h2>${esc(t(on ? "same.pick" : "same.wait"))}</h2><p>${esc(t(on ? "same.pickHint" : "same.waitHint"))}</p></div></div>
      ${done ? `<p class="done">✓ ${esc(t("act.done"))}</p>` : `<div class="tiles">${g.seat.filter((id) => g.alive[id]).map((id) => tile(id, { a: on ? "sel" : null, sel: sel === id, dis: !on })).join("")}</div>
      <div class="act-btns"><button class="btn btn-gold btn-big" data-a="decoy" ${on && sel ? "" : "disabled"}>${esc(t("act.confirm"))}</button></div>`}</div>`;
  }

  function tile(id, o) {
    o = o || {};
    const p = player(id) || { name: "?", av: "❔", col: "#888" };
    const g = G();
    const dead = g && !g.alive[id];
    const cls = ["tile", o.sel ? "sel" : "", o.dis ? "dis" : "", dead ? "dead" : "", id === me.id ? "me" : "", o.cls || ""].join(" ");
    const badges = [];
    if (g && g.mayor === id) badges.push("🎖️");
    if (g && g.idiots && g.idiots[id]) badges.push("🃏");
    if (o.badge) badges.push(o.badge);
    const jt = V.jobTag(id);
    return `<button class="${cls}" ${o.a && !o.dis ? `data-a="${o.a}" data-id="${id}"` : "disabled"} data-k="t-${id}">
      ${avatar(p)}
      <span class="t-name">${esc(p.name)}${id === me.id ? ` <small>(${esc(t("game.you"))})</small>` : ""}</span>
      ${badges.length ? `<span class="t-badges">${badges.join("")}</span>` : ""}
      ${jt ? `<span class="t-job">${jt}</span>` : ""}
      ${o.count ? `<span class="t-count">${o.count}</span>` : ""}
      ${o.voters && o.voters.length ? `<span class="t-voters">${o.voters.map((v) => avatar(player(v), "av-xs")).join("")}</span>` : ""}
      ${o.role ? `<span class="t-role"><img src="${art(o.role)}" alt="">${esc(roleName(o.role))}</span>` : ""}
      ${dead && !o.role ? `<span class="t-dead">✝</span>` : ""}
    </button>`;
  }

  function actionPanel(a) {
    const pv = priv(), g = G();
    const lastKnow = (pv.know || []).slice(-1)[0];
    const head = (k, p) => `<div class="act-head" style="--rc:${meta(pv.role).color}"><img src="${art(pv.role)}" alt=""><div><h2>${esc(t("act." + (a.power || a.t) + ".title", p))}</h2><p>${esc(t("act." + (a.power || a.t) + ".hint", p))}</p></div></div>`;
    switch (a.power || a.t) {
      case "seer": case "fox":
        if (a.done && lastKnow && (lastKnow.k === "seer" || lastKnow.k === "fox") && lastKnow.n === g.n) {
          if (lastKnow.k === "seer") return `<div class="act">${head()}<div class="vision">${avatar(player(lastKnow.p), "av-l")}<p>${esc(t("act.seer.result", { name: pname(lastKnow.p) }))}</p>${roleCard(lastKnow.r, { team: true, cls: "reveal-in" })}</div></div>`;
          return `<div class="act">${head()}<div class="vision fox-res ${lastKnow.yes ? "yes" : "no"}"><p>${esc(t(lastKnow.yes ? "act.fox.yes" : "act.fox.no", { names: names(lastKnow.near) }))}</p><div class="big-emo">${lastKnow.yes ? "🐺❗" : "🌿"}</div></div></div>`;
        }
      // falls through
      case "probe": case "shield": case "curse": case "mute": case "strike": case "wildchild":
        if (a.power === "probe" && a.done && lastKnow && lastKnow.k === "probe" && lastKnow.n === g.n) return `<div class="act">${head()}<div class="vision fox-res ${lastKnow.yes ? "yes" : "no"}">${avatar(player(lastKnow.p), "av-l")}<p>${esc(t(lastKnow.yes ? "act.probe.yes" : "act.probe.no", { name: pname(lastKnow.p) }))}</p></div></div>`;
      // falls through
      case "guard": case "raven": case "lonewolf": case "hunter": case "successor": case "tiebreak": {
        if (a.done) return `<div class="act">${head()}<p class="done">✓ ${esc(t("act.done"))}</p></div>`;
        const opts = a.t === "tiebreak" ? a.opts : g.seat.filter((id) => g.alive[id] || false);
        const list = a.t === "tiebreak" ? a.opts : opts;
        const sel = ui.sel[0];
        const skippable = ["raven", "lonewolf"].includes(a.t) || a.power === "strike";
        const last = a.t === "guard" || a.power === "shield" ? a.last : null;
        return `<div class="act">${head()}
          ${last ? `<div class="recall">🛡️ ${esc(t(alive(last) ? "act.guard.last" : "act.guard.lastDead", { name: pname(last) }))}</div>` : a.t === "guard" ? `<div class="recall">🛡️ ${esc(t("act.guard.none"))}</div>` : ""}
          ${V.table(list, (id) => tile(id, { a: "sel", sel: sel === id, dis: !a.opts.includes(id), badge: last === id ? "🚫" : "" }))}
          <div class="act-btns">
            ${skippable ? `<button class="btn" data-a="pick-none">${esc(t("act.skip"))}</button>` : ""}
            <button class="btn btn-gold btn-big" data-a="confirm" ${sel ? "" : "disabled"}>${esc(t("act.confirm"))}${sel ? " · " + esc(pname(sel)) : ""}</button>
          </div></div>`;
      }
      case "piper": {
        if (a.done) return `<div class="act">${head()}<p class="done">🎶 ${esc(t("act.done"))}</p></div>`;
        return `<div class="act">${head()}
          <div class="tiles">${g.seat.filter((id) => g.alive[id] && id !== me.id).map((id) => tile(id, { a: "sel2", dis: !a.opts.includes(id), sel: ui.sel.includes(id), badge: a.opts.includes(id) ? "" : "🎶" })).join("")}</div>
          <div class="act-btns"><button class="btn btn-gold btn-big" data-a="confirm2" ${ui.sel.length === a.need ? "" : "disabled"}>${esc(t("act.confirm"))} (${ui.sel.length}/${a.need})</button></div></div>`;
      }
      case "cupid": {
        if (a.done) return `<div class="act">${head()}<p class="done">💘 ${esc(t("act.cupid.done", { a: pname(a.cur[0]), b: pname(a.cur[1]) }))}</p></div>`;
        return `<div class="act">${head()}
          <div class="tiles">${a.opts.map((id) => tile(id, { a: "sel2", sel: ui.sel.includes(id), badge: ui.sel.includes(id) ? "💘" : "" })).join("")}</div>
          <div class="act-btns"><button class="btn btn-gold btn-big" data-a="confirm2" ${ui.sel.length === 2 ? "" : "disabled"}>${esc(t("act.confirm"))} (${ui.sel.length}/2)</button></div></div>`;
      }
      case "wolves": {
        const votes = a.votes || {};
        const count = {};
        Object.keys(votes).forEach((w) => { if (votes[w]) (count[votes[w]] = count[votes[w]] || []).push(w); });
        const mine = votes[me.id];
        const caught = (pv.know || []).filter((k) => k.k === "girl" && k.n === g.n).slice(-1)[0];
        return `<div class="act wolves-act">${head()}
          ${caught ? `<div class="alert">👁️ ${esc(t("act.wolves.caught", { name: pname(caught.p) }))}</div>` : ""}
          <div class="tiles">${g.seat.filter((id) => g.alive[id]).map((id) => tile(id, { a: a.opts.includes(id) ? "wolfvote" : null, dis: !a.opts.includes(id), sel: mine === id, voters: count[id], cls: !a.opts.includes(id) ? "packmate" : "", badge: !a.opts.includes(id) ? "🐺" : "" })).join("")}</div>
          <p class="hint">${esc(t("act.wolves.agree"))}</p>
          ${chatPanel("wolves")}
        </div>`;
      }
      case "witch": {
        if (a.done) return `<div class="act">${head()}<p class="done">✓ ${esc(t("act.done"))}</p></div>`;
        const w = ui.witch;
        return `<div class="act witch-act">${head()}
          <div class="witch-victim">${a.victim ? `${avatar(player(a.victim), "av-l")}<p>${esc(t("act.witch.victim", { name: pname(a.victim) }))}</p>` : `<p>${esc(t("act.witch.noVictim"))}</p>`}</div>
          <div class="potions">
            <button class="potion life ${w.save ? "on" : ""}" data-a="w-save" ${a.heal && a.victim && !a.saved ? "" : "disabled"}>🧪<b>${esc(t("act.witch.save"))}</b><small>${esc(a.heal ? t("act.witch.left") : t("act.witch.used"))}</small></button>
            <button class="potion death ${w.poisonMode || w.kill ? "on" : ""}" data-a="w-poison" ${a.poison ? "" : "disabled"}>☠️<b>${esc(t("act.witch.kill"))}</b><small>${esc(a.poison ? t("act.witch.left") : t("act.witch.used"))}</small></button>
          </div>
          ${w.poisonMode ? `<p class="hint">${esc(t("act.witch.pick"))}</p><div class="tiles">${a.opts.map((id) => tile(id, { a: "w-kill", sel: w.kill === id, badge: w.kill === id ? "☠️" : "" })).join("")}</div>` : ""}
          <div class="act-btns"><button class="btn btn-gold btn-big" data-a="w-done">${esc(w.save || w.kill ? t("act.confirm") : t("act.witch.nothing"))}</button></div>
        </div>`;
      }
    }
    return "";
  }

  function spyPanel(spy) {
    return `<div class="act spy-act">
      <div class="act-head" style="--rc:${meta("girl").color}"><img src="${art("girl")}" alt=""><div><h2>${esc(t("act.girl.title"))}</h2><p>${esc(t("act.girl.hint"))}</p></div></div>
      <button class="spy-btn ${spy.on ? "on" : ""}" data-hold="spy">👁️<span>${esc(t(spy.on ? "act.girl.spying" : "act.girl.hold"))}</span></button>
      <div class="spy-view ${spy.on ? "on" : ""}">${spy.on ? (spy.see.length ? spy.see.map((id) => `<span class="blur-name">${esc(pname(id))}</span>`).join("") : `<span>${esc(t("act.girl.nothing"))}</span>`) : ""}</div>
      <p class="hint warn">⚠️ ${esc(t("act.girl.risk"))}</p>
    </div>`;
  }

  /* --- Jour --- */
  function stageDay() {
    const p = pub(), pv = priv(), g = G(), st = g.step || {};
    switch (st.t) {
      case "dawn": return stageDawn(st);
      case "mayor": case "vote": return stageVote(st);
      case "discuss": return stageDiscuss(st);
      case "tiebreak": {
        if (pv.act && pv.act.t === "tiebreak") return actionPanel(pv.act);
        return `<div class="center-msg"><div class="big-emo">⚖️</div><h2>${esc(t("tie.title"))}</h2><p>${esc(t("tie.wait", { name: pname(g.mayor), names: names(st.tied || []) }))}</p></div>`;
      }
      case "verdict": return stageVerdict(st);
      case "defense": return defense(st);
      case "hunter": case "successor": {
        if (st.sub === "act" && pv.act && pv.act.t === st.t) return actionPanel(pv.act);
        if (st.sub === "end") {
          if (st.t === "hunter") return `<div class="center-msg shot-anim"><div class="big-emo">🎯</div><h2>${esc(st.target ? t("n.shot", { name: pname(st.target) }) : t("n.shot.none"))}</h2>${(st.deaths || []).map((d) => deathCard(d)).join("")}</div>`;
          return `<div class="center-msg"><div class="big-emo">🎖️</div><h2>${esc(t("n.newMayor", { name: pname(st.choice) }))}</h2>${avatar(player(st.choice), "av-xl")}</div>`;
        }
        return `<div class="center-msg"><div class="big-emo">${st.t === "hunter" ? "🎯" : "🎖️"}</div><h2>${esc(t(st.t === "hunter" ? "n.hunter" : "n.successor", { name: pname(st.pid) }))}</h2></div>`;
      }
    }
    return `<div class="center-msg"><div class="sun-big"></div></div>`;
  }

  function deathCard(d) {
    const p = player(d.id);
    const k = "dc-" + d.id;
    return `<div class="death" data-k="${k}">
      <div class="death-av">${avatar(p, "av-l")}<span class="grave">🪦</span></div>
      <div class="death-txt"><b>${esc(pname(d.id))}</b><span>${CAUSE_ICON[d.cause] || "⚰️"} ${esc(t("cause." + d.cause))}</span></div>
      ${d.role ? `<div class="death-role"><img src="${art(d.role)}" alt=""><span>${esc(roleName(d.role))}</span></div>` : ""}
    </div>`;
  }

  function stageDawn(st) {
    const ds = st.deaths || [];
    return `<div class="dawn">
      <div class="sunrise"></div>
      <h2 class="stage-title">${esc(t("dawn.title"))}</h2>
      ${V.eventNote(st.event)}
      ${ds.length ? `<div class="deaths">${ds.map((d, i) => `<div style="--d:${1.2 + i * 1.4}s" class="death-wrap">${deathCard(d)}</div>`).join("")}</div>`
        : `<div class="nobody"><div class="big-emo">🌅</div><p>${esc(t("n.dawn.none"))}</p></div>`}
      ${st.bear != null ? `<div class="raven-note">🐻 ${esc(t(st.bear ? "n.bear" : "n.bearCalm"))}</div>` : ""}
      ${(st.marks || []).length ? `<div class="raven-note">🧿 ${esc(t("n.curse", { names: names(st.marks) }))}</div>` : ""}
      ${st.mute ? `<div class="raven-note">🤐 ${esc(t("n.mute", { name: pname(st.mute) }))}</div>` : ""}
      ${st.raven ? `<div class="raven-note">🪶 ${esc(t("n.raven", { name: pname(st.raven) }))}</div>` : ""}
    </div>`;
  }

  function defense(st) {
    return `<div class="center-msg"><div class="big-emo">🎤</div><h2>${esc(t("defense.title"))}</h2><p>${esc(t("n.defense", { names: names(st.tied || []) }))}</p><div class="lovers-pair">${(st.tied || []).map((id) => `<span class="meet">${avatar(player(id), "av-l")}<small>${esc(pname(id))}</small></span>`).join("")}</div></div>`;
  }

  function stageDiscuss(st) {
    const g = G();
    const ready = st.ready || [];
    const canVote = inGame() && alive(me.id) && !(g.idiots && g.idiots[me.id]);
    return `<div class="discuss">
      <h2 class="stage-title">🗣️ ${esc(t("discuss.title"))}</h2>
      <p class="hint">${esc(t("discuss.hint"))}</p>
      ${V.talk(st)}
      ${V.table(g.seat, (id) => tile(id, { badge: (ready.includes(id) ? "🗳️" : "") + (g.bread === id ? "🥖" : "") + (g.defend === id ? "📜" : "") + (g.smith === id ? "⚒️" : ""), cls: (st.floor || st.turn) === id ? "talking" : "", role: (g.roles || {})[id] }))}
      ${(g.voteLog || []).length ? `<button class="link" data-a="sheet" data-v="votes">🗺️ ${esc(t("map.title"))}</button>` : ""}
      ${canVote ? `<button class="btn btn-big ${ready.includes(me.id) ? "btn-on" : "btn-gold"}" data-a="ready">🗳️ ${esc(t(ready.includes(me.id) ? "discuss.readyOn" : "discuss.ready"))} (${ready.length}/${st.total || 0})</button>` : ""}
      ${V.job(st)}
    </div>`;
  }

  function stageVote(st) {
    const g = G(), pv = priv();
    const votes = st.votes || {};
    const by = {};
    Object.keys(votes).forEach((v) => (by[votes[v]] = by[votes[v]] || []).push(v));
    const mine = st.secret ? pv.myVote : votes[me.id];
    const muted = st.mute === me.id && st.t === "vote";
    const extra = st.extra || {}, only = st.only;
    const canVote = !muted && inGame() && alive(me.id) && (st.t === "mayor" || !(g.idiots && g.idiots[me.id])) && st.sub === "act";
    const isMayorVote = st.t === "mayor";
    if (isMayorVote && st.sub === "end" && st.elected) {
      return `<div class="center-msg elected"><div class="big-emo">🎖️</div>${avatar(player(st.elected), "av-xl")}<h2>${esc(t("n.elected", { name: pname(st.elected) }))}</h2><p class="hint">${esc(t("mayor.power"))}</p></div>`;
    }
    const weight = (v) => (!isMayorVote && (st.w || {})[v]) || 1;
    return `<div class="vote">
      <h2 class="stage-title">${isMayorVote ? "🎖️ " + esc(t("mayor.title")) : "⚖️ " + esc(t(st.second ? "vote.second" : "vote.title"))}</h2>
      ${st.secret ? `<p class="hint">🤫 ${esc(t("vote.secret"))}</p>` : ""}
      <p class="hint">${esc(isMayorVote ? t("mayor.hint") : t("vote.hint"))}${!isMayorVote && g.mayor && g.alive[g.mayor] ? " " + esc(t("vote.mayorX2")) : ""}</p>
      ${V.table(g.seat.filter((id) => g.alive[id] && (!only || only.includes(id))), (id) => {
        const vs = by[id] || [], ex = isMayorVote ? 0 : extra[id] || 0;
        const n = Math.max(0, vs.reduce((s, v) => s + weight(v), 0) + ex);
        const ok = isMayorVote || id !== me.id;
        return tile(id, { a: canVote && ok ? "vote" : null, dis: !canVote || !ok, sel: mine === id, voters: vs, count: n || "", badge: (ex ? (ex > 0 ? "+" : "") + ex : "") + (st.secret && (st.voted || []).includes(id) ? "✓" : "") });
      })}
      <p class="vote-count">${esc(t("vote.progress", { n: st.done || 0, total: st.total || 0 }))}</p>
      ${muted ? `<p class="hint">🤐 ${esc(t("n.mute", { name: pname(me.id) }))}</p>` : ""}
      ${V.job(st)}
      ${!canVote && inGame() && alive(me.id) && g.idiots && g.idiots[me.id] ? `<p class="hint">${esc(t("vote.idiot"))}</p>` : ""}
    </div>`;
  }

  function stageVerdict(st) {
    const r = st.res || {};
    if (r.none) return `<div class="center-msg"><div class="big-emo">🤷</div><h2>${esc(r.feast ? t("n.verdict.feast") : r.tie ? t("n.verdict.tie") : t("n.verdict.none"))}</h2>${lastVotes()}</div>`;
    if (r.idiot) return `<div class="center-msg"><div class="big-emo">🃏</div>${avatar(player(r.id), "av-xl")}<h2>${esc(t("n.verdict.idiot", { name: pname(r.id) }))}</h2>${roleCard("idiot", { cls: "reveal-in" })}</div>`;
    return `<div class="verdict">
      <div class="gallows">⚖️</div>
      <h2 class="stage-title">${esc(t("n.verdict.out", { name: pname(r.id) }))}</h2>
      ${r.byMayor ? `<p class="hint">🎖️ ${esc(r.tie ? t("n.tieMayor", { names: names(r.tie) }) : t("verdict.byMayor"))}</p>` : ""}
      <div class="deaths">${(r.deaths || []).map((d, i) => `<div style="--d:${0.8 + i * 1.4}s" class="death-wrap">${deathCard(d)}</div>`).join("")}</div>
      ${lastVotes()}
    </div>`;
  }
  // Qui a voté contre qui : tous les tours du jour
  function lastVotes() { const g = G(); return (g.voteLog || []).filter((v) => v.day === g.day).map(V.voteMap).join(""); }

  function stageSpectator() {
    const g = G();
    return `<div class="center-msg"><div class="big-emo">👀</div><h2>${esc(t("spec.title"))}</h2><p>${esc(t("spec.text"))}</p>
      <div class="tiles">${g.seat.map((id) => tile(id, { role: (g.roles || {})[id] })).join("")}</div></div>`;
  }

  function stageEnd() {
    const g = G();
    const w = g.winner;
    const won = (g.winners || []).includes(me.id);
    const face = { village: "villager", wolves: "wolf", lonewolf: "lonewolf", lovers: "cupid", angel: "angel", piper: "piper", nobody: "back" }[w] || "back";
    const deathOf = {};
    (g.log || []).forEach((l) => { if (l.k === "death") deathOf[l.p.id] = l.p.cause; });
    return `<div class="end">
      ${won ? `<div class="confetti" data-k="confetti">${Array.from({ length: 60 }, (_, i) => `<i style="--x:${(i * 37) % 100};--d:${(i % 10) / 3}s;--c:${COLORS[i % COLORS.length]};--r:${(i * 53) % 360}deg"></i>`).join("")}</div>` : ""}
      <img class="end-art" src="${art(face)}" alt="">
      <h2 class="end-title">${esc(t("end." + w))}</h2>
      ${inGame() ? `<p class="end-me ${won ? "won" : "lost"}">${esc(t(won ? "end.won" : "end.lost"))}</p>` : ""}
      <div class="tiles end-tiles">${g.seat.map((id) => tile(id, { role: g.roles[id], cls: (g.winners || []).includes(id) ? "winner" : "", badge: (g.lovers || []).includes(id) ? "💘" : (CAUSE_ICON[deathOf[id]] || "") + ((g.origin || {})[id] ? "🌿" : "") })).join("")}</div>
      ${V.best()}
      ${(g.voteLog || []).length ? `<button class="btn" data-a="sheet" data-v="votes">🗺️ ${esc(t("map.title"))}</button>` : ""}
      ${storyHtml(g)}
      <div class="act-btns">
        ${ui.parent ? `<button class="btn btn-gold" data-a="reunite">🏘️ ${esc(t("split.back"))}</button>` : ""}
        ${isHost() ? `<button class="btn btn-big btn-fire" data-a="again">🎴 ${esc(t("end.same"))}</button><button class="btn" data-a="restart">⚙️ ${esc(t("end.lobby"))}</button>` : `<p class="hint">${esc(t("end.waitHost"))}</p>`}
        <button class="btn" data-a="leave">🚪 ${esc(t("end.leave"))}</button>
      </div>
    </div>`;
  }
  function storyHtml(g) {
    const log = (g.log || []).filter((l) => l.k === "death" || l.k === "night");
    if (!log.length) return "";
    return `<details class="panel story"><summary>📖 ${esc(t("end.story"))}</summary><ol>${log.map((l) => l.k === "night"
      ? `<li class="st-night">🌙 ${esc(t("hud.night", { n: l.p.n }))}</li>`
      : `<li>${CAUSE_ICON[l.p.cause] || "⚰️"} ${esc(pname(l.p.id))} — ${esc(t("cause." + l.p.cause))} <i>(${esc(roleName(g.roles[l.p.id]))})</i></li>`).join("")}</ol></details>`;
  }

  /* --- Écran du narrateur --- */
  function viewNarrator() {
    const p = pub(), g = G(), pv = priv(), n = pv.narr || {};
    const st = g.step || {};
    const roles = n.roles || {};
    const acts = n.acts || {};
    const marks = {};
    const mark = (id, e) => { if (id) (marks[id] = marks[id] || []).push(e); };
    if (g.mayor) mark(g.mayor, "🎖️");
    (n.lovers || []).forEach((id) => mark(id, "💘"));
    if (p.phase === "night") {
      if (acts.guard) mark(acts.guard, "🛡️");
      if (acts.victim) mark(acts.victim, "🐺🎯");
      if (acts.save) mark(acts.victim, "🧪");
      if (acts.poison) mark(acts.poison, "☠️");
      if (acts.seer) mark(acts.seer, "🔮");
      if (acts.lone) mark(acts.lone, "🌑");
    }
    if (n.raven) mark(n.raven, "🪶");
    if (st.t !== "deal" && p.phase === "night") (n.missing || []).forEach((id) => mark(id, "⏳"));
    Object.keys(n.charmed || {}).forEach((id) => mark(id, "🎶"));
    Object.keys(n.origin || {}).forEach((id) => mark(id, "🌿"));
    Object.keys(n.model || {}).forEach((id) => mark(n.model[id], "⭐"));
    (n.marks || []).forEach((id) => mark(id, "🧿"));
    if (n.mute) mark(n.mute, "🤐");
    const script = ui.subtitle || cueText(p.cue || {});
    if (ui.mini && p.phase !== "end") return V.narrMini(script);
    const waiting = st.ends == null && st.t !== "deal" && p.phase !== "end";
    const wolvesLive = st.t === "wolves" ? Object.keys(acts.wolfVotes || {}).map((w) => `${esc(pname(w))} → ${esc(acts.wolfVotes[w] ? pname(acts.wolfVotes[w]) : "…")}`).join("<br>") : "";
    return `<section class="game narr" data-k="narr">
      ${hud()}
      <div class="panel script">
        <div class="script-tag">🎙️ ${esc(t("narr.read"))} <button class="btn btn-xs" data-a="mini">⤡ ${esc(t("narr.mini"))}</button></div>
        <p class="script-text">${esc(script || "…")}</p>
        <div class="step-name">${esc(t("narr.step"))} : <b>${esc(stepLabel(st))}</b> ${st.sub ? `<small>(${esc(t("sub." + st.sub))})</small>` : ""}</div>
        ${wolvesLive ? `<div class="narr-live">${wolvesLive}</div>` : ""}
        ${n.spy ? `<div class="narr-live">👁️ ${esc(t("narr.spying"))}</div>` : ""}
        ${V.warn()}
        ${(n.missing || []).length && p.phase !== "deal" ? `<div class="narr-live">⏳ ${esc(t("narr.waiting", { names: names(n.missing) }))}</div>` : ""}
        <div class="narr-btns">
          <button class="btn btn-big ${waiting ? "btn-fire pulse" : "btn-gold"}" data-a="nskip">▶ ${esc(t("narr.next"))}</button>
          <button class="btn" data-a="nadd">+30s</button>
          <button class="btn" data-a="npause">⏯</button>
        </div>
        <button class="btn btn-sm" data-a="nundo" ${V.boss().undo ? "" : "disabled"}>↶ ${esc(t("narr.undo"))}</button>
        ${isHost() ? `<button class="btn btn-sm" data-a="sheet" data-v="give">📲 ${esc(t("host.give"))}</button> <button class="btn btn-sm btn-danger" data-a="abort">✖ ${esc(t("host.abort"))}</button>` : ""}
        ${V.hands()}
        ${p.phase === "end" ? `<div class="act-btns"><button class="btn btn-fire btn-big" data-a="again">🎴 ${esc(t("end.same"))}</button>${isHost() ? `<button class="btn" data-a="restart">⚙️ ${esc(t("end.lobby"))}</button>` : ""}</div>` : ""}
      </div>
      ${V.awayPanel()}
      ${p.phase === "end" ? V.best() : ""}
      ${st.t === "discuss" ? V.talk(st) : st.t === "verdict" ? lastVotes() : ""}
      ${p.phase === "deal" ? `<p class="hint center">${esc(t("deal.waiting", { n: g.ready, total: g.seat.length }))}</p>` : ""}
      <div class="panel">
        <h2>${esc(t("narr.table"))}</h2>
        ${V.table(g.seat, (id) => tile(id, { role: roles[id], badge: (marks[id] || []).join("") }), "narr-tiles")}
        ${(g.voteLog || []).length ? `<button class="link" data-a="sheet" data-v="votes">🗺️ ${esc(t("map.title"))}</button>` : ""}
        <div class="narr-info">
          ${roles && Object.values(roles).includes("witch") ? `<span>🧪 ${n.potions && n.potions.heal ? "✓" : "✗"} ☠️ ${n.potions && n.potions.poison ? "✓" : "✗"}</span>` : ""}
          ${Object.values(roles).includes("elder") ? `<span>🧓 ${esc(t("narr.elderLife", { n: n.elderLife }))}</span>` : ""}
          ${Object.values(roles).includes("fox") ? `<span>🦊 ${n.foxPower ? "✓" : "✗"}</span>` : ""}
          ${n.guardLast ? `<span>🛡️ ${esc(t("narr.guardLast", { name: pname(n.guardLast) }))}</span>` : ""}
        </div>
        ${(n.queue || []).length ? `<p class="hint">${esc(t("narr.next2"))} : ${(n.queue || []).map((q) => esc(stepLabel({ t: q }))).join(" → ")}</p>` : ""}
      </div>
      ${V.journal(n)}
      ${chatPanel("narr")}
    </section>`;
  }
  function stepLabel(st) {
    if (!st || !st.t) return "";
    if (LG.ROLES[st.t] || custom(st.t)) return roleName(st.t);
    return t("step." + st.t);
  }

  /* ---------- Superpositions ---------- */
  function renderOverlays() {
    const p = pub(), pv = priv();
    let html = "";
    // carte du rôle (maintenir appuyé)
    if (ui.peek && pv.role) {
      html += `<div class="ov peek" data-k="peek">${roleCard(pv.role, { team: true, cls: "big" })}
        <div class="peek-info">
          <p>${esc(roleDesc(pv.role))}</p>
          ${pv.pack && pv.pack.length > 1 ? `<p>🐺 ${esc(t("deal.pack"))} ${esc(pv.pack.filter((x) => x !== me.id).map(pname).join(", "))}</p>` : ""}
          ${pv.lover ? `<p>💘 ${esc(t("lovers.text", { name: pname(pv.lover) }))}</p>` : ""}
          ${pv.kin && pv.kin.length > 1 ? `<p>👭 ${esc(names(pv.kin.filter((x) => x !== me.id)))}</p>` : ""}
          ${pv.model ? `<p>⭐ ${esc(t("peek.model", { name: pname(pv.model) }))}</p>` : ""}
          ${(pv.know || []).some((k) => k.k === "turned") ? `<p>🌿🐺 ${esc(t("peek.turned"))}</p>` : ""}
          ${pv.charmed && pv.charmed.length ? `<p>🎶 ${esc(t("peek.charmed", { names: names(pv.charmed) }))}</p>` : ""}
          ${pv.guardLast ? `<p>🛡️ ${esc(t("act.guard.last", { name: pname(pv.guardLast) }))}</p>` : ""}
          ${(pv.know || []).filter((k) => k.k === "probe").map((k) => `<p>🔍 ${esc(pname(k.p))} : ${k.yes ? "🐺" : "🌿"}</p>`).join("")}
          ${p.g && p.g.jobs && p.g.jobs[me.id] ? `<p>🧰 ${esc(t("job." + p.g.jobs[me.id]))}</p>` : ""}
          ${pv.potions ? `<p>🧪 ${pv.potions.heal ? "✓" : "✗"} · ☠️ ${pv.potions.poison ? "✓" : "✗"}</p>` : ""}
          ${(pv.know || []).filter((k) => k.k === "seer").map((k) => `<p>🔮 ${esc(pname(k.p))} : ${esc(roleName(k.r))}</p>`).join("")}
          ${(pv.know || []).filter((k) => k.k === "fox").map((k) => `<p>🦊 ${esc(names(k.near))} : ${k.yes ? "🐺" : "🌿"}</p>`).join("")}
          ${pv.caught ? `<p>⚠️ ${esc(t("act.girl.caught"))}</p>` : ""}
        </div></div>`;
    }
    if (ui.drawer === "players" && p && p.g) {
      const g = p.g;
      html += `<div class="ov drawer" data-a="close-ov" data-k="dr-players"><div class="sheet" data-stop="1"><h2>👥 ${esc(t("game.players"))}</h2>
        <div class="tiles">${g.seat.map((id) => tile(id, { role: g.roles[id], badge: player(id) && !player(id).on ? "💤" : "" })).join("")}</div>
        <button class="btn" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
    }
    if (ui.chatOpen && ui.screen === "game") {
      html += `<div class="ov drawer chat-drawer" data-a="close-ov" data-k="dr-chat"><div class="sheet" data-stop="1">${chatPanel("drawer")}<button class="btn" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
    }
    if (ui.roleInfo) {
      const r = ui.roleInfo;
      html += `<div class="ov modal" data-a="close-ov" data-k="ri-${r}"><div class="sheet" data-stop="1">${roleCard(r, { team: true, cls: "big" })}<p>${esc(roleDesc(r))}</p><p class="goal">🎯 ${esc(goal(r))}</p><button class="btn btn-gold" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
    }
    if (ui.sheet && p) {
      const body = { give: V.giveSheet, votes: V.votesSheet, help: V.helpSheet, notes: V.notesSheet, texts: V.textsSheet }[ui.sheet];
      if (body && (p.g || ui.sheet === "texts")) html += `<div class="ov drawer" data-a="close-ov" data-k="sh-${ui.sheet}"><div class="sheet" data-stop="1">${body()}<button class="btn" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
    }
    if (ui.rules) html += rulesHtml();
    if (ui.prefs) html += prefsHtml();
    if (ui.menu) {
      html += `<div class="ov modal" data-a="close-ov" data-k="menu"><div class="sheet" data-stop="1"><h2>${esc(t("app.title"))}</h2>
        <button class="btn" data-a="rules">📜 ${esc(t("home.rules"))}</button>
        <button class="btn" data-a="share">📤 ${esc(t("lobby.share"))}</button>
        <button class="btn" data-a="tvlink">📺 ${esc(t("tv.link"))}</button>
        <button class="btn" data-a="print">🖨️ ${esc(t("home.print"))}</button>
        ${cfg.leoneUrl ? `<a class="btn" href="${esc(cfg.leoneUrl)}" target="_blank" rel="noopener">🏠 ${esc(t("home.leone"))}</a>` : ""}
        <button class="btn btn-danger" data-a="leave">🚪 ${esc(t("end.leave"))}</button>
        <button class="btn btn-gold" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
    }
    patch($("#overlays"), html);
    const d = document.getElementById("msgs-drawer");
    if (d && ui.chatOpen && !d.__opened) { d.__opened = true; d.scrollTop = d.scrollHeight; }
  }

  function rulesHtml() {
    return `<div class="ov modal rules" data-a="close-ov" data-k="rules"><div class="sheet" data-stop="1">
      <h2>📜 ${esc(t("rules.title"))}</h2>
      <p>${esc(t("rules.intro"))}</p>
      <h3>🌙 ${esc(t("rules.nightT"))}</h3><p>${esc(t("rules.night"))}</p>
      <h3>☀️ ${esc(t("rules.dayT"))}</h3><p>${esc(t("rules.day"))}</p>
      <h3>📳 ${esc(t("rules.phoneT"))}</h3>
      <ul class="vib-legend"><li>〰️ ${esc(t("rules.vibSleep"))}</li><li>〰〰〰 ${esc(t("rules.vibWake"))}</li><li>▬ ▬ ▬ ${esc(t("rules.vibCall"))}</li></ul>
      <p class="hint">${esc(t("rules.ios"))}</p>
      <h3>🎙️ ${esc(t("rules.narrT"))}</h3><p>${esc(t("rules.narr"))}</p>
      <h3>🃏 ${esc(t("rules.rolesT"))}</h3>
      <div class="rules-roles">${LG.ROLE_ORDER.map((r) => `<div class="rr" style="--rc:${meta(r).color}"><img src="${art(r)}" alt=""><div><b>${esc(roleName(r))}</b> <small class="team-${meta(r).team}">${esc(t("team." + meta(r).team))}</small><p>${esc(roleDesc(r))}</p></div></div>`).join("")}</div>
      <button class="btn btn-gold" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
  }
  function prefsHtml() {
    const pr = A.prefs();
    const row = (k, ico) => `<label class="set-row"><span>${ico} ${esc(t("set." + k))}</span><input type="checkbox" data-a="pref" data-k2="${k}" ${pr[k] ? "checked" : ""}></label>`;
    return `<div class="ov modal" data-a="close-ov" data-k="prefs"><div class="sheet" data-stop="1">
      <h2>⚙️ ${esc(t("set.title"))}</h2>
      <div class="set-row"><span>🌐 ${esc(t("set.lang"))}</span><select data-a="lang">${I.LANGS.map((l) => `<option value="${l.code}" ${I.lang() === l.code ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
      ${row("sound", "🔊")}${row("touch", "👆")}${row("ambient", "🌲")}${A.hasVoice() ? row("voice", "🗣️") : ""}${A.canVibrate() ? row("vib", "📳") : `<p class="hint">📳 ${esc(t("set.noVib"))}</p>`}
      ${row("dark", "🌑")}
      ${A.canVibrate() ? "" : `<div class="set-row"><span>💡 ${esc(t("set.signal"))}</span><select data-a="signal">${["light", "sound", "none"].map((k) => `<option value="${k}" ${pr.signal === k ? "selected" : ""}>${esc(t("signal." + k))}</option>`).join("")}</select></div>`}
      <label class="set-row"><span>🔰 ${esc(t("set.newbie"))}</span><input type="checkbox" data-a="newbie" ${ui.newbie ? "checked" : ""}></label>
      <button class="btn" data-a="testvib">📳 ${esc(t("set.test"))}</button>
      <button class="btn btn-gold" data-a="close-ov">${esc(t("ui.close"))}</button></div></div>`;
  }

  /* ---------- Minuteries ---------- */
  function tickTimers() {
    const now = ui.sess ? ui.sess.now() : Date.now();
    const paused = G() && G().paused;
    document.querySelectorAll(".timer[data-ends]").forEach((el) => {
      const ends = +el.dataset.ends;
      const rem = Math.max(0, ends - now);
      if (!el.__total || rem > el.__total) el.__total = Math.max(rem, 1);
      const s = Math.ceil(rem / 1000);
      const txt = s >= 60 ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : String(s);
      const span = el.querySelector("span");
      if (span.textContent !== txt) {
        span.textContent = paused ? "⏸" : txt;
        if (s <= 5 && s > 0 && !paused && ui.screen === "game" && el.__last !== s) { el.__last = s; if (pub() && pub().phase !== "night") A.play("tick"); }
      }
      el.classList.toggle("low", s <= 10);
      const fg = el.querySelector(".tr-fg");
      if (fg) fg.style.strokeDashoffset = String(100 - (rem / el.__total) * 100);
    });
  }
  setInterval(tickTimers, 250);

  /* ---------- Émojis volants ---------- */
  function onFx(f) {
    const p = player(f.pid);
    const el = document.createElement("div");
    el.className = "fx";
    el.style.setProperty("--x", (8 + Math.random() * 84).toFixed(1) + "vw");
    el.style.setProperty("--w", ((Math.random() - 0.5) * 80).toFixed(0) + "px");
    el.innerHTML = `<span class="fx-e">${esc(f.e)}</span>${p ? `<span class="fx-n">${esc(p.name)}</span>` : ""}`;
    $("#fx").appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  /* ---------- Toasts ---------- */
  let toastT;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("on"), 3200);
  }

  /* ---------- Écran toujours allumé ---------- */
  async function keepAwake(on) {
    try {
      if (on && "wakeLock" in navigator && !ui.wake) {
        ui.wake = await navigator.wakeLock.request("screen");
        ui.wake.addEventListener("release", () => { ui.wake = null; });
      } else if (!on && ui.wake) { ui.wake.release(); ui.wake = null; }
    } catch (e) { /* non supporté */ }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ui.screen === "game") keepAwake(true); });

  /* ---------- Connexion ---------- */
  // Le lien d'invitation contient l'empreinte de la clé de l'hôte (k) :
  // un faux hôte ne peut pas se substituer au vrai pour qui arrive par le lien.
  const URLK = (() => { const q = new URLSearchParams(location.search); const k = q.get("k") || ""; return /^[\w-]{12}$/.test(k) ? { code: (q.get("c") || "").toUpperCase(), k } : null; })();
  function joinLink(code) {
    const fp = ui.sess && ui.sess.fingerprint();
    return location.origin + location.pathname + "?c=" + code + (fp ? "&k=" + fp : "");
  }
  function urlFor(code) {
    const q = new URLSearchParams();
    if (code) q.set("c", code);
    const fp = code && ui.sess && ui.sess.fingerprint();
    if (fp) q.set("k", fp);
    if (PROFILE) q.set("profil", PROFILE);
    const s = q.toString();
    return location.pathname + (s ? "?" + s : "");
  }

  function readProfile() {
    const n = $("#nameIn");
    if (n) me.name = n.value.trim().slice(0, 18);
    if (!me.name) { toast(t("err.name")); if (n) n.focus(); return false; }
    saveMe();
    return true;
  }

  function newSession() {
    if (ui.sess) ui.sess.leave();
    ui.pub = null; ui.priv = null; ui.lastCue = null; ui.lastBuzz = null; ui.lastToast = null; ui.lastChatId = 0; ui.unread = 0; ui.subtitle = "";
    const mine = ui.sess = new window.LGSession(me, {
      update: (a, b) => { if (ui.sess === mine) onUpdate(a, b); }, fx: onFx,
      moved: (id) => { if (ui.sess !== mine) return; toast(id === me.id ? t("host.nowYou") : t("host.now", { name: pname(id) })); history.replaceState(null, "", urlFor(mine.code)); },
      status: (s) => { if (ui.sess !== mine) return; if (s !== ui.conn) { ui.conn = s; renderTop(); if (s === "nohost") toast(t("conn.nohost")); } }
    });
    return ui.sess;
  }

  async function createGame(fixed, show) {
    if (show) { const n = $("#nameIn"); me.name = (n && n.value.trim().slice(0, 18)) || me.name || t("show.name"); }
    else if (!readProfile()) return;
    if (!window.LGNet.configured) return toast(t("err.config"));
    if (!window.LGNet.hasCrypto) return toast(t("err.crypto"));
    A.unlock();
    ui.joining = true; toast(t("conn.creating"));
    const s = newSession();
    try {
      const code = await s.createGame(fixed);
      if (show) { s.act({ t: "settings", patch: { show: true } }); keepAwake(true); }
      history.replaceState(null, "", urlFor(code));
      ui.screen = "lobby";
      render();
    } catch (e) { toast(t("err.net")); }
    ui.joining = false;
  }

  async function joinGame(code, fp) {
    code = String(code || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (code.length !== 4) return toast(t("err.code"));
    if (!readProfile()) return;
    if (!window.LGNet.configured) return toast(t("err.config"));
    if (!window.LGNet.hasCrypto) return toast(t("err.crypto"));
    A.unlock();
    const s = newSession();
    if (s.canResume(code) && !(await s.takenOver(code))) {
      await s.resumeHost(code);
      history.replaceState(null, "", urlFor(code));
      ui.screen = "lobby"; render();
      return;
    }
    toast(t("conn.joining"));
    ui.screen = "lobby"; render();
    const ok = await s.joinGame(code, fp || (URLK && URLK.code === code ? URLK.k : null));
    if (!ok) {
      s.leave(); ui.sess = null; ui.screen = "home"; ui.prefill = code;
      try { sessionStorage.removeItem("lg.active"); } catch (e) { /* ignore */ }
      render(); toast(t("err.notFound", { code }));
      return;
    }
    history.replaceState(null, "", urlFor(code));
  }

  async function leave() {
    // L'hôte qui part confie d'abord la partie à quelqu'un
    if (ui.sess && isHost() && !ui.tv) { const h = ui.sess.firstHeir(); if (h) { toast(t("host.giving")); ui.sess.demotedLeave = true; await ui.sess.giveHost(h); } }
    if (ui.sess) ui.sess.leave();
    ui.sess = null; ui.pub = null; ui.priv = null; ui.screen = "home"; ui.tv = false; ui.parent = null; ui.sheet = null; ui.menu = false; ui.drawer = null; ui.chatOpen = false;
    try { sessionStorage.removeItem("lg.active"); localStorage.removeItem("lg.last"); } catch (e) { /* ignore */ }
    history.replaceState(null, "", urlFor(""));
    keepAwake(false);
    A.setAmbient(null); A.hush(false); A.night(false); I.soft(false);
    render();
  }

  /* ---------- Signal d'appel : vibration, et lumière quand le téléphone ne vibre pas (iPhone) ---------- */
  function signal(kind) {
    const p = pub(), night = p && p.phase === "night";
    const buzzes = A.canVibrate() && A.prefs().vib;
    if (buzzes || !night) A.vibrate(kind);
    if (buzzes || (night && p.settings.sameNight)) return;
    const how = A.prefs().signal;
    if (how === "light" || !night) {
      const el = document.createElement("div");
      el.className = "call-light" + (night ? "" : " by-day");
      document.body.appendChild(el);
      setTimeout(() => el.remove(), night ? 6700 : 2300);
    } else if (how === "sound") A.play("low");
  }

  /* ---------- Écran commun ---------- */
  async function openTv(code, fp) {
    code = String(code || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (code.length !== 4) return toast(t("tv.needCode"));
    A.unlock();
    ui.tv = true;
    const s = newSession();
    render(); keepAwake(true);
    if (!(await s.joinGame(code, fp || null, { tv: true })) && ui.sess === s) {
      s.leave(); ui.sess = null; ui.tv = false; ui.screen = "home"; render(); toast(t("err.notFound", { code }));
    }
  }
  function tvUrl() { return joinLink(pub().code).replace("?c=", "?tv="); }

  /* ---------- Plusieurs villages ---------- */
  async function hop(p) {
    const i = p.split.groups.findIndex((x) => x.ids.includes(me.id));
    if (i < 1 || ui.hopping === p.split.id || isHost()) return;
    const gr = p.split.groups[i], lead = gr.ids[0] === me.id;
    if (!lead && !gr.code) return;
    ui.hopping = p.split.id;
    const old = ui.sess, parent = { code: p.code, fp: old.fingerprint() || (URLK && URLK.code === p.code ? URLK.k : null) };
    toast(t("split.go", { n: i + 1 }));
    if (lead) {
      const st = p.settings, keep = {};
      ["reveal", "mayor", "fast", "runoff", "secretVote", "turns", "events", "jobs", "soft", "age", "story", "silent", "sameNight", "decoy", "nightSec", "discussSec", "voteSec", "mayorSec"].forEach((k) => (keep[k] = st[k]));
      ui.sess = null;
      const s = newSession(), code = await s.createGame();
      s.act({ t: "settings", patch: keep });
      s.act({ t: "texts", texts: st.texts });
      old.act({ t: "vcode", code, fp: s.fingerprint() });
      history.replaceState(null, "", urlFor(code));
      setTimeout(() => old.leave(), 6000); // le temps que le code parte
    } else await joinGame(gr.code, gr.fp);
    ui.parent = parent;
    render();
  }

  /* ---------- Soirée LEONE et joueurs attendus ---------- */
  const SOIREE_URL = (cfg.leoneUrl || "https://jk-asfc.github.io/portfolio/") + "#/soiree";
  // Le code de la partie se déduit de l'identifiant de la soirée : un seul lien pour tous
  function soireeCode(id) {
    let h = 2166136261;
    for (const c of "leone:" + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return Array.from({ length: 4 }, () => { const l = "ABCDEFGHJKLMNPQRSTUVWXYZ"[h % 24]; h = Math.floor(h / 24); return l; }).join("");
  }
  function readLinks() {
    const q = new URLSearchParams(location.search);
    const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
    if (q.get("retour") === "leone") ui.back = true;
    if (q.has("joueurs")) {
      const l = Array.from(new Set(q.get("joueurs").split(",").map((s) => clean(s, 20)).filter(Boolean))).slice(0, 40);
      if (l.length) { ui.guests = l; store.set("lg.guests", { l, at: Date.now() }); }
    } else { const g = store.get("lg.guests", null); if (g && Array.isArray(g.l) && Date.now() - g.at < 12 * 3600e3) ui.guests = g.l.map((s) => clean(s, 20)); }
    const id = q.get("soiree") || "";
    if (/^[\w-]{1,40}$/.test(id)) {
      const at = Date.parse(q.get("heure") || "");
      ui.soir = { id, title: clean(q.get("titre"), 60), at: Number.isFinite(at) ? at : null, code: soireeCode(id) };
    }
    if (q.has("joueurs") || q.has("retour")) {
      ["joueurs", "retour"].forEach((k) => q.delete(k));
      history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : ""));
    }
    return q;
  }
  function soireeHtml() {
    const e = ui.soir;
    if (!e) return "";
    const left = e.at ? e.at - Date.now() : 0;
    const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60;
    return `<div class="panel soiree" data-k="soiree"><h2>🎉 ${esc(e.title || t("soir.title"))}</h2>
      ${e.at ? `<p>📅 ${esc(new Date(e.at).toLocaleString(I.locale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }))}</p>` : ""}
      ${left > 0 ? `<p class="soir-count">⏳ ${esc(t("soir.in", { t: (d ? d + ({ fr: " j ", it: " g ", de: " T " }[I.lang()] || " d ") : "") + String(h).padStart(2, "0") + " h " + String(m).padStart(2, "0") }))}</p>` : `<p class="soir-count">🌕 ${esc(t("soir.now"))}</p>`}
      ${e.wait === "join" ? `<div class="ready-wait"><div class="dots"><i></i><i></i><i></i></div>${esc(t("soir.waiting"))}</div>` : `<button class="btn btn-big btn-gold" data-a="soir-join">🚪 ${esc(t("soir.join"))}</button>`}
      <a class="btn" href="${SOIREE_URL}" target="_blank" rel="noopener">✍️ ${esc(t("soir.signup"))}</a>
      ${e.wait === "open" ? `<p class="hint">${esc(t("soir.auto"))}</p>` : `<button class="btn btn-sm" data-a="soir-open">👑 ${esc(t(left > 0 ? "soir.openLater" : "soir.open"))}</button>`}</div>`;
  }
  // Chaque joueur en attente regarde toutes les 5 s si la partie est ouverte
  async function soireeTick() {
    const e = ui.soir;
    if (!e || ui.sess || ui.screen !== "home") return;
    render();
    if (e.wait === "open" && (!e.at || Date.now() >= e.at)) { e.wait = null; return createGame(e.code); }
    if (e.wait !== "join" || e.busy) return;
    e.busy = true;
    const probe = new window.LGSession(me, {});
    const open = await probe.codeInUse(e.code);
    e.busy = false;
    if (open && !ui.sess && e.wait === "join") { e.wait = null; joinGame(e.code); }
  }
  setInterval(soireeTick, 5000);
  function guestsHtml(p) {
    const l = ui.guests || [];
    if (!l.length) return "";
    const here = p.players.map((x) => x.name.toLowerCase());
    const miss = l.filter((n) => !here.includes(n.slice(0, 18).toLowerCase()));
    return `<div class="guests"><p class="hint">${esc(miss.length ? t("guests.wait", { names: miss.join(", ") }) : t("guests.all"))}</p><button class="btn btn-xs" data-a="guests-off">✕ ${esc(t("guests.off"))}</button></div>`;
  }

  /* ---------- Carnet et textes personnels ---------- */
  function notes() {
    const g = G(), k = pub().code + "." + g.seat.join("").length + "." + (g.seat[0] || "");
    if (!ui.notes || ui.notes.k !== k) { const o = store.get("lg.notes", null); ui.notes = o && o.k === k ? o : { k, m: {}, x: "" }; }
    return ui.notes;
  }
  const texts = () => store.get("lg.texts", {});

  async function share() {
    const p = pub(); if (!p) return;
    const url = joinLink(p.code);
    const text = t("lobby.shareText", { code: p.code });
    try {
      if (navigator.share) { await navigator.share({ title: t("app.title"), text, url }); return; }
    } catch (e) { return; }
    try { await navigator.clipboard.writeText(url); toast(t("lobby.copied")); } catch (e) { toast(url); }
  }

  /* ---------- Interactions ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-a]");
    if (!el) return;
    const stopper = e.target.closest("[data-stop]");
    if (stopper && el.contains(stopper)) return; // clic dans une fenêtre, hors bouton : ne ferme pas
    const a = el.dataset.a, v = el.dataset.v, id = el.dataset.id;
    A.unlock();
    if (a === "fold" || a === "fold-cards") e.preventDefault();
    if (["SELECT", "FORM"].includes(el.tagName) || (el.tagName === "INPUT" && el.type === "checkbox")) return;
    switch (a) {
      case "home": if (!ui.sess) render(); break;
      case "menu": ui.menu = true; break;
      case "avatar": ui.avatarPick = !ui.avatarPick; readName(); break;
      case "setav": me.av = v; saveMe(); tap("select"); readName(); syncProfile(); break;
      case "setcol": me.col = v; saveMe(); tap("select"); readName(); syncProfile(); break;
      case "create": createGame(); return;
      case "join": joinGame(($("#codeIn") || {}).value); return;
      case "resume": joinGame(v); return;
      case "rules": ui.rules = true; ui.menu = false; break;
      case "prefs": ui.prefs = true; break;
      case "sound": A.setPref("sound", !A.prefs().sound); break;
      case "close-ov": ui.rules = false; ui.prefs = false; ui.sheet = null; ui.roleInfo = null; ui.drawer = null; ui.chatOpen = false; ui.menu = false; ui.reactFor = null; break;
      case "share": share(); return;
      case "qr": ui.qr = !ui.qr; break;
      case "kick": if (confirm(t("lobby.kickConfirm", { name: pname(id) }))) act({ t: "kick", id }); return;
      case "roleinfo": ui.roleInfo = v; tap("flip"); break;
      case "role": { const st = pub().settings; act({ t: "settings", patch: { roles: { [v]: (st.roles[v] || 0) + +el.dataset.d } } }); tap("click"); return; }
      case "set": act({ t: "settings", patch: { [el.dataset.k2]: +v } }); tap("click"); return;
      case "start": tap("magic"); act({ t: "start" }); return;
      case "burst": ui.sess && ui.sess.burst(v); A.vibrate("tap"); return;
      case "react-open": ui.reactFor = ui.reactFor === +id ? null : +id; break;
      case "react": act({ t: "react", id: +id, e: v }); ui.reactFor = null; tap("pop"); break;
      case "chat": ui.chatOpen = true; ui.unread = 0; break;
      case "drawer": ui.drawer = v; break;
      case "flip": ui.flipped.deal = !ui.flipped.deal; tap(ui.flipped.deal ? "reveal" : "flip"); A.vibrate("tap"); break;
      case "ready": act({ t: "ready" }); tap("select"); return;
      case "sel": ui.sel = ui.sel[0] === id ? [] : [id]; tap("click"); A.vibrate("tap"); break;
      case "sel2": ui.sel = ui.sel.includes(id) ? ui.sel.filter((x) => x !== id) : ui.sel.concat(id).slice(-2); tap("click"); A.vibrate("tap"); break;
      case "confirm": if (ui.sel[0]) { act({ t: "pick", ids: [ui.sel[0]] }); tap("select"); } return;
      case "confirm2": if (ui.sel.length === 2) { act({ t: "pick", ids: ui.sel.slice() }); tap("select"); } return;
      case "pick-none": act({ t: "pick", ids: [null] }); return;
      case "wolfvote": { const pv = priv(); const cur = pv.act && pv.act.votes && pv.act.votes[me.id]; act({ t: "pick", ids: [cur === id ? null : id] }); tap("click"); A.vibrate("tap"); return; }
      case "vote": { const st = G().step; const cur = st.votes && st.votes[me.id]; act({ t: "vote", id: cur === id ? null : id }); tap("click"); A.vibrate("tap"); return; }
      case "w-save": ui.witch.save = !ui.witch.save; tap("click"); break;
      case "w-poison": ui.witch.poisonMode = !ui.witch.poisonMode; if (!ui.witch.poisonMode) ui.witch.kill = null; tap("click"); break;
      case "w-kill": ui.witch.kill = ui.witch.kill === id ? null : id; tap("click"); break;
      case "w-done": act({ t: "witch", save: ui.witch.save, kill: ui.witch.kill }); tap("select"); return;
      case "nskip": act({ t: "nskip" }); tap("click"); return;
      case "nadd": act({ t: "nadd" }); return;
      case "npause": act({ t: "npause" }); return;
      case "hostmenu": ui.hostMenu = !ui.hostMenu; break;
      case "abort": if (confirm(t("host.abortConfirm"))) { act({ t: "abort" }); ui.hostMenu = false; } return;
      case "restart": act({ t: "restart" }); return;
      case "again": act({ t: "again" }); return;
      case "nundo": act({ t: "nundo" }); return;
      case "mini": ui.mini = !ui.mini; store.set("lg.mini", ui.mini); break;
      case "flat": ui.flat = !ui.flat; break;
      case "fold-cards": ui.fold.cards = !!v; break;
      case "fold": ui.fold[v] = !ui.fold[v]; break;
      case "sheet": ui.sheet = v; ui.hostMenu = false; break;
      case "help": ui.sheet = "help"; break;
      case "notes": ui.sheet = "notes"; break;
      case "note": { const n = notes(); n.m[id] = ((n.m[id] || 0) + 1) % 4; store.set("lg.notes", n); break; }
      case "texts": ui.sheet = "texts"; break;
      case "texts-save": {
        const o = {};
        document.querySelectorAll("[data-text]").forEach((f) => { const l = f.value.split("\n").map((x) => x.trim().slice(0, 240)).filter(Boolean).slice(0, 6); if (l.length) o[f.dataset.text] = l; });
        store.set("lg.texts", o); act({ t: "texts", texts: o }); ui.sheet = null; toast(t("texts.saved")); break;
      }
      case "give": ui.sheet = null; toast(t("host.giving")); ui.sess.giveHost(id).then((ok) => { if (!ok) toast(t("host.giveFail")); }); break;
      case "takeover": ui.sess.takeOver().then((ok) => { if (!ok) toast(t("host.takeFail")); }); toast(t("host.taking")); return;
      case "swap": if (confirm(t("away.swapConfirm", { a: pname(id), b: pname(v) }))) act({ t: "away", id, by: v }); return;
      case "away-out": if (confirm(t("away.outConfirm", { name: pname(id) }))) act({ t: "away", id }); return;
      case "hand": act({ t: "hand" }); return;
      case "pass": act({ t: "pass" }); return;
      case "floor": act({ t: "floor", id }); return;
      case "job-pick": ui.jobPick = true; break;
      case "job-on": act({ t: "job", id }); ui.jobPick = false; break;
      case "job-use": act({ t: "job" }); return;
      case "bet": act({ t: "bet", team: v }); return;
      case "guess": act({ t: "guess", id }); return;
      case "decoy": ui.decoyDone = ui.stepId; ui.sess.decoy(); break;
      case "newbie-off": ui.newbie = false; store.set("lg.newbie", false); break;
      case "short": act({ t: "settings", patch: { fast: true, nightSec: 15, discussSec: 60, voteSec: 20, mayor: false, turns: false } }); toast(t("adv.shortOn")); return;
      case "split": act({ t: "split", k: +v }); return;
      case "seat": {
        if (!ui.seatSel) ui.seatSel = id;
        else { const l = V.order(), i = l.indexOf(ui.seatSel), j = l.indexOf(id); if (i >= 0 && j >= 0 && i !== j) { [l[i], l[j]] = [l[j], l[i]]; act({ t: "seat", ids: l }); } ui.seatSel = null; }
        break;
      }
      case "cust-new": ui.custom = { id: LG.CUSTOM_IDS.find((k) => !pub().settings.custom[k]), name: "", emoji: "🎭", team: "village", night: "probe", passive: "none" }; break;
      case "cust-edit": ui.custom = Object.assign({ id: v }, pub().settings.custom[v]); break;
      case "cust-del": act({ t: "settings", patch: { custom: { [v]: null } } }); return;
      case "cust-emo": ui.custom.emoji = v; break;
      case "cust-save": {
        const c = ui.custom;
        if (!c.name.trim()) return toast(t("cust.needName"));
        act({ t: "settings", patch: { custom: { [c.id]: c } } }); ui.custom = null; break;
      }
      case "tv": openTv(($("#codeIn") || {}).value); return;
      case "tv-start": { const w = ui.tvAsk; ui.tvAsk = null; openTv(w.code, w.k); return; }
      case "create-show": createGame(null, true); return;
      case "say-test": A.unlock(); A.say(t("show.hello")); render(); return;
      case "full": if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); return;
      case "tvlink": navigator.clipboard.writeText(tvUrl()).then(() => toast(t("lobby.copied")), () => toast(tvUrl())); return;
      case "print": window.LGPrint.open({ t, esc, art, meta, roleName, roleDesc, goal, LG, settings: pub() && pub().settings, custom }); return;
      case "local": ui.screen = "local"; window.LGLocal.open(ui.guests || []); break;
      case "reunite": { const q = ui.parent; ui.parent = null; ui.hopping = null; joinGame(q.code, q.fp); return; }
      case "soir-join": if (readProfile()) { ui.soir.wait = "join"; soireeTick(); } break;
      case "soir-open": if (readProfile()) { ui.soir.wait = "open"; soireeTick(); } break;
      case "guests-off": ui.guests = null; store.set("lg.guests", null); break;
      case "leave": if (!pub() || pub().phase === "lobby" || pub().phase === "end" || confirm(t("ui.leaveConfirm"))) leave(); return;
      case "testvib":
        if (A.canVibrate()) A.vibrate("call");
        else if (A.prefs().signal === "sound") A.play("low");
        else if (A.prefs().signal === "light") { const el2 = document.createElement("div"); el2.className = "call-light"; document.body.appendChild(el2); setTimeout(() => el2.remove(), 3300); }
        else toast(t("set.noVib"));
        return;
      default: if (ui.screen === "local" && window.LGLocal.click(a, v, id, el)) break; return;
    }
    render();
  });

  function readName() { const n = $("#nameIn"); if (n) { me.name = n.value.trim().slice(0, 18); saveMe(); } }
  function syncProfile() { if (ui.sess && pub() && pub().phase === "lobby") act({ t: "profile", name: me.name, av: me.av, col: me.col }); }

  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-a]");
    if (!el) return;
    const a = el.dataset.a;
    if (a === "narr") act({ t: "settings", patch: { narrator: el.value || null } });
    else if (a === "voice") act({ t: "settings", patch: el.value === "screen" ? { voice: "host", tvSound: true } : { voice: el.value, tvSound: false } });
    else if (a === "toggle") act({ t: "settings", patch: { [el.dataset.k2]: el.checked } });
    else if (a === "setsel") {
      const k = el.dataset.k2, patch0 = { [k]: el.value };
      // petits : textes doux d'office ; histoire remplacée si elle ne convient pas à l'âge
      if (k === "age") { if (el.value === "kids") patch0.soft = true; if (!window.LGStory.fits(pub().settings.story, el.value)) patch0.story = "classic"; }
      act({ t: "settings", patch: patch0 });
    }
    else if (a === "cust") { ui.custom[el.dataset.k2] = el.value; }
    else if (a === "signal") { A.setPref("signal", el.value); render(); }
    else if (a === "newbie") { ui.newbie = el.checked; store.set("lg.newbie", el.checked); render(); }
    else if (a === "pref") { A.setPref(el.dataset.k2, el.checked); render(); }
    else if (a === "lang") { I.setLang(el.value).then(() => { A.setLang(I.locale()); document.title = t("app.title"); render(); }); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "custName" && ui.custom) ui.custom.name = e.target.value;
    if (e.target.id === "notesIn") { const n = notes(); n.x = e.target.value; store.set("lg.notes", n); }
    if (ui.screen === "local") window.LGLocal.input(e.target);
    if (e.target.id === "codeIn") e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "codeIn") joinGame(e.target.value);
    if (e.key === "Enter" && e.target.id === "nameIn") { readName(); syncProfile(); e.target.blur(); }
    if (e.key === "Escape") { ui.rules = ui.prefs = ui.menu = false; ui.sheet = null; ui.roleInfo = null; ui.drawer = null; ui.chatOpen = false; render(); }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("form[data-a=send]");
    if (!f) return;
    e.preventDefault();
    const inp = f.querySelector("input");
    const x = inp.value.trim();
    if (!x) return;
    act({ t: "chat", x });
    inp.value = "";
    tap("pop");
  });
  document.addEventListener("focusout", (e) => { if (e.target.id === "nameIn") { readName(); syncProfile(); } });

  // Maintenir appuyé : voir son rôle / espionner
  function holdStart(e) {
    document.querySelectorAll(".call-light").forEach((l) => l.remove()); // le doigt est posé : la lumière a servi
    const el = e.target.closest("[data-hold]");
    if (!el) return;
    e.preventDefault();
    A.unlock();
    if (el.dataset.hold === "secret") { ui.secretOpen = true; ui.secretSeen = G().step.id; render(); }
    if (el.dataset.hold === "peek") { ui.peek = true; A.vibrate("tap"); render(); }
    if (el.dataset.hold === "spy") { act({ t: "spy", on: true }); A.vibrate("tap"); }
    ui.holding = el.dataset.hold;
  }
  function holdEnd() {
    if (!ui.holding) return;
    if (ui.holding === "peek") { ui.peek = false; render(); }
    if (ui.holding === "secret") { ui.secretOpen = false; render(); }
    if (ui.holding === "spy") act({ t: "spy", on: false });
    ui.holding = null;
  }
  document.addEventListener("pointerdown", holdStart);
  ["pointerup", "pointercancel", "blur"].forEach((ev) => window.addEventListener(ev, holdEnd));
  document.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-hold]")) e.preventDefault(); });

  /* ---------- Panneaux complémentaires et mode un seul téléphone ---------- */
  const V = window.LGExtra({ t, esc, ui, me, pub, priv, G, player, pname, avatar, alive, inGame, isHost, isNarr, roleName, roleDesc, meta, art, LG, tile, deathCard, defense, hud, stageDay, CAUSE_ICON, stepLabel, joinLink, notes, texts });
  window.LGLocal.init({ t, esc, me, A, LG, roleCard, roleName, roleDesc, goal, meta, art, toast, render, store, keepAwake, voteMap: V.voteMap,
    home() { ui.screen = "home"; I.soft(false); A.setAmbient(null); keepAwake(false); },
    say: (x) => A.say(x), advanced: V.advanced });

  // L'hôte se tait : proposer de reprendre la partie sur ce téléphone
  setInterval(() => {
    const el = $("#takeover"), can = !!(ui.sess && !ui.tv && ui.sess.canTakeOver && ui.sess.main && ui.sess.canTakeOver());
    if (can && !el) {
      const d = document.createElement("div");
      d.id = "takeover";
      d.innerHTML = `<p>📡 ${esc(t("host.silent", { name: pname(pub().hostId) }))}</p><button class="btn btn-gold btn-sm" data-a="takeover">📲 ${esc(t("host.take"))}</button>`;
      document.body.appendChild(d);
    } else if (!can && el) el.remove();
  }, 1000);

  /* ---------- Démarrage ---------- */
  async function boot() {
    await I.init();
    A.setLang(I.locale());
    document.title = t("app.title");
    const params = readLinks();
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
    const tvc = (params.get("tv") || "").toUpperCase();
    if (/^[A-Z]{4}$/.test(tvc)) { // un appui est nécessaire pour autoriser le son
      ui.tvAsk = { code: tvc, k: /^[\w-]{12}$/.test(params.get("k") || "") ? params.get("k") : null };
      $("#overlays").innerHTML = `<div class="ov modal"><div class="sheet"><h2>📺 ${esc(t("home.tv"))}</h2><p>${esc(t("tv.tap"))}</p><button class="btn btn-gold btn-big" data-a="tv-start">▶ ${esc(tvc)}</button></div></div>`;
      return;
    }
    const code = (params.get("c") || "").toUpperCase();
    let active = null;
    try { active = sessionStorage.getItem("lg.active"); } catch (e) { /* ignore */ }
    if (code) ui.prefill = code;
    render();
    // rechargement de la page en pleine partie : on se reconnecte tout seul
    if (code && active === code && me.name) joinGame(code);
  }
  boot();
})();
