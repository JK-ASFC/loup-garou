/* =============================================================
   Loup Garou — panneaux complémentaires de l'interface
   (table ronde, carte des votes, éliminés, métiers, carnet, aide,
   outils du narrateur, écran commun, réglages avancés)
   app.js fournit ses outils par l'objet x.
   ============================================================= */
(function () {
  "use strict";
  window.LGExtra = function (x) {
    const { t, esc, ui, me, pub, priv, G, player, pname, avatar, alive, inGame, isHost, isNarr, roleName, meta, art, LG } = x;
    const boss = () => priv().boss || {};
    const btn = (a, label, cls, more) => `<button class="btn ${cls || ""}" data-a="${a}" ${more || ""}>${label}</button>`;

    /* ---------- Table ronde ---------- */
    // Dispose les tuiles comme autour de la vraie table, « moi » en bas
    function table(ids, fn, cls) {
      const p = pub(), g = G();
      const ringOk = p.settings.circle && g && g.seat.length >= 4 && g.seat.length <= 16 && !ui.flat;
      const sw = p.settings.circle && g && g.seat.length <= 16 ? `<button class="link ring-sw" data-a="flat">${ui.flat ? "⭕ " + esc(t("ring.round")) : "▦ " + esc(t("ring.grid"))}</button>` : "";
      if (!ringOk) return `${sw}<div class="tiles ${cls || ""}">${ids.map(fn).join("")}</div>`;
      const seat = g.seat, off = Math.max(0, seat.indexOf(me.id));
      return `${sw}<div class="ring n${seat.length} ${cls || ""}">${seat.map((id, i) => {
        const a = Math.PI / 2 + ((i - off) / seat.length) * Math.PI * 2;
        return `<div class="ring-s" data-k="rs-${id}" style="left:${(50 + 41 * Math.cos(a)).toFixed(2)}%;top:${(50 + 41 * Math.sin(a)).toFixed(2)}%">${ids.includes(id) ? fn(id) : ""}</div>`;
      }).join("")}</div>`;
    }

    /* ---------- Carte des votes ---------- */
    function voteMap(v) {
      const g = G(), seat = g.seat;
      const head = `<h3>☀️ ${esc(t("hud.day", { n: v.day }))}${v.second ? " · " + esc(t("vote.second")) : ""}${v.out ? ` · ${esc(t("n.verdict.out", { name: pname(v.out) }))}` : ""}</h3>`;
      if (!v.votes) {
        const l = Object.keys(v.count).sort((a, b) => v.count[b] - v.count[a]);
        return `<div class="vmap">${head}<p class="hint">🤫 ${esc(t("map.secret"))}</p><p>${l.map((id) => `${esc(pname(id))} : ${v.count[id]}`).join(" · ")}</p></div>`;
      }
      const at = (id) => { const a = -Math.PI / 2 + (seat.indexOf(id) / seat.length) * Math.PI * 2; return [150 + 118 * Math.cos(a), 150 + 118 * Math.sin(a)]; };
      const lines = Object.keys(v.votes).map((a) => {
        const [x1, y1] = at(a), [x2, y2] = at(v.votes[a]), d = Math.hypot(x2 - x1, y2 - y1) || 1, k = 20 / d;
        const p = player(a) || { col: "#888" };
        return `<line x1="${(x1 + (x2 - x1) * k).toFixed(1)}" y1="${(y1 + (y2 - y1) * k).toFixed(1)}" x2="${(x2 - (x2 - x1) * k * 1.3).toFixed(1)}" y2="${(y2 - (y2 - y1) * k * 1.3).toFixed(1)}" stroke="${esc(p.col)}" stroke-width="2.5" marker-end="url(#arr)"/>`;
      }).join("");
      const nodes = seat.map((id) => {
        const [cx, cy] = at(id), p = player(id) || { av: "❔", col: "#888" };
        return `<g opacity="${v.votes[id] || v.count[id] ? 1 : 0.35}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="16" fill="#17121f" stroke="${esc(p.col)}" stroke-width="${v.out === id ? 5 : 2}"/><text x="${cx.toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="middle" font-size="16">${esc(p.av)}</text></g>`;
      }).join("");
      const by = {};
      Object.keys(v.votes).forEach((a) => (by[v.votes[a]] = by[v.votes[a]] || []).push(a));
      return `<div class="vmap">${head}<svg viewBox="0 0 300 300" aria-hidden="true"><defs><marker id="arr" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#f6ecd6"/></marker></defs>${lines}${nodes}</svg>
        <ul class="vlist">${Object.keys(by).sort((a, b) => (v.count[b] || 0) - (v.count[a] || 0)).map((id) => `<li><b>${esc(pname(id))}</b> (${v.count[id] || 0}) ← ${by[id].map((a) => esc(pname(a))).join(", ")}</li>`).join("")}</ul></div>`;
    }
    function votesSheet() {
      const l = (G().voteLog || []).slice().reverse();
      return `<h2>🗺️ ${esc(t("map.title"))}</h2>${l.length ? l.map(voteMap).join("") : `<p class="empty">${esc(t("map.none"))}</p>`}`;
    }

    /* ---------- Débat : parole, mains levées, métiers ---------- */
    function talk(st) {
      const pv = priv(), mine = alive(me.id) && inGame();
      const cur = st.floor || st.turn;
      return `${cur ? `<div class="speaker ${cur === me.id ? "me" : ""}">${avatar(player(cur), "av-l")}<div><small>${esc(t(st.floor ? "talk.floor" : "talk.turn"))}</small><b>${esc(pname(cur))}</b>${st.next && !st.floor ? `<small>${esc(t("talk.next", { name: pname(st.next) }))}</small>` : ""}</div>${!st.floor && st.turnEnds ? `<div class="timer" data-ends="${st.turnEnds}" data-k="turn-${st.turn}"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="tr-bg"/><circle cx="18" cy="18" r="16" class="tr-fg" pathLength="100"/></svg><span>…</span></div>` : ""}</div>` : ""}
        ${mine ? `<div class="talk-btns">${cur === me.id ? btn("pass", "✔ " + esc(t("talk.done")), "btn-gold btn-sm") : ""}${btn("hand", (pv.hand ? "🙋 " : "✋ ") + esc(t(pv.hand ? "talk.handOn" : "talk.hand")), "btn-sm " + (pv.hand ? "btn-on" : ""))}</div>` : ""}`;
    }
    function hands() {
      const l = boss().hands || [], st = G().step || {};
      if (st.t !== "discuss") return "";
      const turn = st.turn || st.floor ? btn("pass", "⏭ " + esc(t("talk.skip")), "btn-sm") : "";
      return l.length || turn ? `<div class="hands"><b>🙋 ${esc(t("talk.wants"))}</b> ${l.map((id) => btn("floor", esc(pname(id)), "btn-sm", `data-id="${id}"`)).join("") || "—"} ${turn}</div>` : "";
    }
    const JOB_ICON = { bell: "🔔", baker: "🥖", lawyer: "📜", crier: "📣", smith: "⚒️" };
    function job(st) {
      const g = G(), j = g.jobs && g.jobs[me.id];
      if (!j || !alive(me.id)) return "";
      const used = g.jobUsed[me.id], late = st.t !== "discuss" && (j === "bell" || j === "crier");
      const target = j === "baker" || j === "lawyer";
      return `<div class="panel job"><h3>${JOB_ICON[j]} ${esc(t("job." + j))}</h3><p class="hint">${esc(t("job." + j + ".d"))}</p>
        ${used ? `<p class="hint">✓ ${esc(t("job.used"))}</p>` : ui.jobPick && target ? `<div class="tiles">${g.seat.filter((id) => g.alive[id] && id !== me.id).map((id) => x.tile(id, { a: "job-on" })).join("")}</div>`
          : btn(target ? "job-pick" : "job-use", esc(t("job.use")), "btn-sm btn-gold", late ? "disabled" : "")}</div>`;
    }
    function jobTag(id) { const g = G(), j = g.jobs && g.jobs[id]; return j ? `<span class="${g.jobUsed[id] ? "used" : ""}">${JOB_ICON[j]}</span>` : ""; }

    /* ---------- Éliminés ---------- */
    function ghost() {
      const pv = priv(), g = G(), gh = pv.ghost, st = g.step || {};
      if (!gh) return "";
      const open = !["dawn", "verdict"].includes(st.t);
      const night = pub().phase === "night";
      return `<div class="panel ghost" data-k="ghost"><h2>👻 ${esc(t("ghost.title"))}</h2>
        <h3>${esc(t("ghost.bet"))}</h3>
        ${gh.bet ? `<p class="done">🤐 ${esc(t("ghost.betOn", { team: t("team." + gh.bet) }))}</p>` : `<p class="hint">${esc(t("ghost.betHint"))}</p><div class="act-btns">${["village", "wolves", "solo"].map((k) => btn("bet", esc(t("team." + k)), "btn-sm", `data-v="${k}"`)).join("")}</div>`}
        <h3>${esc(t(night ? "ghost.guessNight" : "ghost.guessDay"))}</h3>
        ${open ? `<div class="tiles">${g.seat.filter((id) => g.alive[id]).map((id) => x.tile(id, { a: "guess", sel: gh.guess === id })).join("")}</div>` : `<p class="hint">…</p>`}
        ${gh.board.length ? `<p>🏅 ${gh.board.map((b) => `${esc(pname(b.id))} ${b.n}`).join(" · ")}</p>` : ""}</div>`;
    }

    /* ---------- Événement du jour ---------- */
    const EVENT_ICON = { storm: "⛈️", fog: "🌫️", feast: "🎉", novote: "🕊️" };
    const eventNote = (e) => e ? `<div class="event"><span>${EVENT_ICON[e]}</span><div><b>${esc(t("event." + e))}</b><p>${esc(t("event." + e + ".d"))}</p></div></div>` : "";
    const eventChip = () => { const e = G() && pub().phase === "day" && G().event; return e ? `<span title="${esc(t("event." + e))}">${EVENT_ICON[e]} ${esc(t("event." + e))}</span>` : ""; };

    /* ---------- « Que puis-je faire maintenant ? » ---------- */
    function helpSheet() {
      const p = pub(), pv = priv(), st = (G() || {}).step || {};
      const l = [];
      if (p.phase === "end") l.push(t("help.end"));
      else if (!inGame()) l.push(t("spec.text"));
      else if (st.t === "deal") l.push(t("help.deal"));
      else if (!alive(me.id)) l.push(t("help.dead"));
      else if (pv.act) { const k = pv.act.power || pv.act.t; l.push(t("act." + k + ".title"), t("act." + k + ".hint")); }
      else if (p.phase === "night") l.push(t(p.settings.sameNight ? "help.nightSame" : "help.night"));
      else if (st.t === "discuss") l.push(t("help.discuss"));
      else if (st.t === "vote" || st.t === "mayor") l.push(t(st.t === "mayor" ? "mayor.hint" : "vote.hint"), t("mayor.power"));
      else l.push(t("help.wait"));
      const tip = pv.role && alive(me.id) ? (LG.ROLES[pv.role] ? t("tip." + pv.role) : t("tip.custom")) : "";
      return `<h2>❓ ${esc(t("help.title"))}</h2>${l.map((s) => `<p>${esc(s)}</p>`).join("")}
        ${pv.role && !(p.phase === "night" && p.settings.sameNight) ? `<h3>${esc(roleName(pv.role))}</h3><p>${esc(x.roleDesc(pv.role))}</p>${tip ? `<p class="goal">💡 ${esc(tip)}</p>` : ""}` : ""}
        ${btn("rules", "📜 " + esc(t("home.rules")))}`;
    }
    const guide = () => ui.newbie ? `<div class="panel guide" data-k="guide"><h3>🔰 ${esc(t("guide.title"))}</h3><ol>${[1, 2, 3, 4, 5].map((i) => `<li>${esc(t("guide." + i))}</li>`).join("")}</ol>${btn("newbie-off", esc(t("guide.off")), "btn-sm")}</div>` : "";

    /* ---------- Carnet personnel ---------- */
    const MARKS = ["·", "🟢", "🟡", "🔴"];
    function notesSheet() {
      const g = G(), n = x.notes();
      return `<h2>📓 ${esc(t("notes.title"))}</h2><p class="hint">${esc(t("notes.hint"))}</p>
        <div class="tiles">${g.seat.filter((id) => id !== me.id).map((id) => x.tile(id, { a: "note", badge: MARKS[n.m[id] || 0] })).join("")}</div>
        <textarea id="notesIn" maxlength="2000" rows="5" placeholder="${esc(t("notes.ph"))}">${esc(n.x)}</textarea>`;
    }

    /* ---------- Outils du narrateur et de l'hôte ---------- */
    function warn() {
      const b = boss();
      return b.warn ? `<div class="alert">⚠️ ${esc(t("narr.forgot", { step: x.stepLabel(G().step) }))}</div>` : "";
    }
    function awayPanel() {
      const p = pub(), g = G();
      const gone = p.players.filter((q) => !q.on && g.alive[q.id]);
      if (!gone.length || p.phase === "end") return "";
      const spare = p.players.filter((q) => q.on && !(q.id in g.alive) && q.id !== p.settings.narrator);
      return `<div class="panel away" data-k="away"><h3>💤 ${esc(t("away.title"))}</h3>${gone.map((q) => `<div class="away-row"><b>${esc(q.name)}</b><small>${esc(t(q.away ? "away.auto" : "away.wait"))}</small>
        ${spare.map((s) => btn("swap", "🔁 " + esc(t("away.swap", { name: s.name })), "btn-xs", `data-id="${q.id}" data-v="${s.id}"`)).join("")}
        ${btn("away-out", "🚪 " + esc(t("away.out")), "btn-xs btn-danger", `data-id="${q.id}"`)}</div>`).join("")}</div>`;
    }
    const NOTE_ICON = { seer: "🔮", fox: "🦊", guard: "🛡️", wolves: "🐺", lonewolf: "🌑", save: "🧪", poison: "☠️", raven: "🪶", cupid: "💘", piper: "🎶", wildchild: "🌿", turned: "🌿🐺", hunter: "🎯", probe: "🔍", shield: "🛡️", curse: "🧿", mute: "🤐", strike: "🗡️" };
    function journal(n) {
      const l = (n.nlog || []).slice().reverse();
      const row = (e) => `<li><small>${e.day ? "☀️" : "🌙"} ${e.n}</small> ${NOTE_ICON[e.k] || JOB_ICON[e.k.slice(4)] || "•"} ${e.by ? esc(pname(e.by)) : esc(t("step.wolves"))}${e.to.length ? " → " + e.to.map((id) => esc(pname(id))).join(", ") : ""}</li>`;
      return `<details class="panel journal" ${ui.fold.journal ? "open" : ""} data-k="journal"><summary data-a="fold" data-v="journal">📕 ${esc(t("narr.journal"))} (${l.length})</summary><ol>${l.map(row).join("") || `<li>${esc(t("narr.journalNone"))}</li>`}</ol></details>`;
    }
    // Vue réduite, pour raconter debout, téléphone à la main
    function narrMini(script) {
      const g = G(), n = priv().narr || {}, st = g.step || {};
      const who = (n.missing || []).map(pname).join(", ");
      const next = (n.queue || [])[0];
      return `<section class="game narr narr-mini" data-k="narr-mini">
        <div class="mini-top"><b>${esc(x.stepLabel(st))}</b><span>${esc(st.sub ? t("sub." + st.sub) : "")}</span>${btn("mini", "⤢ " + esc(t("narr.full")), "btn-xs")}</div>
        <p class="mini-text">${esc(script || "…")}</p>
        ${warn()}${who ? `<p class="mini-who">⏳ ${esc(who)}</p>` : ""}${hands()}
        <button class="btn btn-fire mini-next" data-a="nskip">▶ ${esc(t("narr.next"))}</button>
        ${next ? `<p class="hint center">${esc(t("narr.next2"))} : ${esc(x.stepLabel({ t: next }))}</p>` : ""}
        <div class="mini-row">${btn("nundo", "↶ " + esc(t("narr.undo")), "", boss().undo ? "" : "disabled")}${btn("npause", "⏯")}${btn("nadd", "+30s")}</div>
      </section>`;
    }
    function giveSheet() {
      const p = pub();
      const l = p.players.filter((q) => q.id !== me.id && ui.sess.canHost(q.id));
      return `<h2>📲 ${esc(t("host.give"))}</h2><p>${esc(t("host.giveHint"))}</p>${l.map((q) => btn("give", `${esc(q.av)} ${esc(q.name)}${q.id === p.settings.narrator ? " 🎙️" : ""}`, "", `data-id="${q.id}"`)).join("") || `<p class="empty">${esc(t("host.giveNone"))}</p>`}`;
    }

    /* ---------- Réglages avancés de la partie ---------- */
    const fold = (k, title, body) => `<details class="fold" ${ui.fold[k] ? "open" : ""} data-k="fold-${k}"><summary data-a="fold" data-v="${k}">${title}</summary><div>${body}</div></details>`;
    const tog = (st, k, ico) => `<label class="set-row"><span>${ico} ${esc(t("opt." + k))}<small>${esc(t("opt." + k + ".d"))}</small></span><input type="checkbox" data-a="toggle" data-k2="${k}" ${st[k] ? "checked" : ""}></label>`;
    const sel = (st, k, list, label) => `<div class="set-row"><span>${label}</span><select data-a="setsel" data-k2="${k}">${list.map(([v, n]) => `<option value="${v}" ${st[k] === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>`;
    function advanced(st) {
      const S = window.LGStory;
      const stories = LG.STORIES.filter((k) => S.fits(k, st.age));
      return `<h3>${esc(t("adv.title"))}</h3>
        ${btn("short", "⏱️ " + esc(t("adv.short")), "btn-sm")}<p class="hint">${esc(t("adv.shortHint"))}</p>
        ${fold("story", "📖 " + esc(t("adv.story")), sel(st, "age", LG.AGES.map((k) => [k, t("age." + k)]), "🎂 " + esc(t("adv.age"))) + sel(st, "story", stories.map((k) => [k, t("story." + k)]), "🏰 " + esc(t("adv.which"))) + tog(st, "soft", "🧸") + btn("texts", "✍️ " + esc(t("texts.title")), "btn-sm"))}
        ${fold("vote", "🗳️ " + esc(t("adv.vote")), ["runoff", "secretVote", "turns"].map((k) => tog(st, k, { runoff: "🔂", secretVote: "🤫", turns: "🗣️" }[k])).join(""))}
        ${fold("spice", "🎲 " + esc(t("adv.spice")), tog(st, "events", "⛈️") + tog(st, "jobs", "🥖") + tog(st, "noRepeat", "🔀"))}
        ${fold("night", "🌙 " + esc(t("adv.night")), tog(st, "silent", "🔇") + tog(st, "sameNight", "📱") + tog(st, "decoy", "🎭"))}
        ${fold("table", "⭕ " + esc(t("adv.table")), tog(st, "circle", "⭕") + (st.circle ? seats() : ""))}
        ${fold("custom", "🎭 " + esc(t("adv.custom")), customEditor(st))}
        ${fold("split", "🏘️ " + esc(t("adv.split")), splitPanel())}`;
    }
    function order() {
      const p = pub(), l = p.players.filter((q) => q.id !== p.settings.narrator).map((q) => q.id), s = p.settings.seats.filter((id) => l.includes(id));
      return s.concat(l.filter((id) => !s.includes(id)));
    }
    function seats() {
      const l = order();
      return `<p class="hint">${esc(t("seat.hint"))}</p><div class="ring seat-ring">${l.map((id, i) => {
        const a = -Math.PI / 2 + (i / l.length) * Math.PI * 2, p = player(id);
        return `<div class="ring-s" data-k="se-${id}" style="left:${(50 + 40 * Math.cos(a)).toFixed(2)}%;top:${(50 + 40 * Math.sin(a)).toFixed(2)}%"><button class="tile ${ui.seatSel === id ? "sel" : ""}" data-a="seat" data-id="${id}">${avatar(p, "av-s")}<span class="t-name">${esc(p.name)}</span></button></div>`;
      }).join("")}</div>`;
    }
    function customEditor(st) {
      const e = ui.custom;
      const have = LG.CUSTOM_IDS.filter((k) => st.custom[k]);
      const opt = (k, list, pre) => `<select data-a="cust" data-k2="${k}">${list.map((v) => `<option value="${v}" ${e[k] === v ? "selected" : ""}>${esc(t(pre + v))}</option>`).join("")}</select>`;
      return `${have.map((k) => `<div class="set-row"><span>${esc(st.custom[k].emoji)} ${esc(st.custom[k].name)}<small>${esc(x.roleDesc(k))}</small></span>${btn("cust-edit", "✎", "btn-xs", `data-v="${k}"`)}${btn("cust-del", "✕", "btn-xs", `data-v="${k}"`)}</div>`).join("")}
        ${e ? `<div class="cust"><label class="field"><span>${esc(t("cust.name"))}</span><input id="custName" maxlength="18" value="${esc(e.name)}"></label>
          <div class="pick-grid">${["🎭", "🧙", "🧛", "🧞", "🐉", "🦅", "🪄", "🗝️", "⚓", "🚀", "🎸", "🍀"].map((m) => `<button class="pick ${e.emoji === m ? "on" : ""}" data-a="cust-emo" data-v="${m}">${m}</button>`).join("")}</div>
          <div class="set-row"><span>${esc(t("cust.team"))}</span>${opt("team", ["village", "wolves"], "team.")}</div>
          <div class="set-row"><span>🌙 ${esc(t("cust.night"))}</span>${opt("night", LG.CUSTOM_NIGHT, "pow.")}</div>
          <div class="set-row"><span>✨ ${esc(t("cust.passive"))}</span>${opt("passive", LG.CUSTOM_PASSIVE, "pas.")}</div>
          ${btn("cust-save", "✓ " + esc(t("cust.save")), "btn-gold btn-sm")}</div>`
        : have.length < 4 ? btn("cust-new", "＋ " + esc(t("cust.new")), "btn-sm") : ""}`;
    }
    function splitPanel() {
      const p = pub(), n = p.players.length, sp = p.split;
      if (sp) return `${sp.groups.map((gr, i) => `<div class="set-row"><span>🏘️ ${esc(t("split.name", { n: i + 1 }))} · ${gr.ids.length}<small>${gr.ids.map((id) => player(id) ? esc(pname(id)) : "").filter(Boolean).join(", ")}</small></span><b>${esc(gr.code || "…")}</b></div>`).join("")}${btn("split", esc(t("split.cancel")), "btn-sm", 'data-v="0"')}`;
      return `<p class="hint">${esc(t("split.hint", { n: LG.MAX_PLAYERS }))}</p><div class="act-btns">${[2, 3, 4].map((k) => btn("split", esc(t("split.do", { n: k })), "btn-sm", `data-v="${k}" ${n < k * LG.MIN_PLAYERS ? "disabled" : ""}`)).join("")}</div>`;
    }
    function textsSheet() {
      const T = x.texts();
      return `<h2>✍️ ${esc(t("texts.title"))}</h2><p class="hint">${esc(t("texts.hint"))}</p>${LG.TEXT_KEYS.map((k) => `<label class="field"><span>${esc(t("texts." + k))}</span><textarea data-text="${k}" rows="3" maxlength="1450">${esc((T[k] || []).join("\n"))}</textarea></label>`).join("")}${btn("texts-save", "✓ " + esc(t("texts.save")), "btn-gold")}`;
    }

    /* ---------- Fin de partie ---------- */
    function best() {
      const g = G(), l = g.best || [];
      const bets = Object.keys(g.bets || {});
      const camp = { wolves: "wolves", village: "village" }[g.winner] || "solo";
      const top = Object.keys(g.ghost || {}).sort((a, b) => g.ghost[b] - g.ghost[a])[0];
      if (!l.length && !bets.length && !top) return "";
      return `<div class="panel best"><h2>🏆 ${esc(t("best.title"))}</h2><ul>
        ${l.map((b) => `<li>${{ liar: "🎭", vote: "⚖️", save: "🛡️", eye: "🔮" }[b.k]} ${esc(t("best." + b.k, { p: pname(b.p), q: b.q ? pname(b.q) : "", n: b.n == null ? "" : b.n }))}</li>`).join("")}
        ${bets.map((id) => `<li>${g.bets[id] === camp ? "✅" : "❌"} ${esc(t("best.bet", { p: pname(id), team: t("team." + g.bets[id]) }))}</li>`).join("")}
        ${top ? `<li>👻 ${esc(t("best.ghost", { p: pname(top), n: g.ghost[top] }))}</li>` : ""}</ul></div>`;
    }

    /* ---------- Écran commun (télévision) : rien de secret ---------- */
    function tv() {
      const p = pub();
      if (!p) return `<div class="loading">${esc(t("conn.joining"))}</div>`;
      const g = G();
      if (p.phase === "lobby" || !g) {
        const link = x.joinLink(p.code);
        return `<section class="tv" data-k="tv-lobby"><h1 class="title"><span>${esc(t("app.title1"))}</span><span class="title-b">${esc(t("app.title2"))}</span></h1>
          <div class="tv-join"><div class="qr">${window.LEONE_QR ? window.LEONE_QR.svg(link, { dark: "#14100c", light: "#f3e3c3" }) : ""}</div><div><p>${esc(t("tv.join"))}</p><div class="code-tiles">${p.code.split("").map((c) => `<span>${c}</span>`).join("")}</div></div></div>
          <div class="plist">${p.players.filter((q) => q.id !== p.settings.narrator || !p.settings.show).map((q) => `<div class="pl ${q.on ? "" : "off"}" data-k="tp-${q.id}">${avatar(q)}<span class="pl-name">${esc(q.name)}</span>${isHost() ? `<button class="pl-x" data-a="kick" data-id="${q.id}" aria-label="${esc(t("lobby.kick"))}">✕</button>` : ""}</div>`).join("")}</div></section>`;
      }
      const st = g.step || {}, night = p.phase === "night", ballot = st.t === "vote" || st.t === "mayor", v = tally(st);
      const secret = night && LG.SECRET.includes(st.t) && st.sub !== "end";
      const big = secret ? `<div class="big-emo">📱</div><h2>${esc(t("secret.title"))}</h2><p class="tv-note">${esc(t("secret.tv"))}</p>`
        : night ? `<div class="moon-big"></div><h2>${esc(t("night.closeEyes"))}</h2>`
        : p.phase === "deal" ? `<div class="big-emo">🃏</div><h2>${esc(t("hud.deal"))}</h2><p class="tv-note">${esc(t("deal.waiting", { n: g.ready, total: g.seat.length }))}</p>`
        : p.phase === "end" ? `<h2 class="end-title">${esc(t("end." + g.winner))}</h2>${best()}`
        : st.t === "dawn" ? `${eventNote(st.event)}${(st.deaths || []).map(x.deathCard).join("") || `<h2>${esc(t("n.dawn.none"))}</h2>`}`
        : st.t === "verdict" ? `${((st.res || {}).deaths || []).map(x.deathCard).join("") || x.stageDay()}${(g.voteLog || []).slice(-1).map(voteMap).join("")}`
        : st.t === "discuss" ? `<h2>🗣️ ${esc(t("discuss.title"))}</h2>${talk(st)}${graves()}`
        : ballot && st.sub === "act" ? board(st, v)
        : st.t === "deal" ? "" : x.stageDay();
      const n = g.seat.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 12 ? 4 : n <= 20 ? 5 : 6;
      return `<section class="tv" data-k="tv-game">${night ? x.hud(true) : x.hud()}
        ${ui.subtitle ? `<div class="subtitle"><span>📜</span> ${esc(ui.subtitle)}</div>` : ""}
        <div class="tv-main"><div class="tv-big" data-k="tvb-${st.t}">${big}</div>
        <div class="tv-seats" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">${g.seat.map((id) => seat(id, st, v, ballot)).join("")}</div></div></section>`;
    }
    // Voix publiques du vote en cours, par joueur visé
    function tally(st) {
      const votes = st.votes || {}, by = {}, count = {}, extra = st.t === "vote" ? st.extra || {} : {}, w = st.t === "vote" ? st.w || {} : {};
      Object.keys(votes).forEach((a) => { const b = votes[a]; (by[b] = by[b] || []).push(a); count[b] = (count[b] || 0) + (w[a] || 1); });
      Object.keys(extra).forEach((id) => { if (!st.only || st.only.includes(id)) count[id] = Math.max(0, (count[id] || 0) + extra[id]); });
      return { votes, by, count };
    }
    // Un joueur sur l'écran commun : pseudo, avatar, voix ; son rôle seulement s'il est public
    function seat(id, st, v, ballot) {
      const g = G(), dead = !g.alive[id], q = player(id) || {};
      const role = (g.roles || {})[id] || (g.idiots && g.idiots[id] ? "idiot" : null), cause = (g.deadCauses || {})[id];
      const talking = st.t === "discuss" && (st.floor || st.turn) === id, voted = (st.voted || []).includes(id), n = v.count[id] || 0;
      const tags = [g.mayor === id ? "🎖️" : "", g.bread === id ? "🥖" : "", g.defend === id ? "📜" : "", g.smith === id ? "⚒️" : "", st.t === "discuss" && (st.ready || []).includes(id) ? "🗳️" : "", q.on === false ? "💤" : ""].join("");
      const line = role ? `<span class="tvp-role"><img src="${art(role)}" alt="">${esc(roleName(role))}</span>`
        : dead ? `<span class="tvp-line">${esc(t("tv.hidden"))}</span>`
        : ballot && v.votes[id] ? `<span class="tvp-line vote">→ ${avatar(player(v.votes[id]), "av-xs")} ${esc(pname(v.votes[id]))}</span>`
        : ballot && voted ? `<span class="tvp-line vote">✓ ${esc(t("tv.voted"))}</span>`
        : ballot && st.sub === "act" ? `<span class="tvp-line wait">…</span>` : jobTag(id) ? `<span class="tvp-line">${jobTag(id)}</span>` : "";
      return `<div class="tvp ${dead ? "dead" : ""} ${talking ? "talking" : ""} ${n && ballot ? "aimed" : ""} ${(g.winners || []).includes(id) ? "winner" : ""}" data-k="tvp-${id}">
        ${avatar(player(id))}<div class="tvp-txt"><b>${esc(pname(id))}</b>${line}</div>
        ${tags ? `<span class="tvp-tags">${tags}</span>` : ""}
        ${ballot && n ? `<span class="t-count">${n}</span>` : dead ? `<span class="tvp-cause">${x.CAUSE_ICON[cause] || "⚰️"}</span>` : ""}</div>`;
    }
    // Classement des voix, du plus visé au moins visé
    function board(st, v) {
      const ids = Object.keys(v.count).filter((id) => v.count[id] > 0).sort((a, b) => v.count[b] - v.count[a]), max = v.count[ids[0]] || 1;
      return `<h2>${st.t === "vote" ? "⚖️" : "🎖️"} ${esc(x.stepLabel(st))}</h2>
        <p class="tv-note">${esc(t("vote.progress", { n: (st.voted || []).length, total: st.total || 0 }))}</p>
        ${st.secret ? `<p class="tv-note">🤫 ${esc(t("vote.secret"))}</p>` : ids.length ? `<div class="tv-rank">${ids.slice(0, 5).map((id) => `<div class="tvr" data-k="tvr-${id}">${avatar(player(id))}<div><b>${esc(pname(id))}</b><i style="width:${Math.round((v.count[id] / max) * 100)}%"></i><small>${(v.by[id] || []).map((a) => esc(pname(a))).join(", ")}</small></div><strong>${v.count[id]}</strong></div>`).join("")}</div>` : `<div class="big-emo">🗳️</div>`}
        ${st.t === "vote" && G().mayor && alive(G().mayor) ? `<p class="tv-note">🎖️ ${esc(pname(G().mayor))} : ${esc(t("vote.mayorX2"))}</p>` : st.t === "mayor" ? `<p class="tv-note">${esc(t("mayor.power"))}</p>` : ""}`;
    }
    function graves() {
      const g = G(), l = g.seat.filter((id) => !g.alive[id]);
      return l.length ? `<div class="tv-graves"><h3>🪦 ${esc(t("tv.out"))}</h3>${l.map((id) => `<div data-k="gr-${id}">${avatar(player(id), "av-s")} <b>${esc(pname(id))}</b> <span>${esc((g.roles || {})[id] ? roleName(g.roles[id]) : t("tv.hidden"))}</span></div>`).join("")}</div>` : `<div class="big-emo">💬</div>`;
    }

    return { table, voteMap, votesSheet, talk, hands, job, jobTag, ghost, eventNote, eventChip, helpSheet, guide, notesSheet, warn, awayPanel, journal, narrMini, giveSheet, advanced, order, textsSheet, best, tv, boss, btn };
  };
})();
