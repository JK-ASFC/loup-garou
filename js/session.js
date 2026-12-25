/* =============================================================
   Loup Garou — session de jeu (hôte ou joueur)
   Hôte  : fait tourner le moteur, diffuse l'état signé sur "lg-CODE"
   Joueur: écoute "lg-CODE", envoie ses actions chiffrées sur "lg-CODE-up"

   Sécurité (voir SECURITE.md) :
   • chaque message de l'hôte est signé (ECDSA) ; la clé de l'hôte est
     épinglée à la première connexion, ou vérifiée par l'empreinte du lien ;
   • les actions des joueurs sont chiffrées, sans identifiant en clair et
     de taille fixe ; des messages-leurres sont envoyés la nuit ;
   • les infos privées sont envoyées à tous en même temps, à taille égale :
     impossible de deviner qui vient d'agir ou d'être appelé ;
   • si l'hôte disparaît, un joueur reprend la partie : l'état est diffusé
     dans un coffre chiffré dont la clé est partagée entre les joueurs, et
     l'hôte signe à l'avance la liste de ceux qui peuvent lui succéder.
   ============================================================= */
(function () {
  "use strict";
  const Net = window.LGNet;
  const HOST_KEY = "lg.host";
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const PID_RE = /^[0-9a-f]{18}$/;
  const BURSTS = ["🐺", "😱", "😂", "🔥", "❤️", "👏", "🤔", "💀", "🌕", "🙏"];
  const ACT_SIZE = 768; // taille fixe des actions chiffrées
  const HEIRS = 8;             // successeurs possibles de l'hôte
  const SILENCE = 8000;        // sans nouvelle de l'hôte : on accepte un successeur
  const TAKEOVER = 20000;      // le premier successeur reprend la partie

  const newCode = () => {
    const r = new Uint32Array(4);
    crypto.getRandomValues(r);
    return Array.from(r, (x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let rt = null;
  const realtime = () => rt || (rt = new Net.Realtime());

  function Session(me, handlers) {
    this.me = me;              // { id, name, av, col }
    this.h = handlers;         // { update(pub, priv), fx(f), status(s) }
    this.pub = null;
    this.priv = null;
    this.offset = 0;           // horloge hôte - horloge locale
    this.lastSync = 0;
    this.queue = [];
    this.host = null;          // moteur si on est l'hôte
    this.gen = 0;              // change quand on passe d'hôte à joueur, ou l'inverse
    this.term = 0;
    this.certs = [];
    this.vaults = {};
    this.shares = {};
  }
  const P = Session.prototype;

  P.now = function () { return Date.now() + this.offset; };

  /* ================= HÔTE ================= */
  // fixed : code imposé (soirée LEONE), pour que tout le monde connaisse le lien à l'avance
  P.createGame = async function (fixed) {
    let code = fixed;
    if (fixed) return this.startHost(window.LG.newState(code, this.me));
    for (let i = 0; i < 6; i++) {
      code = newCode();
      if (!(await this.codeInUse(code))) break;
    }
    const state = window.LG.newState(code, this.me);
    return this.startHost(state);
  };

  // Vérifie qu'aucun hôte n'utilise déjà ce code
  P.codeInUse = function (code) {
    const RT = realtime();
    return new Promise((resolve) => {
      let done = false;
      const ch = RT.channel("lg-" + code, {
        presenceKey: "probe-" + Math.random().toString(36).slice(2),
        onMsg: () => {},
        onPresence: (p) => {
          if (done) return;
          const busy = Object.values(p).some((metas) => metas.some((m) => m.host && m.pid !== this.me.id));
          if (busy) { done = true; ch.leave(); resolve(true); }
        }
      });
      setTimeout(() => { if (!done) { done = true; ch.leave(); resolve(false); } }, 1500);
    });
  };

  P.resumeHost = function (code) {
    try {
      const saved = JSON.parse(localStorage.getItem(HOST_KEY) || "null");
      if (saved && saved.state && saved.state.code === code && saved.state.hostId === this.me.id) return this.startHost(saved.state);
    } catch (e) { /* ignore */ }
    return null;
  };
  // Un autre téléphone tient-il déjà cette partie (il l'a reprise pendant notre absence) ?
  P.takenOver = async function (code) {
    if (!(await this.codeInUse(code))) return false;
    try { localStorage.removeItem(HOST_KEY); } catch (e) { /* ignore */ }
    return true;
  };
  P.canResume = function (code) {
    try { const s = JSON.parse(localStorage.getItem(HOST_KEY) || "null"); return !!(s && s.state && s.state.code === code && s.state.hostId === this.me.id); } catch (e) { return false; }
  };

  P.startHost = async function (state) {
    const RT = realtime();
    const E = new window.LG.Engine(state);
    this.host = E;
    this.code = state.code;
    const k = await Net.keys();
    const s = await Net.hostSigner();
    this.gen++;
    const gen = this.gen;
    this.offset = 0;
    this.hostPub = k.pub;
    this.signPub = s.pub;
    this.fp = await Net.fingerprint(s.pub);
    E.join(Object.assign({}, this.me, { pk: k.pub, sk: s.pub }));
    this.term = state.term = state.term || 1;
    this.vault = null;
    this.sentVault = "";
    this.lastVault = 0;
    this.cert = null;
    this.sentPriv = {};
    this.lastFull = 0;
    this.lastFullPriv = 0;
    this.fxRate = {};
    this.seen = new Map();
    this.keyCache = {};
    this.rate = { t: 0, n: 0 };
    this.joins = [];

    this.main = RT.channel("lg-" + state.code, {
      presenceKey: this.me.id, meta: { pid: this.me.id, host: true },
      onMsg: (ev, m) => this.onRival(ev, m),
      onPresence: (p) => {
        const on = new Set(Object.keys(p));
        E.S.players.forEach((pl) => E.setOnline(pl.id, pl.id === this.me.id || on.has(pl.id)));
        this.dirty();
      },
      onJoin: () => this.flush(true)
    });
    this.up = RT.channel("lg-" + state.code + "-up", {
      presenceKey: "", onMsg: (ev, m) => this.onUp(ev, m)
    });
    RT.on("status", (st) => { if (this.gen === gen && this.h.status) this.h.status(st ? "ok" : "off"); });
    this.timer = setInterval(() => {
      if (this.handing) return;
      if (E.tick()) this.dirty();
      if (Date.now() - this.lastFull > 4000) this.flush(Date.now() - this.lastFullPriv > 9000);
    }, 250);
    this.dirty();
    return state.code;
  };

  // Limite globale : au-delà de 80 messages/s, on ignore (inondation)
  P.overLimit = function () {
    const t = Math.floor(Date.now() / 1000);
    if (this.rate.t !== t) this.rate = { t, n: 0 };
    return ++this.rate.n > 80;
  };

  P.keyFor = async function (p) {
    if (!p.pk) return null;
    if (!this.keyCache[p.id]) this.keyCache[p.id] = await Net.shared(p.pk);
    return this.keyCache[p.id];
  };

  P.onUp = async function (ev, m) {
    const E = this.host;
    if (!E || !m || typeof m !== "object" || this.overLimit()) return;
    try {
      if (ev === "hello") {
        if (!PID_RE.test(m.pid || "") || !Net.validPub(m.pk) || (m.sk && !Net.validPub(m.sk))) return;
        if (!E.player(m.pid)) {
          // au plus 25 nouveaux joueurs toutes les 10 s (anti-inondation)
          const now = Date.now();
          this.joins = this.joins.filter((x) => now - x < 10000);
          if (this.joins.length >= 25) return;
          this.joins.push(now);
        }
        const ok = E.join({ id: m.pid, name: m.name, av: m.av, col: m.col, pk: m.pk, sk: m.sk || null });
        if (!ok) return;
        delete this.sentPriv[m.pid];
        this.dirty();
      } else if (ev === "act") {
        // pas d'identifiant en clair : on retrouve l'auteur grâce à sa clé
        if (!m.e || typeof m.e.i !== "string" || typeof m.e.c !== "string" || m.e.c.length > 8000) return;
        let who = null, a = null;
        for (const p of E.S.players) {
          if (p.id === this.me.id) continue;
          const x = await Net.tryOpen(await this.keyFor(p), m.e);
          if (x && x.pid === p.id) { who = p; a = x; break; }
        }
        if (!who || !a) return;
        if (a.t === "noop") return; // leurre
        if (!a.ts || Math.abs(Date.now() - a.ts) > 120000 || typeof a.n !== "string") return;
        if (this.seen.has(a.n)) return; // rejeu
        this.seen.set(a.n, Date.now());
        if (this.seen.size > 3000) for (const [n, ts] of this.seen) { if (Date.now() - ts > 130000) this.seen.delete(n); }
        delete a._; delete a.pid;
        E.handle(who.id, a);
        this.dirty();
      } else if (ev === "fx") {
        const t = Date.now();
        if (!PID_RE.test(m.pid || "") || !E.player(m.pid) || !BURSTS.includes(m.e)) return;
        if (t - (this.fxRate[m.pid] || 0) < 350) return;
        if (E.S.phase === "night" && E.S.g && E.S.g.alive[m.pid]) return; // la nuit, les vivants dorment
        this.fxRate[m.pid] = t;
        const f = { pid: m.pid, e: m.e };
        const d = JSON.stringify(f);
        this.main.send("fx", { d, s: await Net.sign(d) });
        this.h.fx && this.h.fx(f);
      }
    } catch (e) { /* message illisible : ignoré */ }
  };

  // Planifie une diffusion (regroupe les changements rapprochés)
  P.dirty = function () {
    if (this.flushT) return;
    const wait = Math.max(80, 250 - (Date.now() - (this.lastFlush || 0)));
    this.flushT = setTimeout(() => { this.flushT = null; this.flush(false); }, wait);
  };

  P.flush = async function (fullPriv) {
    const E = this.host;
    if (!E || this.handing) return;
    this.lastFlush = Date.now();
    const pub = E.pub();
    pub.hk = this.hostPub;
    pub.hs = this.signPub;
    await this.prepareVault();
    pub.certs = (E.S.certs || []).concat(this.cert || []);
    const myPriv = E.priv(this.me.id);
    const narr = E.S.settings.narrator;
    // Vues privées : si l'une change, on les renvoie TOUTES, à taille égale
    const views = {}, strs = {};
    let changed = !!fullPriv;
    for (const p of E.S.players) {
      if (p.id === this.me.id || !p.pk) continue;
      views[p.id] = E.priv(p.id);
      if (this.vault) views[p.id].share = this.vault.shares[p.id];
      strs[p.id] = JSON.stringify(views[p.id]);
      if (this.sentPriv[p.id] !== strs[p.id]) changed = true;
    }
    let privs = null;
    if (changed) {
      privs = {};
      let size = 0;
      Object.keys(strs).forEach((id) => { if (id !== narr) size = Math.max(size, strs[id].length); });
      for (const id of Object.keys(views)) {
        try {
          const key = await this.keyFor(E.player(id));
          privs[id] = await Net.seal(key, Net.pad(views[id], id === narr ? 0 : size));
          this.sentPriv[id] = strs[id];
        } catch (e) { /* ignore */ }
      }
      this.lastFullPriv = Date.now();
    }
    this.lastFull = Date.now();
    if (this.main) {
      const d = JSON.stringify(privs ? { pub, priv: privs } : { pub });
      try { this.main.send("sync", { d, s: await Net.sign(d) }); } catch (e) { /* ignore */ }
    }
    if (this.host !== E) return;
    this.apply(pub, myPriv);
    this.sendVault(false);
    // sauvegarde pour reprendre la partie si la page est rechargée
    try { localStorage.setItem(HOST_KEY, JSON.stringify({ state: E.S, at: Date.now() })); } catch (e) { /* ignore */ }
  };

  /* ================= SUCCESSION DE L'HÔTE ================= */
  const xy = (k) => ({ x: k.x, y: k.y });
  const jwk = (k) => ({ kty: "EC", crv: "P-256", x: k.x, y: k.y });

  // Liste signée des successeurs, et clé du coffre partagée entre les joueurs
  P.prepareVault = async function () {
    const S = this.host.S, narr = S.settings.narrator;
    const others = S.players.filter((p) => p.id !== this.me.id && p.pk);
    const rank = (p) => (p.id === narr ? 0 : p.on ? 1 : 2);
    const heirs = others.filter((p) => p.sk).sort((a, b) => rank(a) - rank(b) || a.at - b.at).slice(0, HEIRS);
    const d = JSON.stringify({ code: S.code, term: S.term, heirs: heirs.map((p) => ({ id: p.id, s: xy(p.sk), k: xy(p.pk) })) });
    if (!this.cert || this.cert.d !== d) this.cert = { hs: xy(this.signPub), d, s: await Net.sign(d) };
    const roster = others.map((p) => p.id).join() + "|" + narr;
    if (!this.vault || this.vault.roster !== roster) {
      const raw = Net.newRawKey(), n = others.length;
      const e = S.term + "." + Date.now().toString(36);
      const t = n < 2 ? 1 : Math.max(2, Math.ceil(n / 3));
      const parts = n ? Net.splitKey(raw, n, t) : [];
      const shares = {};
      // le narrateur voit déjà tous les rôles : il reçoit la clé entière
      others.forEach((p, i) => { shares[p.id] = p.id === narr ? { e, k: Net.b64(raw) } : Object.assign({ e, t }, parts[i]); });
      this.vault = { e, raw, key: await Net.vaultKey(raw), shares, roster };
      this.sentVault = "";
    }
  };
  P.sendVault = async function (now) {
    const E = this.host, v = this.vault;
    if (!E || !v || !this.main || !this.main.joined) return;
    const age = Date.now() - this.lastVault;
    if (!now && (age < 5000 || (this.sentVault === v.e + E.S.v && age < 20000))) return;
    this.lastVault = Date.now();
    this.sentVault = v.e + E.S.v;
    const state = Object.assign({}, E.S, { hist: [], chat: E.S.chat.slice(-30), certs: [] });
    const len = JSON.stringify(state).length;
    const d = JSON.stringify({ e: v.e, box: await Net.seal(v.key, Net.pad(state, Math.ceil(len / 2048) * 2048)) });
    this.main.send("vault", { d, s: await Net.sign(d) });
  };

  // Hôte : un autre téléphone a repris la partie pendant notre absence
  P.onRival = async function (ev, m) {
    const E = this.host;
    if (!E || !m || typeof m.d !== "string") return;
    if (ev === "claim") { if (!this.handing) this.flush(true); return; } // on est toujours là
    if (ev !== "sync" || m.d.length > 900000) return;
    let pub; try { pub = JSON.parse(m.d).pub; } catch (e) { return; }
    if (!pub || pub.code !== this.code || !Net.validPub(pub.hs) || pub.hs.x === this.signPub.x) return;
    if (!(pub.term > E.S.term || (pub.term === E.S.term && pub.hs.x < this.signPub.x))) return;
    if (!E.S.players.some((p) => p.sk && p.sk.x === pub.hs.x && p.sk.y === pub.hs.y)) return;
    if (!(await Net.verify(pub.hs, m.d, m.s)) || this.host !== E) return;
    this.demote(pub);
  };
  P.demote = function (pub) {
    clearInterval(this.timer); clearTimeout(this.flushT); this.flushT = null;
    this.main.leave(); this.up.leave();
    this.host = null; this.handing = false; this.vault = null;
    try { localStorage.removeItem(HOST_KEY); } catch (e) { /* ignore */ }
    this.savePin(pub.hs, pub.term);
    this.lastSync = 0;
    this.priv = null;
    this.h.moved && this.h.moved(pub.hostId);
    if (this.demotedLeave) return this.leave();
    this.joinGame(this.code, null);
  };

  // Hôte : confier la partie à un autre joueur
  P.canHost = function (id) { const p = this.host && this.host.player(id); return !!(p && p.on && p.sk && p.pk && id !== this.me.id); };
  P.giveHost = async function (id) {
    if (!this.canHost(id) || !this.vault) return false;
    const E = this.host;
    await this.flush(true);
    await this.sendVault(true);
    this.handing = true;
    const key = await this.keyFor(E.player(id));
    const d = JSON.stringify({ code: this.code, pid: id, term: E.S.term + 1, box: await Net.seal(key, { e: this.vault.e, k: Net.b64(this.vault.raw) }) });
    this.main.send("handover", { d, s: await Net.sign(d) });
    for (let i = 0; i < 24 && this.host === E; i++) await sleep(250);
    if (this.host !== E) return true;
    this.handing = false; // l'autre téléphone n'a pas répondu : on garde la partie
    this.flush(true);
    return false;
  };
  P.firstHeir = function () {
    if (!this.host) return null;
    const S = this.host.S, ok = S.players.filter((p) => this.canHost(p.id));
    return (ok.find((p) => p.id === S.settings.narrator) || ok[0] || {}).id || null;
  };

  // Joueur : l'hôte ne répond plus depuis combien de temps (hors panne de notre propre réseau) ?
  P.silence = function () { return Math.min(Date.now() - (this.lastSync || 0), Date.now() - (this.openAt || Date.now())); };
  P.myHeirRank = function () {
    const here = new Set(Object.keys(this.main.presence || {}));
    const hostId = this.pub && this.pub.hostId;
    const l = (this.heirs || []).filter((h) => h.id === this.me.id || (here.has(h.id) && h.id !== hostId));
    return l.findIndex((h) => h.id === this.me.id);
  };
  P.canTakeOver = function () { return !this.host && !this.tv && !!this.pub && this.silence() > SILENCE + 2000 && this.myHeirRank() >= 0; };
  P.takeOver = async function () {
    if (this.claiming || !this.canTakeOver()) return false;
    this.claiming = true;
    this.parts = {};
    try {
      const me = await Net.hostSigner();
      if (!me) return false;
      for (let i = 0; i < 5; i++) {
        if (await this.openVault()) return true;
        if (this.silence() < SILENCE) return false; // l'hôte est revenu
        const d = JSON.stringify({ code: this.code, pid: this.me.id, at: Date.now() });
        this.main.send("claim", { d, s: await Net.sign(d) });
        await sleep(2500);
      }
      return await this.openVault();
    } finally { this.claiming = false; }
  };
  // Réunit les morceaux de clé reçus et ouvre le coffre le plus récent
  P.openVault = async function (whole) {
    const epochs = Object.keys(this.vaults).sort((a, b) => this.vaults[b].at - this.vaults[a].at);
    for (const e of epochs) {
      const mine = this.shares[e];
      let raw = null;
      if (whole && whole.e === e) raw = Net.unb64(whole.k);
      else if (mine && mine.k) raw = Net.unb64(mine.k);
      else if (mine && mine.t) {
        const got = {};
        [mine].concat((this.parts || {})[e] || []).forEach((p) => { if (Number.isInteger(p.x) && p.x > 0 && p.x < 256) got[p.x] = p; });
        const l = Object.values(got);
        if (l.length >= mine.t) raw = Net.joinKey(l.slice(0, mine.t));
      }
      if (!raw) continue;
      let state = null;
      try { state = await Net.open(await Net.vaultKey(raw), this.vaults[e].box); } catch (err) { continue; }
      if (!state || state.code !== this.code) continue;
      delete state._;
      await this.becomeHost(state);
      return true;
    }
    return false;
  };
  P.becomeHost = async function (state) {
    if (this.host) return;
    clearInterval(this.watch); clearTimeout(this.decoyT);
    this.main.leave();
    state.hostId = this.me.id;
    state.term = Math.max(this.term, state.term || 1) + 1;
    state.v = Math.max(state.v, this.pub ? this.pub.v : 0) + 50;
    state.certs = this.certs.slice(-6);
    const E = new window.LG.Engine(state);
    E.rebase(-this.offset);
    E.sysChat("newhost", { n: this.me.name });
    this.vaults = {}; this.shares = {}; this.queue = [];
    await this.startHost(state);
    this.h.moved && this.h.moved(this.me.id);
  };
  // Un successeur annoncé demande notre morceau de clé
  P.onClaim = async function (m) {
    if (this.silence() < SILENCE) return;
    const d = JSON.parse(m.d);
    const h = (this.heirs || []).find((x) => x.id === d.pid);
    if (!h || d.code !== this.code || !(await Net.verify(jwk(h.s), m.d, m.s))) return;
    const key = await Net.shared(jwk(h.k));
    this.main.send("part", { to: d.pid, pk: this.myPub, e: await Net.seal(key, { parts: this.shares }) });
  };
  P.onPart = async function (m) {
    if (!this.claiming || m.to !== this.me.id || !this.pub) return;
    if (!Net.validPub(m.pk)) return;
    const x = await Net.tryOpen(await Net.shared(jwk(m.pk)), m.e);
    if (!x || !x.parts) return;
    Object.keys(x.parts).forEach((e) => { (this.parts[e] = this.parts[e] || []).push(x.parts[e]); });
  };
  // La clé « hs » descend-elle de l'hôte d'origine par une suite de listes signées ?
  P.trusted = async function (hs, certs) {
    if (!Array.isArray(certs)) return false;
    const ok = new Set();
    if (this.pin) ok.add(this.pin.x + this.pin.y);
    for (const c of certs.slice(-8)) {
      if (!c || !c.hs || typeof c.d !== "string" || c.d.length > 9000) continue;
      const k = jwk(c.hs);
      if (!Net.validPub(k)) continue;
      const root = !this.pin && this.expectFp && (await Net.fingerprint(k)) === this.expectFp;
      if (!root && !ok.has(k.x + k.y)) continue;
      if (!(await Net.verify(k, c.d, c.s))) continue;
      const l = JSON.parse(c.d);
      if (l.code !== this.code) continue;
      l.heirs.forEach((h) => ok.add(h.s.x + h.s.y));
    }
    return ok.has(hs.x + hs.y);
  };
  P.savePin = function (k, term) {
    this.pin = jwk(k);
    this.term = term || 1;
    try { sessionStorage.setItem("lg.pin." + this.code, JSON.stringify(Object.assign({ term: this.term }, this.pin))); } catch (e) { /* ignore */ }
  };

  /* ================= JOUEUR ================= */
  // opts.tv : écran commun, qui écoute sans jouer ni se présenter
  P.joinGame = async function (code, fp, opts) {
    if (typeof code !== "string" || code.replace(/[^A-Z]/g, "").length !== 4) throw new Error("Le code doit contenir 4 lettres");
    const RT = realtime();
    this.code = code;
    this.expectFp = fp || null;
    this.tv = !!(opts && opts.tv);
    this.stopped = false;
    const gen = ++this.gen;
    try { this.pin = JSON.parse(sessionStorage.getItem("lg.pin." + code) || "null"); if (this.pin) this.term = this.pin.term || 1; } catch (e) { this.pin = null; }
    const k = await Net.keys();
    this.myPub = k.pub;
    this.mySign = this.tv ? null : (await Net.hostSigner()).pub;
    this.openAt = Date.now();
    this.main = RT.channel("lg-" + code, {
      presenceKey: this.tv ? "tv-" + this.me.id : this.me.id, meta: this.tv ? null : { pid: this.me.id },
      onMsg: (ev, m) => this.onDown(ev, m),
      onJoin: () => { this.openAt = Date.now(); this.hello(); }
    });
    RT.on("status", (s) => { if (this.gen !== gen) return; this.h.status && this.h.status(s ? "ok" : "off"); });
    this.watch = setInterval(() => {
      const quiet = Date.now() - this.lastSync;
      if (this.main.joined && quiet > 3500 && (!this.lastHello || Date.now() - this.lastHello > 3000)) this.hello();
      const rank = this.main.joined && this.pub && this.silence() > TAKEOVER ? this.myHeirRank() : -1;
      if (rank >= 0 && this.silence() > TAKEOVER + rank * 7000) this.takeOver();
      if (this.gen === gen && this.h.status) this.h.status(!RT.open ? "off" : this.lastSync && quiet > 12000 ? "nohost" : "ok");
    }, 1000);
    if (!this.tv) this.decoys();
    // réponse de l'hôte attendue
    for (let i = 0; i < 20; i++) {
      await sleep(400);
      if (this.pub) return true;
    }
    return !!this.pub;
  };

  P.hello = function () {
    if (this.tv) return;
    this.lastHello = Date.now();
    Net.post("lg-" + this.code + "-up", "hello", { pid: this.me.id, name: this.me.name, av: this.me.av, col: this.me.col, pk: this.myPub, sk: this.mySign }).catch(() => {});
  };

  // Vérifie la signature de l'hôte (clé épinglée à la 1re connexion)
  P.verified = async function (m, pub) {
    if (!m || typeof m.d !== "string" || typeof m.s !== "string" || m.d.length > 900000) return false;
    const hs = pub && pub.hs;
    const key = hs || this.pin;
    if (!Net.validPub(key)) return false;
    const same = this.pin && key.x === this.pin.x && key.y === this.pin.y;
    if (!same) {
      if (!hs) return false;
      if (this.pin) {
        // autre hôte : accepté seulement si l'ancien se tait (ou l'a désigné) et l'avait nommé successeur
        if (this.silence() < SILENCE && this.handTo !== pub.hostId) return false;
        if (!(pub.term >= this.term) || !(await this.trusted(hs, pub.certs))) return false;
      } else if (this.expectFp && (await Net.fingerprint(key)) !== this.expectFp && !(await this.trusted(hs, pub.certs))) return false;
    }
    if (!(await Net.verify(key, m.d, m.s))) return false;
    if (!same) { this.savePin(key, pub.term); this.vaults = {}; this.shares = {}; this.handTo = null; }
    return true;
  };

  P.onDown = async function (ev, m) {
    let data;
    if (ev === "part") { try { await this.onPart(m); } catch (e) { /* illisible */ } return; }
    try { data = JSON.parse(m && m.d); } catch (e) { return; }
    if (!data || typeof data !== "object") return;
    if (ev === "claim") { if (!this.tv) try { await this.onClaim(m); } catch (e) { /* ignore */ } return; }
    if (ev === "vault") {
      if (this.tv || typeof data.e !== "string" || !data.box || !(await this.verified(m, null))) return;
      this.vaults[data.e] = { box: data.box, at: Date.now() };
      Object.keys(this.vaults).sort((a, b) => this.vaults[b].at - this.vaults[a].at).slice(2).forEach((e) => { delete this.vaults[e]; delete this.shares[e]; });
      return;
    }
    if (ev === "handover") {
      if (data.code !== this.code || !(await this.verified(m, null))) return;
      this.handTo = data.pid;
      if (data.pid !== this.me.id || this.tv) return;
      try {
        const whole = await Net.open(await Net.shared(this.hostKey), data.box);
        for (let i = 0; i < 12 && !(await this.openVault(whole)); i++) await sleep(250); // le coffre peut arriver juste après
      } catch (e) { /* ignore */ }
      return;
    }
    if (ev === "fx") {
      if (!this.pin || !(await this.verified(m, null))) return;
      if (data.pid !== this.me.id && BURSTS.includes(data.e)) this.h.fx && this.h.fx(data);
      return;
    }
    if (ev !== "sync" || !data.pub || data.pub.code !== this.code) return;
    if (!(await this.verified(m, data.pub)) || this.host) return;
    this.lastSync = Date.now();
    const pub = data.pub;
    if (Net.validPub(pub.hk)) this.hostKey = pub.hk;
    this.term = pub.term || 1;
    if (Array.isArray(pub.certs) && pub.certs.length) {
      this.certs = pub.certs;
      try { this.heirs = JSON.parse(pub.certs[pub.certs.length - 1].d).heirs; } catch (e) { /* ignore */ }
    }
    let priv = this.priv;
    const box = data.priv && data.priv[this.me.id];
    if (box) {
      try { priv = await Net.open(await Net.shared(this.hostKey), box); if (priv) { delete priv._; if (priv.share && priv.share.e) this.shares[priv.share.e] = priv.share; } } catch (e) { /* ignore */ }
    }
    // joueur inconnu de l'hôte (exclu ou hôte redémarré) : on se représente
    if (!pub.players.some((p) => p.id === this.me.id) && (!this.lastHello || Date.now() - this.lastHello > 2500)) this.hello();
    this.apply(pub, priv);
    this.drain();
  };

  P.apply = function (pub, priv) {
    if (pub.now) this.offset = pub.now - Date.now();
    if (this.pub && pub.v < this.pub.v && pub.code === this.pub.code && !(pub.term > this.pub.term)) return; // message en retard
    this.pub = pub;
    this.priv = priv || this.priv || {};
    this.h.update && this.h.update(this.pub, this.priv);
  };

  /* ================= ACTIONS ================= */
  let seq = 0;
  const nonce = () => { const r = new Uint32Array(2); crypto.getRandomValues(r); return r[0].toString(36) + r[1].toString(36) + (++seq); };
  P.act = function (a) {
    a = Object.assign({}, a, { n: nonce(), ts: Date.now() });
    if (this.host) {
      this.host.handle(this.me.id, a);
      this.dirty();
      return;
    }
    this.queue.push(a);
    this.drain();
  };
  P.drain = async function () {
    if (this.draining || !this.queue.length || !this.pub || !this.hostKey) return;
    this.draining = true;
    try {
      const key = await Net.shared(this.hostKey);
      if (!key) return;
      while (this.queue.length) {
        const a = Object.assign({}, this.queue[0], { pid: this.me.id });
        const e = await Net.seal(key, Net.pad(a, ACT_SIZE));
        let ok = false;
        for (let i = 0; i < 4 && !ok; i++) {
          try { await Net.post("lg-" + this.code + "-up", "act", { e }); ok = true; } catch (err) { await sleep(500 * (i + 1)); }
        }
        this.queue.shift();
      }
    } finally { this.draining = false; }
  };
  // La nuit, chaque joueur vivant envoie des messages-leurres indiscernables
  // des vraies actions : on ne peut pas deviner qui est réveillé.
  P.decoys = function () {
    const tick = () => {
      if (this.stopped) return;
      const p = this.pub, g = p && p.g;
      if (p && p.phase === "night" && g && g.alive && g.alive[this.me.id] && this.queue.length < 3) {
        this.queue.push({ t: "noop", n: nonce(), ts: Date.now() });
        this.drain();
      }
      this.decoyT = setTimeout(tick, 2500 + Math.random() * 4500);
    };
    this.decoyT = setTimeout(tick, 2000 + Math.random() * 3000);
  };
  P.burst = function (emoji) {
    if (!BURSTS.includes(emoji)) return;
    const f = { pid: this.me.id, e: emoji };
    if (this.host) { this.onUp("fx", f); return; }
    this.h.fx && this.h.fx(f);
    Net.post("lg-" + this.code + "-up", "fx", f).catch(() => {});
  };
  // Envoi d'un leurre immédiat (fausse action de nuit)
  P.decoy = function () { if (!this.host && this.queue.length < 3) { this.queue.push({ t: "noop", n: nonce(), ts: Date.now() }); this.drain(); } };
  // Lien d'invitation avec l'empreinte de la clé de l'hôte
  P.fingerprint = function () { return this.host ? this.fp : this.expectFp; };

  P.leave = function () {
    this.stopped = true;
    this.gen++;
    clearInterval(this.timer); clearInterval(this.watch); clearTimeout(this.decoyT);
    if (this.main) this.main.leave();
    if (this.up) this.up.leave();
    if (this.host) { try { localStorage.removeItem(HOST_KEY); } catch (e) { /* ignore */ } }
    try { sessionStorage.removeItem("lg.pin." + this.code); } catch (e) { /* ignore */ }
    this.host = null;
  };

  window.LGSession = Session;
})();
