/* =============================================================
   Loup Garou — moteur de jeu
   L'appareil de l'hôte fait autorité : il reçoit les actions des
   joueurs, fait avancer la partie et envoie à chacun ce qu'il a le
   droit de voir (vue publique + vue privée chiffrée).
   Aucune dépendance au navigateur : testable avec Node.
   ============================================================= */
(function (root) {
  "use strict";

  /* ---------- Rôles ---------- */
  const ROLES = {
    wolf: { team: "wolves", max: 8 },
    lonewolf: { team: "solo", max: 1 },
    villager: { team: "village", max: 30 },
    seer: { team: "village", max: 1 },
    witch: { team: "village", max: 1 },
    hunter: { team: "village", max: 1 },
    cupid: { team: "village", max: 1 },
    girl: { team: "village", max: 1 },
    guard: { team: "village", max: 1 },
    elder: { team: "village", max: 1 },
    idiot: { team: "village", max: 1 },
    raven: { team: "village", max: 1 },
    fox: { team: "village", max: 1 },
    sister: { team: "village", max: 2, group: 2 },   // les deux sœurs
    brother: { team: "village", max: 3, group: 3 },  // les trois frères
    wildchild: { team: "village", max: 1 },          // devient loup si son modèle meurt
    bear: { team: "village", max: 1 },               // montreur d'ours
    piper: { team: "solo", max: 1 },                 // joueur de flûte
    angel: { team: "solo", max: 1 }                  // gagne s'il est éliminé en premier
  };
  // Rôles créés par l'hôte (c1 à c4) : un camp, un pouvoir de nuit, un pouvoir permanent
  const CUSTOM_IDS = ["c1", "c2", "c3", "c4"];
  const CUSTOM_NIGHT = ["none", "probe", "shield", "curse", "mute", "strike"];
  const CUSTOM_PASSIVE = ["none", "armor", "revenge", "voice"];
  // Métiers (en plus du rôle) : un pouvoir public, une fois par partie
  const JOBS = ["bell", "baker", "lawyer", "crier", "smith"];
  const EVENTS = ["storm", "fog", "feast", "novote"];
  const AGES = ["all", "kids", "teens", "adults"];
  const STORIES = ["classic", "colo", "castle", "boat", "space", "school"];
  const ROLE_ORDER = ["wolf", "lonewolf", "seer", "witch", "hunter", "cupid", "guard", "girl", "idiot", "elder", "fox", "raven", "sister", "brother", "wildchild", "bear", "piper", "angel", "villager"];
  // Ordre de réveil la nuit (les étapes "lovers" et "wolves" ne sont pas des rôles)
  const NIGHT_ORDER = ["cupid", "lovers", "sister", "brother", "wildchild", "guard", "seer", "fox", ...CUSTOM_IDS, "wolves", "lonewolf", "witch", "raven", "piper", "charmed"];
  const NIGHT_STEPS = new Set(NIGHT_ORDER);
  const isWolf = (r) => r === "wolf" || r === "lonewolf";
  const MEET = ["lovers", "sister", "brother", "charmed"]; // étapes où l'on se reconnaît, sans rien choisir
  // Secret personnel : tout le monde regarde son téléphone, sinon les joueurs concernés ne sauraient pas qu'on les appelle
  const SECRET = ["lovers", "charmed"];
  const MAX_PLAYERS = 30;   // par village
  const MAX_LOBBY = 90;     // salle d'attente (à répartir en plusieurs villages)
  const AWAY_MS = 45000;    // absence au bout de laquelle le jeu agit à la place du joueur
  const MIN_PLAYERS = 3;

  // Seuils (nombre de joueurs) à partir desquels un rôle est proposé automatiquement
  const UNLOCK = { seer: 3, hunter: 5, witch: 6, guard: 7, cupid: 8, girl: 9, idiot: 10, elder: 11, raven: 12, fox: 13, lonewolf: 15 };

  function autoRoles(n) {
    const r = {};
    ROLE_ORDER.forEach((k) => (r[k] = 0));
    if (n <= 0) return r;
    let wolves = n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : n <= 17 ? 4 : Math.round(n / 4.3);
    let used = 0;
    if (n >= UNLOCK.lonewolf) { r.lonewolf = 1; wolves -= 1; used++; }
    r.wolf = Math.max(1, wolves);
    used += r.wolf;
    ["seer", "hunter", "witch", "guard", "cupid", "girl", "idiot", "elder", "raven", "fox"].forEach((k) => {
      if (n >= UNLOCK[k] && used < n) { r[k] = 1; used++; }
    });
    r.villager = Math.max(0, n - used);
    return r;
  }

  function defaultSettings() {
    return {
      roles: autoRoles(0),
      auto: true,          // composition automatique selon le nombre de joueurs
      narrator: null,      // id du joueur narrateur (il ne joue pas)
      manual: true,        // avec narrateur : il fait avancer les étapes lui-même
      voice: "host",       // voix de synthèse : "host" | "all" | "off"
      reveal: true,        // rôle dévoilé à la mort
      mayor: true,         // élection du maire
      nightSec: 40,        // temps d'action d'un rôle la nuit
      discussSec: 180,     // débat du jour
      voteSec: 60,         // vote
      mayorSec: 180,       // élection du maire (débat et vote)
      fast: false,         // enchaînements plus rapides (mode court)
      runoff: false,       // égalité : défense des accusés puis second tour
      secretVote: false,   // votes cachés
      turns: false,        // tour de parole pendant le débat
      events: false,       // événements de village
      jobs: false,         // métiers en plus du rôle
      noRepeat: true,      // éviter de redonner le même rôle
      circle: false,       // places réelles autour de la table (seats)
      seats: [],
      soft: false,         // textes doux (colo)
      age: "all", story: "classic",
      silent: false,       // aucun son de téléphone la nuit
      sameNight: false,    // même écran de nuit pour tous
      decoy: false,        // fausse action pour ceux qui n'ont rien à faire
      show: false,         // l'appareil de l'hôte présente et raconte, sans jouer
      tvSound: false,      // voix et ambiance sur l'écran commun seulement
      custom: {},          // rôles créés par l'hôte
      texts: {}            // textes de narration personnels
    };
  }

  function newState(code, host) {
    return {
      code, hostId: host.id, v: 1,
      phase: "lobby",
      players: [], kicked: [],
      settings: defaultSettings(),
      term: 1,             // augmente à chaque changement d'hôte
      last: {},            // dernier rôle de chacun
      hist: [],            // instantanés pour « annuler »
      split: null,         // répartition en plusieurs villages
      chat: [], msgSeq: 0,
      cue: null, cueSeq: 0,
      toasts: {},
      g: null
    };
  }

  /* ---------- Utilitaires ---------- */
  const clampInt = (v, a, b, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  // Texte nettoyé : sans caractères de contrôle, ni caractères invisibles ou
  // d'inversion de sens (qui permettraient d'usurper un nom à l'affichage)
  const cleanText = (s, max) => String(s == null ? "" : s)
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, max);
  const EMOJI_OK = (e) => typeof e === "string" && e.length > 0 && e.length <= 8 && !/[<>&"'\\\w\s]/.test(e);
  const REACTS = ["❤️", "😂", "😮", "😢", "😡", "👍", "🐺", "🔥"];
  const ID_RE = /^[\w-]{1,40}$/; // identifiants sans caractère HTML

  /* =============================================================
     Moteur
     ============================================================= */
  function Engine(state, opts) {
    opts = opts || {};
    this.S = state;
    this.now = opts.now || (() => Date.now());
    this.rand = opts.rand || Math.random;
  }
  const P = Engine.prototype;

  P.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  P.pick = function (arr) { return arr.length ? arr[Math.floor(this.rand() * arr.length)] : null; };
  P.bump = function () { this.S.v++; };
  P.player = function (id) { return this.S.players.find((p) => p.id === id) || null; };
  P.name = function (id) { const p = this.player(id); return p ? p.name : "?"; };
  P.toast = function (pid, k, p) { this.S.toasts[pid] = { id: (this.S.toasts[pid] ? this.S.toasts[pid].id : 0) + 1, k, p: p || {} }; };

  /* ---------- Rôles, y compris ceux créés par l'hôte ---------- */
  P.custom = function (role) { return this.S.settings.custom[role] || null; };
  P.info = function (role) { return ROLES[role] || (this.custom(role) ? { team: this.custom(role).team, max: 5 } : { team: "village", max: 0 }); };
  P.passive = function (id) { const c = this.custom(this.S.g.roles[id]); return c ? c.passive : null; };
  P.isW = function (id) { const r = this.S.g.roles[id]; return isWolf(r) || this.info(r).team === "wolves"; };

  /* ---------- Joueurs & salle d'attente ---------- */
  P.join = function (info) {
    const S = this.S;
    if (!info || typeof info.id !== "string" || !ID_RE.test(info.id) || S.kicked.includes(info.id)) return false;
    const name = cleanText(info.name, 18) || "?";
    const av = EMOJI_OK(info.av) ? info.av : "🙂";
    const col = /^#[0-9a-f]{6}$/i.test(info.col || "") ? info.col : "#c8a24a";
    let p = this.player(info.id);
    if (p) {
      if (p.pk && info.pk && JSON.stringify(p.pk) !== JSON.stringify(info.pk)) return false; // usurpation
      if (!p.pk && info.pk) p.pk = info.pk;
      if (!p.sk && info.sk) p.sk = info.sk; // clé de signature : permet de devenir hôte à son tour
      if (S.phase === "lobby") { p.name = name; p.av = av; p.col = col; }
      p.on = true; p.offAt = null;
    } else {
      if (S.players.length >= MAX_LOBBY) return false;
      p = { id: info.id, name, av, col, pk: info.pk || null, sk: info.sk || null, on: true, at: this.now() };
      S.players.push(p);
      if (S.split) S.split.groups.forEach((x, i) => { if (i) x.ids = x.ids.filter((y) => y !== p.id); }); // de retour au grand salon
      if (S.phase === "lobby") this.sysChat("join", { n: name });
      this.syncAutoRoles();
    }
    this.bump();
    return true;
  };

  P.setOnline = function (id, on) {
    const p = this.player(id);
    if (p && p.on !== on) { p.on = on; p.offAt = on ? null : this.now(); this.bump(); }
    // parti dans son village : il quitte cette salle d'attente
    const S = this.S;
    if (p && !on && S.phase === "lobby" && S.split && S.split.groups.some((x, i) => i > 0 && x.code && x.ids.includes(id))) {
      S.players = S.players.filter((x) => x.id !== id);
      this.syncAutoRoles();
    }
  };

  // Absent depuis longtemps : le jeu agit à sa place pour ne pas bloquer la partie
  P.away = function (id) {
    const p = this.player(id);
    return !p || (!p.on && p.offAt != null && this.now() - p.offAt > AWAY_MS);
  };

  P.lobbyPlayers = function () {
    const S = this.S;
    return S.players.filter((p) => p.id !== S.settings.narrator);
  };

  P.syncAutoRoles = function () {
    const S = this.S;
    if (S.phase === "lobby" && S.settings.auto) S.settings.roles = autoRoles(this.lobbyPlayers().length);
  };

  P.sysChat = function (k, p) {
    const S = this.S;
    S.chat.push({ id: ++S.msgSeq, f: null, sys: k, p: p || {}, t: this.now(), c: "all", r: {} });
    if (S.chat.length > 200) S.chat.splice(0, S.chat.length - 200);
  };

  /* ---------- Canaux de discussion ---------- */
  P.chatChannelFor = function (pid) {
    const S = this.S, g = S.g;
    if (!g || S.phase === "end") return "all";
    if (pid === S.settings.narrator) return "all";
    if (!(pid in g.roles)) return null;             // spectateur : lecture seule
    if (!g.alive[pid]) return "dead";
    if (S.phase === "night") return this.isW(pid) ? "wolves" : null;
    return "all";
  };
  P.canSee = function (pid, c) {
    const S = this.S, g = S.g;
    if (c === "all") return true;
    if (!g) return false;
    if (pid === S.settings.narrator || S.phase === "end") return true;
    if (c === "wolves") return pid in g.roles && this.isW(pid);
    if (c === "dead") return pid in g.roles && !g.alive[pid]; // pas les spectateurs (anti-triche)
    return false;
  };

  /* ---------- Actions reçues ---------- */
  P.handle = function (pid, a) {
    const S = this.S;
    if (!a || typeof a.t !== "string") return;
    const me = this.player(pid);
    if (!me) return;
    const isHost = pid === S.hostId;
    const isNarr = pid === S.settings.narrator;
    switch (a.t) {
      case "chat": return this.onChat(pid, a);
      case "react": return this.onReact(pid, a);
      case "profile": return this.join({ id: pid, name: a.name, av: a.av, col: a.col, pk: me.pk });
      case "settings": if (isHost && S.phase === "lobby") this.onSettings(a.patch || {}); return;
      case "kick": if (isHost && S.phase === "lobby" && a.id !== S.hostId) this.kick(a.id); return;
      case "start": if (isHost && S.phase === "lobby") this.start(pid); return;
      case "abort": if (isHost && S.phase !== "lobby") this.toLobby(); return;
      case "restart": if (isHost && S.phase === "end") this.toLobby(); return;
      case "again": if ((isHost || isNarr) && S.phase === "end") { this.toLobby(); this.start(pid); } return;
      case "nskip": if ((isHost || isNarr) && S.g && S.phase !== "end") this.skip(pid); return;
      case "nundo": if (isHost || isNarr) this.undo(pid); return;
      case "away": if ((isHost || isNarr) && S.g && S.phase !== "end") this.onAway(pid, a); return;
      case "texts": if (isHost || isNarr) this.onTexts(a.texts); return;
      case "seat": if ((isHost || isNarr) && S.phase === "lobby") this.onSeats(a.ids); return;
      case "split": if (isHost && S.phase === "lobby") this.onSplit(a.k); return;
      case "vcode": return this.onVillageCode(pid, a);
      case "floor": if ((isHost || isNarr) && S.g) this.onFloor(a.id); return;
      case "nadd": if ((isHost || isNarr) && S.g) this.addTime(30000); return;
      case "npause": if ((isHost || isNarr) && S.g) this.togglePause(); return;
    }
    if (!S.g || S.phase === "lobby" || S.phase === "end") return;
    switch (a.t) {
      case "ready": return this.onReady(pid);
      case "pick": return this.onPick(pid, Array.isArray(a.ids) ? a.ids.slice(0, 2) : []);
      case "witch": return this.onWitch(pid, a);
      case "spy": return this.onSpy(pid, !!a.on);
      case "vote": return this.onVote(pid, a.id == null ? null : a.id);
      case "hand": return this.onHand(pid);
      case "pass": return this.onPass(pid, isHost || isNarr);
      case "job": return this.onJob(pid, a.id);
      case "bet": return this.onBet(pid, a.team);
      case "guess": return this.onGuess(pid, a.id);
    }
  };

  P.onChat = function (pid, a) {
    const S = this.S;
    const text = cleanText(a.x, 300);
    if (!text) return;
    let c = this.chatChannelFor(pid);
    if (!c) return;
    if (a.c === "dead" && c === "dead") c = "dead";
    const last = S.chat.filter((m) => m.f === pid).slice(-1)[0];
    if (last && this.now() - last.t < 400) return; // anti-spam
    S.chat.push({ id: ++S.msgSeq, f: pid, x: text, t: this.now(), c, r: {} });
    if (S.chat.length > 200) S.chat.splice(0, S.chat.length - 200);
    this.bump();
  };

  P.onReact = function (pid, a) {
    const m = this.S.chat.find((x) => x.id === a.id);
    if (!m || !REACTS.includes(a.e) || !this.canSee(pid, m.c) || !this.chatChannelFor(pid)) return;
    const list = m.r[a.e] || (m.r[a.e] = []);
    const i = list.indexOf(pid);
    if (i >= 0) list.splice(i, 1); else list.push(pid);
    if (!list.length) delete m.r[a.e];
    if (Object.keys(m.r).length > 8) return;
    this.bump();
  };

  P.onSettings = function (patch) {
    const st = this.S.settings;
    if ("auto" in patch) st.auto = !!patch.auto;
    if (patch.roles && typeof patch.roles === "object") {
      st.auto = false;
      for (const k of Object.keys(ROLES)) if (k in patch.roles) st.roles[k] = clampInt(patch.roles[k], 0, ROLES[k].max, st.roles[k] || 0);
      for (const k of CUSTOM_IDS) if (k in patch.roles && st.custom[k]) st.roles[k] = clampInt(patch.roles[k], 0, 5, 0);
    }
    if (patch.custom && typeof patch.custom === "object") {
      for (const k of CUSTOM_IDS) {
        if (!Object.prototype.hasOwnProperty.call(patch.custom, k)) continue;
        const c = patch.custom[k];
        if (!c) { delete st.custom[k]; delete st.roles[k]; continue; }
        st.custom[k] = {
          name: cleanText(c.name, 18) || "?", emoji: EMOJI_OK(c.emoji) ? c.emoji : "🎭",
          team: c.team === "wolves" ? "wolves" : "village",
          night: CUSTOM_NIGHT.includes(c.night) ? c.night : "none",
          passive: CUSTOM_PASSIVE.includes(c.passive) ? c.passive : "none"
        };
      }
    }
    if ("narrator" in patch) {
      const id = patch.narrator;
      st.narrator = id && this.player(id) ? id : null;
      st.show = false;
      if (st.narrator) st.voice = "off"; else if (st.voice === "off") st.voice = "host";
    }
    // Présentation : l'hôte ne joue pas, les étapes s'enchaînent seules et la voix sort de son écran
    if ("show" in patch) {
      st.show = !!patch.show;
      st.narrator = st.show ? this.S.hostId : null;
      st.manual = !st.show; st.voice = "host"; st.tvSound = st.show;
    }
    if ("manual" in patch) st.manual = !!patch.manual;
    if ("voice" in patch && ["host", "all", "off"].includes(patch.voice)) st.voice = patch.voice;
    for (const k of ["reveal", "mayor", "fast", "runoff", "secretVote", "turns", "events", "jobs", "noRepeat", "circle", "soft", "silent", "sameNight", "decoy", "tvSound"]) if (k in patch) st[k] = !!patch[k];
    if ("age" in patch && AGES.includes(patch.age)) st.age = patch.age;
    if ("story" in patch && STORIES.includes(patch.story)) st.story = patch.story;
    if ("nightSec" in patch) st.nightSec = clampInt(patch.nightSec, 15, 180, 40);
    if ("discussSec" in patch) st.discussSec = clampInt(patch.discussSec, 30, 900, 180);
    if ("voteSec" in patch) st.voteSec = clampInt(patch.voteSec, 20, 300, 60);
    if ("mayorSec" in patch) st.mayorSec = clampInt(patch.mayorSec, 30, 900, 180);
    this.syncAutoRoles();
    this.bump();
  };

  P.kick = function (id) {
    const S = this.S;
    const p = this.player(id);
    if (!p) return;
    S.players = S.players.filter((x) => x.id !== id);
    S.kicked.push(id);
    if (S.settings.narrator === id) { S.settings.narrator = null; if (S.settings.show) S.settings.show = S.settings.tvSound = false; }
    this.sysChat("kick", { n: p.name });
    this.syncAutoRoles();
    this.bump();
  };

  P.roleTotal = function () {
    const r = this.S.settings.roles;
    return Object.keys(r).reduce((s, k) => s + (r[k] || 0), 0);
  };

  P.start = function (pid) {
    const S = this.S;
    this.syncAutoRoles();
    const players = this.lobbyPlayers();
    const roles = S.settings.roles;
    const total = this.roleTotal();
    if (players.length < MIN_PLAYERS) return this.toast(pid, "err.min", { n: MIN_PLAYERS });
    if (players.length > MAX_PLAYERS) return this.toast(pid, "err.max", { n: MAX_PLAYERS });
    if (total !== players.length) return this.toast(pid, "err.count", { r: total, p: players.length });
    if (!Object.keys(roles).some((k) => roles[k] > 0 && (isWolf(k) || this.info(k).team === "wolves"))) return this.toast(pid, "err.nowolf");
    if ([0, 2].indexOf(roles.sister || 0) < 0) return this.toast(pid, "err.sister");
    if ([0, 3].indexOf(roles.brother || 0) < 0) return this.toast(pid, "err.brother");
    const deck = [];
    for (const k of ROLE_ORDER.concat(CUSTOM_IDS)) for (let i = 0; i < (roles[k] || 0); i++) deck.push(k);
    let shuffled = this.shuffle(deck);
    if (S.settings.noRepeat) { // plusieurs tirages : on garde celui qui répète le moins les rôles précédents
      const cost = (d) => players.reduce((n, p, i) => n + (S.last[p.id] === d[i] ? (d[i] === "villager" ? 1 : 5) : 0), 0);
      let best = cost(shuffled);
      for (let i = 0; i < 60 && best > 0; i++) { const d = this.shuffle(deck), c = cost(d); if (c < best) { best = c; shuffled = d; } }
    }
    const ids = players.map((p) => p.id);
    // ordre autour de la table (voisins du renard et de l'ours) : places réelles ou tirage
    const real = S.settings.circle ? S.settings.seats.filter((id) => ids.includes(id)) : [];
    const seat = S.settings.circle ? real.concat(ids.filter((id) => !real.includes(id))) : this.shuffle(ids);
    const jobs = {};
    if (S.settings.jobs) this.shuffle(ids).forEach((id, i) => (jobs[id] = JOBS[i % JOBS.length]));
    const g = {
      n: 0, day: 0, roles: {}, alive: {}, seat,
      lovers: null, mayor: null, idiots: {}, elderLife: 1,
      potions: { heal: true, poison: true }, guardLast: null, foxPower: true,
      raven: null, know: {}, acts: {}, ready: {},
      step: null, stepSeq: 0, queue: [], pending: [], dayFlags: {},
      deaths: [], allDeaths: [], spy: { on: false }, girlCaught: false,
      buzz: {}, winner: null, winners: [], paused: null, log: [],
      charmed: {}, model: {}, origin: {}, angelWin: null, armorUsed: {}, strikeUsed: {}, shieldLast: {},
      marks: [], mute: null, event: null, bread: null, defend: null, smith: null,
      jobs, jobUsed: {}, bets: {}, guess: {}, ghost: {}, voteLog: [], nlog: [], saves: []
    };
    S.last = {};
    S.hist = [];
    players.forEach((p, i) => { g.roles[p.id] = shuffled[i]; S.last[p.id] = shuffled[i]; g.alive[p.id] = true; g.know[p.id] = []; });
    S.g = g;
    S.phase = "deal";
    this.startStep("deal");
    this.bump();
  };

  P.toLobby = function () {
    const S = this.S;
    S.phase = "lobby";
    S.g = null;
    S.hist = [];
    S.cue = null;
    this.syncAutoRoles();
    this.sysChat("lobby");
    this.bump();
  };

  /* ---------- Repères ---------- */
  P.alive = function () { const g = this.S.g; return g.seat.filter((id) => g.alive[id]); };
  P.aliveWith = function (role) { const g = this.S.g; return this.alive().filter((id) => g.roles[id] === role); };
  P.holders = function (role) { const g = this.S.g; return g.seat.filter((id) => g.roles[id] === role); };
  P.inGame = function (role) { return this.holders(role).length > 0; };
  P.wolvesAlive = function () { return this.alive().filter((id) => this.isW(id)); };
  P.manual = function () { const st = this.S.settings; return !!(st.narrator && st.manual); };

  P.cue = function (k, extra, vibAll) {
    const S = this.S;
    S.cue = Object.assign({ id: ++S.cueSeq, k, vib: vibAll || null, at: this.now() }, extra || {});
  };
  P.buzz = function (ids, pat) {
    const g = this.S.g;
    (ids || []).forEach((id) => { g.buzz[id] = { id: ((g.buzz[id] && g.buzz[id].id) || 0) + 1, pat }; });
  };
  P.log = function (k, p) { this.S.g.log.push({ k, p: p || {}, n: this.S.g.n, ph: this.S.phase, t: this.now() }); };
  // Journal privé du narrateur : qui a utilisé quel pouvoir, sur qui
  P.note = function (k, by, to) { this.S.g.nlog.push({ n: this.S.g.n, day: this.S.phase === "day", k, by: by || null, to: [].concat(to || []) }); };

  /* ---------- Acteurs de chaque étape ---------- */
  P.actors = function (step) {
    const S = this.S, g = S.g;
    const t = step.t;
    switch (t) {
      case "deal": return g.seat.slice();
      case "cupid": return this.aliveWith("cupid");
      case "lovers": case "charmed": return this.alive();
      case "guard": return this.aliveWith("guard");
      case "seer": return this.aliveWith("seer");
      case "fox": return g.foxPower ? this.aliveWith("fox") : [];
      case "wolves": return this.wolvesAlive();
      case "lonewolf": return this.aliveWith("lonewolf");
      case "witch": return this.aliveWith("witch");
      case "raven": case "sister": case "brother": case "wildchild": return this.aliveWith(t);
      case "c1": case "c2": case "c3": case "c4": return this.aliveWith(t).filter((id) => this.custom(t).night !== "strike" || !g.strikeUsed[id]);
      case "piper": return this.aliveWith("piper");
      case "defense": return [];
      case "hunter": case "successor": return step.data.pid ? [step.data.pid] : [];
      case "tiebreak": return g.mayor && g.alive[g.mayor] ? [g.mayor] : [];
      case "mayor": case "vote": case "discuss": return this.voters(t === "mayor");
    }
    return [];
  };
  P.voters = function (all) {
    const g = this.S.g;
    return this.alive().filter((id) => all || (!g.idiots[id] && g.mute !== id));
  };

  // Joueurs que l'acteur peut désigner
  P.options = function (pid) {
    const st = this.S.g.step;
    return st ? this.optionsFor(st.t, pid, st.data) : [];
  };
  P.optionsFor = function (t, pid, data) {
    const S = this.S, g = S.g;
    data = data || {};
    const alive = this.alive();
    switch (t) {
      case "cupid": return alive;
      case "guard": return alive.filter((id) => id !== g.guardLast);
      case "seer": case "fox": case "raven": return alive.filter((id) => id !== pid);
      case "wildchild": return alive.filter((id) => id !== pid);
      case "piper": return alive.filter((id) => id !== pid && !g.charmed[id]);
      case "c1": case "c2": case "c3": case "c4": {
        const pw = this.custom(t).night;
        return pw === "none" ? [] : alive.filter((id) => pw === "shield" ? id !== g.shieldLast[pid] : id !== pid);
      }
      case "wolves": return alive.filter((id) => !this.isW(id));
      case "lonewolf": return alive.filter((id) => id !== pid && this.isW(id));
      case "witch": return alive.filter((id) => id !== pid);
      case "hunter": return alive.filter((id) => id !== pid);
      case "successor": return alive.filter((id) => id !== pid);
      case "tiebreak": return (data.tied || []).slice();
      case "mayor": return alive;
      case "vote": return alive.filter((id) => id !== pid && (!data.only || data.only.includes(id)));
    }
    return [];
  };

  /* ---------- Étapes ---------- */
  // durée (ms) ou null = attend le narrateur / une action
  P.setEnds = function (ms) { const st = this.S.g.step; st.ends = ms == null ? null : this.now() + ms; };

  // La voix a besoin de ce temps : l'étape en cours ne se termine pas avant
  P.holdFor = function (ms) {
    const g = this.S.g, st = g && g.step;
    if (!st || st.ends == null || g.paused || st.ends - this.now() >= ms) return;
    this.setEnds(ms);
    this.bump();
  };

  P.startStep = function (t, data) {
    const S = this.S, g = S.g, st0 = S.settings;
    const step = { t, sub: "act", id: ++g.stepSeq, ends: null, data: data || {}, done: {} };
    g.step = step;
    const man = this.manual();
    const pace = st0.fast ? 0.6 : 1;
    const isNight = NIGHT_STEPS.has(t) || t === "fake";
    if (isNight) {
      const role = t === "fake" ? step.data.role : t;
      step.sub = "call";
      const acts = t === "fake" ? [] : this.actors(step);
      this.cue("call", { role }, null);
      this.buzz(acts, "call");
      this.setEnds(man ? null : 4500 * pace);
      if (t === "fake") step.data.fakeMs = 5000 + Math.floor(this.rand() * 5000);
    } else {
      switch (t) {
        case "deal":
          this.cue("deal", {}, "all");
          this.setEnds(null);
          break;
        case "nightfall":
          step.sub = "end";
          this.cue("sleep", { n: g.n }, "all");
          this.setEnds(man ? null : 6000);
          break;
        case "dawn": {
          step.sub = "end";
          const deaths = this.resolveNight();
          step.data.deaths = deaths;
          step.data.raven = g.raven && g.alive[g.raven] ? g.raven : null;
          this.cue("wake", { deaths: deaths.map((d) => d.id) }, "all");
          step.data.bear = this.growl();
          step.data.event = g.event;
          step.data.marks = g.marks.filter((id) => g.alive[id]);
          step.data.mute = g.mute && g.alive[g.mute] ? g.mute : null;
          this.setEnds(man ? null : (6500 + 3500 * deaths.length) * pace + (g.event ? 3000 : 0));
          break;
        }
        case "hunter":
          this.cue("hunter", { pid: step.data.pid });
          this.buzz([step.data.pid], "call");
          this.setEnds(30000);
          break;
        case "successor":
          this.cue("successor", { pid: step.data.pid });
          this.buzz([step.data.pid], "call");
          this.setEnds(30000);
          break;
        case "mayor":
          step.data.votes = {};
          step.actAt = this.now();
          this.cue("mayor");
          this.buzz(this.actors(step), "vote");
          this.setEnds((S.settings.mayorSec || 180) * 1000); // partie commencée avant ce réglage : 180
          break;
        case "discuss":
          step.data.ready = {};
          this.cue("discuss", { d: g.day });
          step.data.hands = {};
          {
            const sec = g.event === "storm" ? Math.max(20, Math.round(st0.discussSec / 2)) : st0.discussSec;
            this.setEnds(man ? null : sec * 1000);
            if (st0.turns) {
              const order = this.alive(), k = order.indexOf(this.pick(order));
              step.data.turnMs = Math.max(10, Math.min(60, Math.round(sec / order.length))) * 1000;
              step.data.turns = order.slice(k).concat(order.slice(0, k));
              step.data.turn = 0;
              step.data.turnEnds = this.now() + step.data.turnMs;
            }
          }
          break;
        case "defense":
          this.cue("defense", { tied: step.data.tied });
          this.setEnds(man ? null : 25000 * step.data.tied.length);
          break;
        case "vote":
          step.data.votes = {};
          step.data.order = [];
          step.actAt = this.now();
          this.cue("vote", step.data.second ? { second: true } : {});
          this.buzz(this.voters(), "vote");
          this.setEnds(st0.voteSec * 1000);
          break;
        case "tiebreak":
          this.cue("tiebreak", { tied: step.data.tied });
          this.buzz(this.actors(step), "call");
          this.setEnds(30000);
          break;
        case "verdict":
          step.sub = "end";
          this.cue("verdict", { res: step.data.res });
          this.setEnds(man ? null : 7000 * pace);
          break;
      }
    }
    this.bump();
  };

  // Fin d'une sous-étape (minuterie écoulée, narrateur, ou action terminée)
  P.advanceSub = function () {
    const S = this.S, g = S.g, step = g.step;
    if (!step) return;
    const man = this.manual();
    const isNight = NIGHT_STEPS.has(step.t) || step.t === "fake";
    if (step.sub === "call") {
      step.sub = "act";
      const acts = step.t === "fake" ? [] : this.actors(step);
      if (step.t === "fake") this.setEnds(step.data.fakeMs);
      else if (SECRET.includes(step.t)) this.setEnds(30000);
      else if (MEET.includes(step.t)) this.setEnds(7000);
      else if (!acts.length) this.setEnds(5000 + Math.floor(this.rand() * 4000));
      else this.setEnds(S.settings.nightSec * 1000);
      step.actAt = this.now();
      this.bump();
      return;
    }
    if (step.sub === "act") {
      this.resolveAct();
      if (S.phase === "end") return;
      if (isNight) {
        step.sub = "end";
        this.cue("sleepRole", { role: step.t === "fake" ? step.data.role : step.t });
        this.setEnds(man ? null : S.settings.fast ? 2000 : 3500);
        this.bump();
        return;
      }
      if (g.step !== step) return; // resolveAct a enchaîné sur une autre étape
      if (["hunter", "successor", "mayor"].includes(step.t)) {
        step.sub = "end";
        this.setEnds(man ? null : 5000);
        this.bump();
        return;
      }
      return this.flow();
    }
    // sub === "end"
    this.flow();
  };

  // Joueurs présents dont on attend encore un choix à cette étape
  P.missing = function () {
    const st = this.S.g.step;
    if (!st || st.sub !== "act" || (MEET.includes(st.t) && !SECRET.includes(st.t)) || ["fake", "deal", "discuss", "defense"].includes(st.t)) return [];
    if (this.custom(st.t) && this.custom(st.t).night === "none") return [];
    return this.actors(st).filter((id) => !st.done[id] && !this.away(id));
  };
  P.skip = function (by) {
    const S = this.S, g = S.g;
    if (!g || !g.step) return;
    // Un rôle n'a pas encore joué : on prévient une fois avant de passer
    // (jamais sur un écran visible par tous : cela dirait que le rôle est encore en jeu)
    if (by && !S.settings.show && !g.step.warned && this.missing().length) {
      g.step.warned = true;
      this.toast(by, "narr.forgot", { step: g.step.t });
      this.bump();
      return;
    }
    if (by) this.snapshot();
    if (g.paused) g.paused = null;
    if (g.step.t === "deal") { g.seat.forEach((id) => (g.ready[id] = true)); return this.flow(); }
    this.advanceSub();
  };
  /* ---------- Annuler la dernière action du narrateur ---------- */
  P.snapshot = function () {
    const S = this.S;
    S.hist = (S.hist || []).concat({ phase: S.phase, cue: S.cue, g: JSON.stringify(S.g), at: this.now() }).slice(-4);
  };
  P.undo = function (by) {
    const S = this.S, h = (S.hist || []).pop();
    if (!h || !S.g) return this.toast(by, "narr.noUndo"), this.bump();
    const seq = S.g.stepSeq, buzz = S.g.buzz;
    S.phase = h.phase;
    const g = S.g = JSON.parse(h.g);
    g.buzz = buzz;
    g.stepSeq = seq + 1;
    if (g.step) {
      g.step.id = g.stepSeq;
      g.step.warned = false;
      if (g.step.ends != null) g.step.ends = this.now() + Math.max(10000, g.step.ends - (g.paused || h.at));
      if (g.step.data.turnEnds) g.step.data.turnEnds = this.now() + g.step.data.turnMs;
    }
    g.paused = null;
    if (h.cue) S.cue = Object.assign({}, h.cue, { id: ++S.cueSeq, at: this.now(), vib: null });
    this.toast(by, "narr.undone");
    this.bump();
  };

  /* ---------- Joueurs absents ---------- */
  P.onAway = function (by, a) {
    const S = this.S, g = S.g;
    if (!(a.id in g.roles) || !g.alive[a.id]) return;
    this.snapshot();
    if (a.by != null) this.replace(a.id, a.by); else this.remove(a.id);
  };
  // Un spectateur reprend la place : même rôle, mêmes informations
  P.replace = function (from, to) {
    const S = this.S;
    if (!this.player(to) || to in S.g.roles || to === S.settings.narrator) return;
    const names = { n: this.name(to), m: this.name(from) };
    const walk = (x) => {
      if (x === from) return to;
      if (Array.isArray(x)) return x.map(walk);
      if (x && typeof x === "object") { const o = {}; Object.keys(x).forEach((k) => (o[k === from ? to : k] = walk(x[k]))); return o; }
      return x;
    };
    S.g = walk(S.g);
    S.settings.seats = S.settings.seats.map((x) => (x === from ? to : x));
    this.buzz([to], "alert");
    this.sysChat("swap", names);
    this.bump();
  };
  // Départ propre : ni tir du chasseur, ni chagrin d'amour, ni élimination à l'aube
  P.remove = function (id) {
    const S = this.S, g = S.g, step = g.step;
    g.alive[id] = false;
    g.allDeaths.push({ id, cause: "gone", role: g.roles[id], n: g.n, day: g.day });
    this.log("death", { id, cause: "gone" });
    if (g.lovers && g.lovers.includes(id)) {
      g.lovers.forEach((x) => (g.know[x] = g.know[x].filter((k) => k.k !== "love")));
      g.lovers = null;
      g.queue = g.queue.filter((q) => q.t !== "lovers");
    }
    if (g.mayor === id) g.mayor = null;
    g.pending = g.pending.filter((p) => p.pid !== id);
    this.turnChildren(id);
    this.sysChat("gone", { n: this.name(id) });
    this.bump();
    if (S.phase === "deal") { g.ready[id] = true; return this.flow(); }
    if (!step) return;
    if (step.data.votes) {
      delete step.data.votes[id];
      Object.keys(step.data.votes).forEach((v) => { if (step.data.votes[v] === id) { delete step.data.votes[v]; delete step.done[v]; } });
    }
    if (g.acts.wolfVotes) {
      delete g.acts.wolfVotes[id];
      Object.keys(g.acts.wolfVotes).forEach((v) => { if (g.acts.wolfVotes[v] === id) { delete g.acts.wolfVotes[v]; delete step.done[v]; } });
    }
    if (step.data.pid === id || (step.sub === "act" && NIGHT_STEPS.has(step.t) && !this.actors(step).length)) this.setEnds(1200);
    else if (step.sub === "act") this.checkDone();
  };
  // Le jeu choisit à la place d'un absent, sans gâcher de pouvoir unique
  P.autopilot = function (pid) {
    const step = this.S.g.step, opts = this.shuffle(this.options(pid)), t = step.t;
    if (t === "witch") return this.onWitch(pid, {});
    if (t === "vote" || t === "mayor") return;
    if (t === "cupid") return this.onPick(pid, opts.slice(0, 2));
    if (t === "piper") return this.onPick(pid, opts.slice(0, Math.min(2, opts.length)));
    if (t === "wolves") {
      const top = this.tally(this.S.g.acts.wolfVotes).top;
      return this.onPick(pid, [top[0] || opts[0]]);
    }
    if (t === "raven" || t === "lonewolf" || (this.custom(t) && this.custom(t).night === "strike")) return this.onPick(pid, [null]);
    if (opts.length) this.onPick(pid, [opts[0]]);
  };

  P.addTime = function (ms) {
    const g = this.S.g;
    if (g && g.step && g.step.ends) { g.step.ends += ms; this.bump(); }
  };
  P.togglePause = function () {
    const g = this.S.g;
    if (!g || !g.step) return;
    if (g.paused) {
      if (g.step.ends) g.step.ends += this.now() - g.paused;
      if (g.step.data.turnEnds) g.step.data.turnEnds += this.now() - g.paused;
      g.paused = null;
    } else g.paused = this.now();
    this.bump();
  };

  P.tick = function () {
    const S = this.S, g = S.g;
    if (!g || !g.step || g.paused || S.phase === "end") return false;
    const now = this.now();
    const v = S.v;
    const step = g.step;
    // La petite fille espionne : risque d'être repérée
    if (step.t === "wolves" && step.sub === "act" && g.spy.on && !g.girlCaught) {
      if (now - (g.spy.last || g.spy.since) >= 1000) {
        g.spy.last = now;
        if (this.rand() < 0.06) {
          g.girlCaught = true;
          g.spy.on = false;
          const girl = this.aliveWith("girl")[0];
          this.wolvesAlive().forEach((w) => g.know[w].push({ k: "girl", p: girl, n: g.n }));
          if (girl) g.know[girl].push({ k: "caught", n: g.n });
          this.buzz(this.wolvesAlive().concat(girl ? [girl] : []), "alert");
          this.bump();
        }
      }
    }
    // Joueurs absents : la partie continue sans les attendre
    if (g.seat.some((id) => this.away(id))) {
      if (step.t === "deal") {
        const n = g.seat.filter((id) => !g.ready[id] && this.away(id));
        if (n.length) { n.forEach((id) => (g.ready[id] = true)); this.bump(); this.flow(); return true; }
      } else if (step.sub === "act") {
        if (now - (step.actAt || 0) > 4000) this.actors(step).filter((id) => !step.done[id] && this.away(id) && !MEET.includes(step.t)).forEach((id) => { if (g.step === step && step.sub === "act") this.autopilot(id); });
        if (["vote", "mayor", "wolves"].concat(SECRET).includes(step.t)) this.checkDone();
        if (step.t === "discuss" && this.enoughReady()) { this.advanceSub(); return true; }
      }
    }
    // Tour de parole
    if (step.t === "discuss" && step.data.turns && step.data.turnEnds && now >= step.data.turnEnds) this.nextTurn();
    // Rappel aux retardataires
    if (step.sub === "act" && step.actAt && !step.reminded && now - step.actAt > 15000 && ["cupid", "guard", "seer", "fox", "wolves", "lonewolf", "witch", "raven", "wildchild", "piper", "lovers", "charmed", "vote", "mayor", "hunter", "successor", "tiebreak"].includes(step.t)) {
      step.reminded = true;
      this.buzz(this.actors(step).filter((id) => !step.done[id]), "remind");
      this.bump();
    }
    if (step.ends != null && now >= step.ends) this.advanceSub();
    return S.v !== v;
  };

  /* ---------- Enchaînement ---------- */
  P.flow = function () {
    const S = this.S, g = S.g;
    if (S.phase === "deal") {
      if (!g.seat.every((id) => g.ready[id])) return;
      return this.startNight();
    }
    if (g.queue.length) {
      const next = g.queue.shift();
      return this.startStep(next.t, next.data);
    }
    if (g.pending.length) {
      const p = g.pending.shift();
      if (p.t === "successor" && !this.alive().length) return this.flow();
      return this.startStep(p.t, { pid: p.pid });
    }
    const w = this.checkWin();
    if (w) return this.endGame(w);
    if (S.phase === "night") return; // l'aube est dans la file
    const f = g.dayFlags;
    if (S.settings.mayor && !g.mayor && !f.mayor) { f.mayor = true; return this.startStep("mayor"); }
    if (!f.discuss) { f.discuss = true; return this.startStep("discuss"); }
    if (!f.vote && g.event === "novote") f.vote = true;
    if (!f.vote) { f.vote = true; return this.startStep("vote"); }
    return this.startNight();
  };

  P.startNight = function () {
    const S = this.S, g = S.g;
    S.phase = "night";
    g.n++;
    g.acts = { wolfVotes: {} };
    g.spy = { on: false };
    g.deaths = [];
    g.raven = null; g.marks = []; g.mute = null; g.event = null;
    const q = [{ t: "nightfall" }];
    const hidden = !S.settings.reveal;
    for (const t of NIGHT_ORDER) {
      if (t === "cupid") { if (g.n === 1 && this.inGame("cupid")) q.push({ t }); continue; }
      if (t === "lovers") continue; // ajouté après le choix de Cupidon
      if (t === "sister" || t === "brother") { if (g.n === 1 && this.aliveWith(t).length > 1) q.push({ t }); continue; }
      if (t === "wildchild") { if (g.n === 1 && this.aliveWith(t).length) q.push({ t }); continue; }
      if (t === "charmed") { if (this.inGame("piper") && (this.aliveWith("piper").length || (hidden && Object.keys(g.charmed).length))) q.push({ t }); continue; }
      if (t === "wolves") { q.push({ t }); continue; }
      if (t === "lonewolf") { if (g.n % 2 === 0 && this.inGame("lonewolf")) q.push(this.aliveWith("lonewolf").length ? { t } : { t: "fake", data: { role: t } }); continue; }
      if (!this.inGame(t)) continue;
      let active = this.aliveWith(t).length > 0;
      if (this.custom(t)) { if (this.custom(t).night === "none") continue; active = this.actors({ t }).length > 0; }
      if (t === "fox" && !g.foxPower) active = false;
      if (t === "witch" && !g.potions.heal && !g.potions.poison) active = false;
      if (active) q.push({ t });
      else if (hidden) q.push({ t: "fake", data: { role: t } }); // on appelle quand même pour ne rien trahir
    }
    q.push({ t: "dawn" });
    g.queue = q;
    this.log("night", { n: g.n });
    g.guess = {};
    this.flow();
  };

  /* ---------- Morts ---------- */
  P.kill = function (id, cause, out) {
    const g = this.S.g;
    if (!id || !g.alive[id]) return;
    // L'ange gagne s'il fait partie des toutes premières victimes
    if (g.roles[id] === "angel" && g.allDeaths.filter((x) => x.cause !== "gone" && !out.includes(x)).length === 0) g.angelWin = id;
    g.alive[id] = false;
    const d = { id, cause, role: g.roles[id], n: g.n, day: g.day };
    out.push(d);
    g.allDeaths.push(d);
    this.log("death", { id, cause });
    this.buzz([id], "death");
    if (g.roles[id] === "hunter" || this.passive(id) === "revenge") g.pending.push({ t: "hunter", pid: id });
    if (g.mayor === id) g.pending.push({ t: "successor", pid: id });
    this.turnChildren(id);
    if (g.lovers && g.lovers.includes(id)) {
      const other = g.lovers[0] === id ? g.lovers[1] : g.lovers[0];
      this.kill(other, "love", out);
    }
  };

  // L'enfant sauvage devient loup quand son modèle meurt
  P.turnChildren = function (id) {
    const g = this.S.g;
    Object.keys(g.model).forEach((c) => {
      if (g.model[c] !== id || !g.alive[c] || g.roles[c] !== "wildchild") return;
      g.origin[c] = "wildchild";
      g.roles[c] = "wolf";
      g.know[c].push({ k: "turned", p: id, n: g.n });
      this.note("turned", c, id);
    });
  };
  // L'ours grogne si un voisin vivant de son montreur est un loup
  P.growl = function () {
    const id = this.aliveWith("bear")[0], ring = this.alive();
    if (!id) return null;
    const i = ring.indexOf(id);
    return [ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]].some((x) => x !== id && this.isW(x));
  };

  P.resolveNight = function () {
    const S = this.S, g = S.g, a = g.acts;
    const out = [];
    let v = a.victim || null;
    if (v && a.guard === v) { g.saves.push({ by: this.holders("guard")[0], p: v, n: g.n }); v = null; }
    if (v && (a.shields || {})[v]) { g.saves.push({ by: a.shields[v], p: v, n: g.n }); v = null; }
    if (v && a.save) { g.saves.push({ by: this.holders("witch")[0], p: v, n: g.n }); v = null; }
    if (v && this.passive(v) === "armor" && !g.armorUsed[v]) { g.armorUsed[v] = true; v = null; }
    if (v && g.roles[v] === "elder" && g.elderLife > 0) { g.elderLife--; v = null; }
    if (v) this.kill(v, "wolves", out);
    if (a.poison) this.kill(a.poison, "poison", out);
    if (a.lone) this.kill(a.lone, "lone", out);
    (a.strikes || []).forEach((id) => this.kill(id, "strike", out));
    this.scoreGuesses("night", out);
    g.deaths = out;
    S.phase = "day";
    g.day++;
    g.dayFlags = {};
    g.bread = g.defend = g.smith = null;
    g.event = null;
    if (S.settings.events && this.rand() < 0.6) {
      const prev = g.lastEvent;
      g.event = g.lastEvent = this.pick(EVENTS.filter((e) => e !== prev && (e !== "novote" || g.day > 1)));
      this.log("event", { e: g.event });
    }
    return out;
  };

  /* ---------- Actions de jeu ---------- */
  P.onReady = function (pid) {
    const S = this.S, g = S.g, step = g.step;
    if (step.t === "deal" && pid in g.roles) {
      g.ready[pid] = true;
      this.bump();
      if (g.seat.every((id) => g.ready[id])) this.flow();
      return;
    }
    if (SECRET.includes(step.t) && step.sub === "act" && g.alive[pid] && !step.done[pid]) {
      step.done[pid] = true;
      this.bump();
      return this.checkDone();
    }
    if (step.t === "discuss" && step.sub === "act" && this.voters().includes(pid)) {
      step.data.ready[pid] = !step.data.ready[pid];
      this.bump();
      if (this.enoughReady()) this.advanceSub();
    }
  };
  P.enoughReady = function () {
    const here = this.voters().filter((id) => !this.away(id)), ready = this.S.g.step.data.ready;
    return here.length > 0 && here.filter((id) => ready[id]).length >= Math.ceil(here.length * 2 / 3);
  };

  /* ---------- Débat : tour de parole et mains levées ---------- */
  P.nextTurn = function () {
    const d = this.S.g.step.data;
    do d.turn++; while (d.turn < d.turns.length && !this.S.g.alive[d.turns[d.turn]]);
    d.turnEnds = d.turn < d.turns.length ? this.now() + d.turnMs : null;
    this.bump();
  };
  P.onPass = function (pid, boss) {
    const st = this.S.g.step;
    if (!st || st.t !== "discuss") return;
    if (st.data.floor && (boss || st.data.floor === pid)) { st.data.floor = null; return this.bump(); }
    if (st.data.turns && st.data.turnEnds && (boss || st.data.turns[st.data.turn] === pid)) this.nextTurn();
  };
  // « Je veux parler » : visible seulement du narrateur (ou de l'hôte)
  P.onHand = function (pid) {
    const g = this.S.g, st = g.step;
    if (!st || st.t !== "discuss" || !g.alive[pid]) return;
    if (st.data.hands[pid]) delete st.data.hands[pid]; else st.data.hands[pid] = this.now();
    this.bump();
  };
  P.onFloor = function (id) {
    const g = this.S.g, st = g.step;
    if (!st || st.t !== "discuss" || !g.alive[id]) return;
    st.data.floor = id;
    delete st.data.hands[id];
    this.buzz([id], "vote");
    this.bump();
  };

  /* ---------- Métiers : un pouvoir public, une fois ---------- */
  P.onJob = function (pid, target) {
    const g = this.S.g, st = g.step, job = g.jobs[pid];
    if (!job || g.jobUsed[pid] || !g.alive[pid] || !st || st.sub !== "act" || !["discuss", "vote"].includes(st.t)) return;
    if ((job === "bell" || job === "crier") && st.t !== "discuss") return;
    if (job === "baker" || job === "lawyer") { if (!g.alive[target] || target === pid) return; }
    g.jobUsed[pid] = true;
    if (job === "bell") this.addTime(60000);
    if (job === "baker") g.bread = target;
    if (job === "lawyer") g.defend = target;
    if (job === "smith") g.smith = pid;
    this.sysChat("job." + job, { n: this.name(pid), m: target && this.player(target) ? this.name(target) : "" });
    this.note("job." + job, pid, job === "baker" || job === "lawyer" ? target : null);
    this.bump();
    if (job === "crier") this.advanceSub();
  };

  /* ---------- Éliminés : pari secret et pronostics ---------- */
  P.onBet = function (pid, team) {
    const g = this.S.g;
    if (!(pid in g.roles) || g.alive[pid] || g.bets[pid] || !["village", "wolves", "solo"].includes(team)) return;
    g.bets[pid] = team;
    this.bump();
  };
  P.onGuess = function (pid, id) {
    const g = this.S.g;
    if (!(pid in g.roles) || g.alive[pid] || !g.alive[id]) return;
    if (g.step && ["dawn", "verdict"].includes(g.step.t)) return;
    g.guess[pid] = id;
    this.bump();
  };
  P.scoreGuesses = function (k, deaths) {
    const g = this.S.g, out = deaths.map((d) => d.id);
    Object.keys(g.guess).forEach((pid) => { if (!g.alive[pid] && out.includes(g.guess[pid])) g.ghost[pid] = (g.ghost[pid] || 0) + 1; });
    g.guess = {};
  };

  /* ---------- Préparation : textes, places, villages ---------- */
  const TEXT_KEYS = ["sleep", "wake", "calm", "discuss", "vote", "win"];
  P.onTexts = function (x) {
    const out = {};
    if (x && typeof x === "object") TEXT_KEYS.forEach((k) => {
      if (!Array.isArray(x[k])) return;
      const list = x[k].slice(0, 6).map((s) => cleanText(s, 240)).filter(Boolean);
      if (list.length) out[k] = list;
    });
    this.S.settings.texts = out;
    this.bump();
  };
  P.onSeats = function (ids) {
    if (!Array.isArray(ids)) return;
    this.S.settings.seats = Array.from(new Set(ids.filter((id) => typeof id === "string" && this.player(id)))).slice(0, MAX_LOBBY);
    this.bump();
  };
  // Grand groupe : plusieurs villages, chacun avec sa propre partie. L'hôte garde le premier.
  P.onSplit = function (k) {
    const S = this.S;
    k = clampInt(k, 0, 6, 0);
    if (k < 2) { S.split = null; return this.bump(); }
    const narr = S.settings.narrator;
    const first = [S.hostId].concat(narr && narr !== S.hostId ? [narr] : []);
    const rest = this.shuffle(S.players.filter((p) => !first.includes(p.id) && p.on).map((p) => p.id));
    if ((first.length + rest.length) / k < MIN_PLAYERS) return this.toast(S.hostId, "err.split"), this.bump();
    const groups = Array.from({ length: k }, () => ({ ids: [], code: null, fp: null }));
    first.forEach((id) => groups[0].ids.push(id));
    rest.forEach((id) => groups.reduce((a, b) => (b.ids.length < a.ids.length ? b : a)).ids.push(id));
    groups[0].code = S.code;
    S.split = { id: ++S.msgSeq, groups };
    this.bump();
  };
  P.onVillageCode = function (pid, a) {
    const sp = this.S.split;
    if (!sp || !/^[A-Z]{4}$/.test(a.code || "") || !/^[\w-]{12}$/.test(a.fp || "")) return;
    const gr = sp.groups.find((x, i) => i > 0 && x.ids[0] === pid);
    if (gr && !gr.code) { gr.code = a.code; gr.fp = a.fp; this.bump(); }
  };

  P.sniff = function (one) {
    const ring = this.alive(), i = ring.indexOf(one);
    const near = Array.from(new Set([ring[(i - 1 + ring.length) % ring.length], one, ring[(i + 1) % ring.length]]));
    return { near, found: near.some((id) => this.isW(id)) };
  };

  P.onPick = function (pid, ids) {
    const S = this.S, g = S.g, step = g.step;
    if (!step || step.sub !== "act") return;
    if (!this.actors(step).includes(pid)) return;
    const opts = this.options(pid);
    ids = ids.filter((x) => x === null || opts.includes(x));
    const a = g.acts;
    const one = ids[0] === undefined ? null : ids[0];
    switch (step.t) {
      case "cupid":
        if (ids.length !== 2 || ids[0] === ids[1] || ids.includes(null)) return;
        a.cupid = ids;
        step.done[pid] = true;
        break;
      case "guard":
        if (one === null || step.done[pid]) return;
        a.guard = one; step.done[pid] = true;
        this.note("guard", pid, one);
        break;
      case "seer":
        if (one === null || step.done[pid]) return;
        a.seer = one; step.done[pid] = true;
        g.know[pid].push({ k: "seer", p: one, r: g.roles[one], n: g.n });
        this.bump();
        this.note("seer", pid, one);
        this.setEnds(5000); // laisse le temps de lire
        return;
      case "fox": {
        if (one === null || step.done[pid]) return;
        step.done[pid] = true;
        const { near, found } = this.sniff(one);
        this.note("fox", pid, one);
        if (!found) g.foxPower = false;
        g.know[pid].push({ k: "fox", p: one, near, yes: found, n: g.n });
        this.bump();
        this.setEnds(5000);
        return;
      }
      case "wolves":
        a.wolfVotes[pid] = one;
        step.done[pid] = one !== null;
        break;
      case "lonewolf":
        a.lone = one; step.done[pid] = true;
        break;
      case "raven":
        g.raven = one; step.done[pid] = true;
        if (one) this.note("raven", pid, one);
        break;
      case "wildchild":
        if (one === null || step.done[pid]) return;
        g.model[pid] = one; step.done[pid] = true;
        this.note("wildchild", pid, one);
        break;
      case "piper": {
        const need = Math.min(2, opts.length), two = Array.from(new Set(ids)).filter(Boolean);
        if (step.done[pid] || two.length !== need) return;
        two.forEach((id) => { g.charmed[id] = true; g.know[id].push({ k: "charmed", n: g.n }); });
        step.done[pid] = true;
        this.note("piper", pid, two);
        break;
      }
      case "c1": case "c2": case "c3": case "c4": {
        if (step.done[pid]) return;
        const pw = this.custom(step.t).night;
        if (one === null && pw !== "strike") return;
        step.done[pid] = true;
        if (one === null) break;
        if (pw === "probe") g.know[pid].push({ k: "probe", p: one, yes: this.isW(one), n: g.n });
        if (pw === "shield") { (a.shields = a.shields || {})[one] = pid; g.shieldLast[pid] = one; }
        if (pw === "curse") g.marks.push(one);
        if (pw === "mute") g.mute = one;
        if (pw === "strike") { (a.strikes = a.strikes || []).push(one); g.strikeUsed[pid] = true; }
        this.note(pw, pid, one);
        break;
      }
      case "hunter": case "successor": case "tiebreak":
        if (one === null) return;
        step.data.choice = one; step.done[pid] = true;
        break;
      default: return;
    }
    this.bump();
    this.checkDone();
  };

  P.onWitch = function (pid, a) {
    const S = this.S, g = S.g, step = g.step;
    if (!step || step.t !== "witch" || step.sub !== "act" || step.done[pid]) return;
    if (!this.actors(step).includes(pid)) return;
    const acts = g.acts;
    if (a.save && g.potions.heal && acts.victim) { acts.save = true; g.potions.heal = false; this.note("save", pid, acts.victim); }
    if (a.kill && g.potions.poison && this.options(pid).includes(a.kill)) { acts.poison = a.kill; g.potions.poison = false; this.note("poison", pid, a.kill); }
    step.done[pid] = true;
    this.bump();
    this.checkDone();
  };

  P.onSpy = function (pid, on) {
    const g = this.S.g, step = g.step;
    if (g.roles[pid] !== "girl" || !g.alive[pid] || g.girlCaught) return;
    if (!step || step.t !== "wolves" || step.sub !== "act") on = false;
    if (g.spy.on === on) return;
    g.spy = { on, since: this.now() };
    this.bump();
  };

  P.onVote = function (pid, target) {
    const g = this.S.g, step = g.step;
    if (!step || !["vote", "mayor"].includes(step.t) || step.sub !== "act") return;
    if (!this.actors(step).includes(pid)) return;
    if (target !== null && !this.options(pid).includes(target)) return;
    if (step.data.order) step.data.order = step.data.order.filter((x) => x !== pid).concat(target === null ? [] : pid);
    if (target === null) { delete step.data.votes[pid]; delete step.done[pid]; }
    else { step.data.votes[pid] = target; step.done[pid] = true; }
    this.bump();
    this.checkDone();
  };

  P.checkDone = function () {
    const g = this.S.g, step = g.step;
    const acts = this.actors(step).filter((id) => step.done[id] || !this.away(id));
    if (!acts.length) return;
    let done = acts.every((id) => step.done[id]);
    if (step.t === "wolves" && done) {
      const targets = acts.map((id) => g.acts.wolfVotes[id]);
      done = targets.every((x) => x === targets[0]);
    }
    if (done) {
      const delay = ["vote", "mayor"].includes(step.t) ? 4000 : step.t === "wolves" ? 2500 : this.custom(step.t) && this.custom(step.t).night === "probe" ? 5000 : 1200;
      if (step.ends == null || step.ends - this.now() > delay) { this.setEnds(delay); this.bump(); }
    }
  };

  // Comptage des votes : plus grand nombre, égalités renvoyées
  P.tally = function (votes, weights) {
    const count = {};
    Object.keys(votes).forEach((v) => {
      const t = votes[v];
      if (t == null) return;
      count[t] = (count[t] || 0) + ((weights && weights[v]) || 1);
    });
    let max = 0;
    Object.values(count).forEach((c) => (max = Math.max(max, c)));
    const top = Object.keys(count).filter((k) => count[k] === max && max > 0);
    return { count, top, max };
  };

  P.resolveAct = function () {
    const S = this.S, g = S.g, step = g.step, a = g.acts;
    switch (step.t) {
      case "cupid": {
        if (!a.cupid) {
          const alive = this.shuffle(this.alive());
          a.cupid = alive.slice(0, 2);
        }
        if (a.cupid.length === 2) {
          g.lovers = a.cupid.slice();
          g.lovers.forEach((id) => g.know[id].push({ k: "love", p: g.lovers.find((x) => x !== id), r: g.roles[g.lovers.find((x) => x !== id)], n: g.n }));
          g.queue.unshift({ t: "lovers" });
          this.note("cupid", this.aliveWith("cupid")[0], g.lovers);
        }
        break;
      }
      case "guard":
        g.guardLast = a.guard || null;
        break;
      case "wildchild": {
        // sans choix, le hasard désigne le modèle
        this.actors(step).forEach((id) => { if (!g.model[id]) { g.model[id] = this.pick(this.options(id)); this.note("wildchild", id, g.model[id]); } });
        break;
      }
      case "sister": case "brother":
        this.aliveWith(step.t).forEach((id) => g.know[id].push({ k: "kin", ids: this.aliveWith(step.t).filter((x) => x !== id), n: g.n }));
        break;
      case "wolves": {
        const tl = this.tally(a.wolfVotes);
        a.victim = tl.top.length ? this.pick(tl.top) : null;
        g.spy = { on: false };
        if (a.victim) this.note("wolves", null, a.victim);
        break;
      }
      case "lonewolf":
        if (a.lone) this.note("lonewolf", this.aliveWith("lonewolf")[0], a.lone);
        break;
      case "hunter": {
        const target = step.data.choice;
        step.data.deaths = [];
        if (target) this.kill(target, "hunter", step.data.deaths);
        step.data.target = target || null;
        if (target) this.note("hunter", step.data.pid, target);
        this.cue("shot", { pid: step.data.pid, target: target || null, deaths: step.data.deaths.map((d) => d.id) });
        break;
      }
      case "successor": {
        let c = step.data.choice;
        if (!c) c = this.pick(this.alive());
        g.mayor = c || null;
        step.data.choice = c;
        this.cue("newMayor", { pid: c });
        break;
      }
      case "mayor": {
        const tl = this.tally(step.data.votes);
        let m = tl.top.length ? this.pick(tl.top) : this.pick(this.alive());
        g.mayor = m;
        step.data.elected = m;
        step.data.count = tl.count;
        this.cue("elected", { pid: m });
        break;
      }
      case "discuss":
        break;
      case "vote": {
        const weights = {};
        this.alive().forEach((id) => (weights[id] = this.weight(id)));
        const votes = Object.assign({}, step.data.votes);
        const tl = this.tally(votes, weights);
        const extra = this.extraVotes();
        Object.keys(extra).forEach((id) => {
          if (step.data.only && !step.data.only.includes(id)) return;
          tl.count[id] = Math.max(0, (tl.count[id] || 0) + extra[id]);
          if (!tl.count[id]) delete tl.count[id];
        });
        tl.max = Math.max(0, ...Object.values(tl.count));
        tl.top = Object.keys(tl.count).filter((k) => tl.count[k] === tl.max && tl.max > 0);
        const entry = { day: g.day, votes, count: tl.count, order: step.data.order.slice(), second: !!step.data.second, secret: this.secretVote(), out: null };
        g.voteLog.push(entry);
        // Second tour : les accusés se défendent, puis on revote entre eux
        if (tl.top.length > 1 && S.settings.runoff && !step.data.second) return this.startStep("defense", { tied: tl.top });
        g.raven = null; g.marks = []; g.mute = null;
        // Jour de fête : il faut une vraie majorité pour éliminer
        if (g.event === "feast" && tl.top.length === 1 && tl.max * 2 <= this.voters().length) { step.data.count = tl.count; return this.verdict({ none: true, feast: true, count: tl.count }); }
        step.data.count = tl.count;
        if (!tl.top.length) return this.verdict({ none: true, count: tl.count });
        if (tl.top.length === 1) return this.verdict({ id: tl.top[0], count: tl.count });
        if (g.mayor && g.alive[g.mayor]) {
          // Égalité : la voix du maire compte double, si elle vise un des ex aequo ; sinon il choisit
          const mv = votes[g.mayor];
          if (!entry.secret && tl.top.includes(mv)) return this.verdict({ id: mv, count: tl.count, tie: tl.top, byMayor: true });
          this.startStep("tiebreak", { tied: tl.top, count: tl.count });
          return;
        }
        return this.verdict({ none: true, tie: tl.top, count: tl.count });
      }
      case "defense":
        return this.startStep("vote", { only: step.data.tied, second: true });
      case "tiebreak": {
        const c = step.data.choice || this.pick(step.data.tied);
        return this.verdict({ id: c, count: step.data.count, byMayor: true });
      }
    }
  };

  // Poids public d'une voix (pain du boulanger, forgeron ; le maire ne compte double qu'en cas d'égalité) et voix ajoutées ou retirées
  P.weight = function (id, open) {
    const g = this.S.g;
    return 1 + (g.bread === id ? 1 : 0) + (g.smith === id ? 1 : 0) + (!open && this.passive(id) === "voice" ? 1 : 0);
  };
  P.extraVotes = function () {
    const g = this.S.g, x = {};
    const add = (id, n) => { if (id && g.alive[id]) x[id] = (x[id] || 0) + n; };
    add(g.raven, 2);
    g.marks.forEach((id) => add(id, 2));
    add(g.defend, -1);
    return x;
  };
  P.secretVote = function () { return this.S.settings.secretVote || this.S.g.event === "fog"; };

  P.verdict = function (res) {
    const g = this.S.g;
    res.deaths = [];
    if (res.id) {
      if (g.roles[res.id] === "idiot" && !g.idiots[res.id]) {
        g.idiots[res.id] = true;
        res.idiot = true;
        res.role = "idiot";
      } else {
        this.kill(res.id, "vote", res.deaths);
        const v = g.voteLog[g.voteLog.length - 1];
        if (v && v.day === g.day) { v.out = res.id; v.wolf = this.isW(res.id); }
      }
    }
    this.scoreGuesses("vote", res.deaths);
    this.startStep("verdict", { res });
  };

  /* ---------- Un seul téléphone qui passe de main en main ----------
     plan[joueur] = { étape: choix } : la nuit est jouée d'un coup. */
  P.playNight = function (plan) {
    const S = this.S;
    let guard = 0;
    while (S.phase === "night" && guard++ < 200) {
      const step = S.g.step;
      if (step.sub === "act") {
        for (const id of this.actors(step)) {
          const c = (plan[id] || {})[step.t];
          if (c === undefined || step.done[id]) continue;
          if (step.t === "witch") this.onWitch(id, c); else this.onPick(id, c);
        }
      }
      this.advanceSub();
    }
  };
  // Vote à main levée : la table indique qui est éliminé
  P.tableVote = function (id) {
    const g = this.S.g;
    if (!g || !g.step || g.step.t !== "vote" || (id && !g.alive[id])) return;
    g.voteLog.push({ day: g.day, votes: {}, count: {}, order: [], second: false, secret: false, out: null });
    g.raven = null; g.marks = []; g.mute = null;
    this.verdict(id ? { id, count: {} } : { none: true, count: {} });
  };

  /* ---------- Victoire ---------- */
  P.checkWin = function () {
    const g = this.S.g;
    const alive = this.alive();
    if (g.angelWin) return "angel";
    if (!alive.length) return "nobody";
    const piper = this.aliveWith("piper")[0];
    if (piper && alive.every((id) => id === piper || g.charmed[id])) return "piper";
    const lovers = g.lovers;
    if (lovers && alive.length === 2 && lovers.every((id) => g.alive[id])) {
      const t0 = this.isW(lovers[0]), t1 = this.isW(lovers[1]);
      if (t0 !== t1 || g.roles[lovers[0]] === "lonewolf" || g.roles[lovers[1]] === "lonewolf") return "lovers";
    }
    const wolves = this.wolvesAlive();
    if (!wolves.length) return "village";
    if (alive.length === 1 && g.roles[alive[0]] === "lonewolf") return "lonewolf";
    // les loups gagnent dès qu'ils sont au moins aussi nombreux que les autres (ex. 2 loups contre 1 villageois) :
    // le village ne peut plus les éliminer au vote. Le loup solitaire, lui, doit rester le seul survivant.
    const lone = wolves.some((id) => g.roles[id] === "lonewolf");
    if (!lone && wolves.length >= alive.length - wolves.length) return "wolves";
    return null;
  };

  P.endGame = function (w) {
    const S = this.S, g = S.g;
    S.phase = "end";
    g.winner = w;
    // un ange qui n'est pas parti le premier joue ensuite avec le village
    const team = (id) => g.roles[id] === "angel" ? "village" : this.info(g.roles[id]).team;
    if (w === "village") g.winners = g.seat.filter((id) => team(id) === "village");
    else if (w === "wolves") g.winners = g.seat.filter((id) => this.isW(id) && g.roles[id] !== "lonewolf");
    else if (w === "angel") g.winners = [g.angelWin];
    else if (w === "piper") g.winners = this.aliveWith("piper");
    else if (w === "lonewolf") g.winners = g.seat.filter((id) => g.roles[id] === "lonewolf");
    else if (w === "lovers") g.winners = g.lovers.slice();
    else g.winners = [];
    g.best = this.highlights();
    g.step = { t: "end", sub: "end", id: ++g.stepSeq, ends: null, data: {}, done: {} };
    this.cue("win", { w });
    this.buzz(g.seat, "win");
    this.bump();
  };

  // Moments forts : meilleur mensonge, vote décisif, protection réussie
  P.highlights = function () {
    const g = this.S.g, out = [];
    const deadOn = {};
    g.allDeaths.forEach((d) => (deadOn[d.id] = d.day));
    const against = (id) => g.voteLog.reduce((n, v) => n + Object.values(v.votes).filter((x) => x === id).length, 0);
    const liars = g.seat.filter((id) => this.isW(id)).map((id) => ({ id, days: id in deadOn ? deadOn[id] : g.day + 1, n: against(id) }))
      .sort((a, b) => b.days - a.days || a.n - b.n);
    if (liars[0] && g.voteLog.length && liars[0].days > 0) out.push({ k: "liar", p: liars[0].id, n: liars[0].n });
    const hit = g.voteLog.filter((v) => v.out && v.wolf).slice(-1)[0];
    if (hit) { const last = hit.order.filter((id) => hit.votes[id] === hit.out).slice(-1)[0]; if (last) out.push({ k: "vote", p: last, q: hit.out }); }
    const save = g.saves.slice(-1)[0];
    if (save && save.by) out.push({ k: "save", p: save.by, q: save.p, n: save.n });
    const seer = g.seat.map((id) => ({ id, k: (g.know[id] || []).find((x) => x.k === "seer" && (isWolf(x.r) || this.info(x.r).team === "wolves")) })).find((x) => x.k);
    if (seer) out.push({ k: "eye", p: seer.id, q: seer.k.p, n: seer.k.n });
    return out;
  };

  // Changement de téléphone hôte : les horaires sont recalés sur la nouvelle horloge
  P.rebase = function (delta) {
    const S = this.S, g = S.g;
    if (S.cue) S.cue.at += delta;
    S.chat.forEach((m) => (m.t += delta));
    S.players.forEach((p) => { if (p.offAt != null) p.offAt += delta; });
    S.hist = [];
    if (!g || !g.step) return;
    if (g.paused) g.paused += delta;
    const st = g.step, now = this.now();
    if (st.ends != null) st.ends = Math.max(st.ends + delta, now + 15000);
    if (st.actAt) st.actAt = now;
    if (st.data.turnEnds) st.data.turnEnds = now + st.data.turnMs;
    if (g.spy.on) g.spy = { on: false };
  };

  /* =============================================================
     Vues envoyées aux joueurs
     ============================================================= */
  P.chatFor = function (pid) {
    return this.S.chat.filter((m) => this.canSee(pid, m.c)).slice(-80);
  };

  P.pub = function () {
    const S = this.S, g = S.g, st = S.settings;
    const now = this.now();
    const out = {
      v: S.v, code: S.code, hostId: S.hostId, phase: S.phase, now,
      settings: Object.assign({}, st), term: S.term, split: S.split,
      players: S.players.map((p) => ({ id: p.id, name: p.name, av: p.av, col: p.col, on: p.on, away: !p.on && this.away(p.id) })),
      chat: S.chat.filter((m) => m.c === "all").slice(-80),
      cue: S.cue
    };
    if (!g) return out;
    const end = S.phase === "end";
    const showRole = (id) => end || (st.reveal && !g.alive[id]);
    out.g = {
      n: g.n, day: g.day, seat: g.seat,
      alive: g.alive, mayor: g.mayor, idiots: g.idiots,
      roles: {}, paused: !!g.paused,
      lovers: end ? g.lovers : null,
      winner: g.winner, winners: g.winners,
      ready: S.phase === "deal" ? Object.keys(g.ready).length : 0,
      deadCauses: {}, event: g.event, jobs: g.jobs, jobUsed: g.jobUsed, bread: g.bread, defend: g.defend, smith: g.smith,
      // carte des votes ; un vote secret n'est dévoilé qu'à la fin
      voteLog: g.voteLog.slice(-12).map((v) => ({ day: v.day, second: v.second, secret: v.secret, out: v.out, count: v.count, votes: v.secret && !end ? null : v.votes }))
    };
    g.seat.forEach((id) => { if (showRole(id)) out.g.roles[id] = g.roles[id]; });
    g.allDeaths.forEach((d) => { out.g.deadCauses[d.id] = end || st.reveal ? d.cause : "dead"; });
    if (end) { out.g.log = g.log; out.g.best = g.best; out.g.bets = g.bets; out.g.ghost = g.ghost; out.g.origin = g.origin; }
    const step = g.step;
    if (step) {
      const ps = { t: step.t, sub: step.sub, id: step.id, ends: step.ends };
      if (step.t === "fake") { ps.t = step.data.role; } // personne ne doit savoir que le rôle est mort
      // La nuit, on ne publie pas le nombre d'acteurs : cela trahirait les rôles morts
      if (!NIGHT_STEPS.has(step.t) && step.t !== "fake") {
        const acts = this.actors(step);
        ps.total = acts.length;
        ps.done = acts.filter((id) => step.done[id]).length;
      }
      const d = step.data;
      if (step.t === "dawn") { ps.deaths = d.deaths.map((x) => ({ id: x.id, cause: st.reveal ? x.cause : "dead", role: st.reveal ? x.role : null })); ps.raven = d.raven; ps.bear = d.bear; ps.event = d.event; ps.marks = d.marks; ps.mute = d.mute; }
      if (step.t === "vote" || step.t === "mayor") {
        ps.secret = step.t === "vote" && this.secretVote();
        ps.votes = ps.secret ? {} : d.votes;
        ps.voted = Object.keys(d.votes);
        if (step.t === "vote") {
          ps.extra = this.extraVotes(); ps.only = d.only || null; ps.second = !!d.second; ps.mute = g.mute;
          ps.w = {}; this.alive().forEach((id) => { const w = this.weight(id, true); if (w > 1) ps.w[id] = w; });
        }
      }
      if (step.t === "mayor" && step.sub === "end") ps.elected = d.elected;
      if (step.t === "discuss") {
        ps.ready = Object.keys(d.ready).filter((k) => d.ready[k]);
        ps.floor = d.floor || null;
        if (d.turns && d.turnEnds) { ps.turn = d.turns[d.turn]; ps.next = d.turns[d.turn + 1] || null; ps.turnEnds = d.turnEnds; }
      }
      if (step.t === "defense") ps.tied = d.tied;
      if (step.t === "tiebreak") { ps.tied = d.tied; ps.count = d.count; }
      if (step.t === "verdict") {
        const r = d.res;
        ps.res = { id: r.id || null, none: !!r.none, feast: !!r.feast, tie: r.tie || null, idiot: !!r.idiot, byMayor: !!r.byMayor, count: r.count,
          deaths: r.deaths.map((x) => ({ id: x.id, cause: st.reveal ? x.cause : "dead", role: st.reveal ? x.role : null })) };
      }
      if (step.t === "hunter" || step.t === "successor") {
        ps.pid = d.pid;
        if (step.sub === "end") {
          ps.target = d.target || null;
          ps.choice = d.choice || null;
          ps.deaths = (d.deaths || []).map((x) => ({ id: x.id, cause: st.reveal ? x.cause : "dead", role: st.reveal ? x.role : null }));
        }
      }
      out.g.step = ps;
    }
    return out;
  };

  P.priv = function (pid) {
    const S = this.S, g = S.g;
    const out = { chat: [], toast: S.toasts[pid] || null };
    if (!g) return out;
    out.chat = this.chatFor(pid).filter((m) => m.c !== "all").slice(-30);
    out.chan = this.chatChannelFor(pid);
    out.buzz = g.buzz[pid] || null;
    if (pid === S.hostId || pid === S.settings.narrator) {
      const st = g.step;
      out.boss = { undo: (S.hist || []).length > 0, warn: !!(st && st.warned && this.missing().length), hands: st && st.t === "discuss" ? Object.keys(st.data.hands).sort((a, b) => st.data.hands[a] - st.data.hands[b]) : [] };
    }
    if (pid === S.settings.narrator) {
      out.narr = {
        roles: g.roles, acts: g.acts, lovers: g.lovers, guardLast: g.guardLast,
        potions: g.potions, elderLife: g.elderLife, foxPower: g.foxPower, raven: g.raven,
        spy: g.spy.on, girlCaught: g.girlCaught, know: g.know, queue: g.queue.map((q) => q.t === "fake" ? q.data.role : q.t),
        log: g.log.slice(-40), nlog: g.nlog.slice(-80), charmed: g.charmed, model: g.model, origin: g.origin, marks: g.marks, mute: g.mute, missing: this.missing(), done: g.step ? g.step.done : {}
      };
      return out;
    }
    if (!(pid in g.roles)) { out.spectator = true; return out; }
    const role = g.roles[pid];
    out.role = role;
    out.know = g.know[pid];
    out.ready = !!g.ready[pid];
    if (this.isW(pid)) out.pack = g.seat.filter((id) => this.isW(id));
    if (g.model[pid]) out.model = g.model[pid];
    if (role === "sister" || role === "brother") out.kin = g.n > 0 ? this.holders(role) : null;
    if (g.charmed[pid] || role === "piper") out.charmed = g.seat.filter((id) => g.charmed[id]);
    if (role === "guard") out.guardLast = g.guardLast;
    if (!g.alive[pid]) out.ghost = { bet: g.bets[pid] || null, guess: g.guess[pid] || null, board: Object.keys(g.ghost).map((id) => ({ id, n: g.ghost[id] })).sort((a, b) => b.n - a.n) };
    if (g.lovers && g.lovers.includes(pid)) out.lover = g.lovers.find((x) => x !== pid);
    if (role === "witch") out.potions = g.potions;
    if (role === "elder") out.elderLife = g.elderLife;
    if (role === "fox") out.foxPower = g.foxPower;
    if (role === "girl") out.caught = g.girlCaught;
    const step = g.step;
    if (step && step.t === "vote" && step.data.votes[pid]) out.myVote = step.data.votes[pid];
    if (step && step.t === "discuss" && step.data.hands[pid]) out.hand = true;
    if (step && SECRET.includes(step.t) && g.alive[pid]) out.secret = { done: !!step.done[pid] };
    if (step && step.sub === "act" && step.t !== "fake") {
      const acts = this.actors(step);
      if (acts.includes(pid) && !["deal", "discuss", "vote", "mayor"].concat(MEET).includes(step.t)) {
        const act = { t: step.t, opts: this.options(pid), done: !!step.done[pid] };
        if (step.t === "cupid") act.cur = g.acts.cupid || [];
        if (step.t === "wolves") act.votes = g.acts.wolfVotes;
        if (step.t === "witch") { act.victim = g.acts.victim || null; act.heal = g.potions.heal || g.acts.save; act.poison = g.potions.poison || !!g.acts.poison; act.saved = !!g.acts.save; act.killed = g.acts.poison || null; }
        if (step.t === "guard") act.last = g.guardLast;
        if (step.t === "piper") act.need = Math.min(2, act.opts.length);
        if (this.custom(step.t)) { act.power = this.custom(step.t).night; if (act.power === "shield") act.last = g.shieldLast[pid] || null; }
        if (["hunter", "successor", "tiebreak"].includes(step.t)) act.cur = step.data.choice || null;
        if (step.t === "lonewolf" || step.t === "raven") act.cur = step.t === "raven" ? g.raven : g.acts.lone || null;
        out.act = act;
      }
      if (step.t === "wolves" && role === "girl" && g.alive[pid] && !g.girlCaught) {
        out.spy = { on: g.spy.on, see: g.spy.on ? Object.values(g.acts.wolfVotes).filter(Boolean) : [] };
      }
    }
    return out;
  };

  const api = { Engine, ROLES, ROLE_ORDER, NIGHT_ORDER, autoRoles, newState, defaultSettings, isWolf, MIN_PLAYERS, MAX_PLAYERS, MAX_LOBBY, MEET, SECRET, CUSTOM_IDS, CUSTOM_NIGHT, CUSTOM_PASSIVE, JOBS, EVENTS, AGES, STORIES, TEXT_KEYS };
  root.LG = Object.assign(root.LG || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
