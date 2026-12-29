// Règles des rôles, votes et outils du narrateur : node test/rules.js
const LG = require("../js/engine.js");
let ok = 0, ko = 0, clock = 1e6;
const check = (name, cond) => { if (cond) ok++; else { ko++; console.log("ÉCHEC :", name); } };

// Partie dont on impose les rôles, dans l'ordre des places (p0 est l'hôte)
function game(roles, patch, custom) {
  const S = LG.newState("TEST", { id: "p0" });
  const E = new LG.Engine(S, { now: () => clock, rand: Math.random });
  roles.forEach((_, i) => E.join({ id: "p" + i, name: "J" + i }));
  E.join({ id: "narr", name: "Narrateur" });
  E.handle("p0", { t: "settings", patch: Object.assign({ narrator: "narr", mayor: false, circle: true }, patch, custom ? { custom } : {}) });
  E.handle("p0", { t: "settings", patch: { roles: Object.fromEntries(LG.ROLE_ORDER.map((k) => [k, 0])) } });
  const count = {}; roles.forEach((r) => (count[r] = (count[r] || 0) + 1));
  E.handle("p0", { t: "settings", patch: { roles: count } });
  E.handle("p0", { t: "seat", ids: roles.map((_, i) => "p" + i) });
  E.handle("p0", { t: "start" });
  if (!S.g) throw new Error("pas démarré " + JSON.stringify(S.toasts));
  roles.forEach((r, i) => (S.g.roles["p" + i] = r));
  const to = (t, sub) => { let n = 0; while (!(S.g.step.t === t && S.g.step.sub === (sub || "act"))) { if (S.phase === "end" || n++ > 80) return false; E.skip(); } return true; };
  const pick = (i, ...ids) => E.handle("p" + i, { t: "pick", ids: ids.map((x) => (x == null ? null : "p" + x)) });
  const vote = (o) => Object.keys(o).forEach((v) => E.handle("p" + v, { t: "vote", id: "p" + o[v] }));
  return { S, E, to, pick, vote, g: () => S.g };
}
const V = "villager";

{ // Enfant sauvage
  const x = game(["wolf", "wildchild", V, V, V, V, V]);
  check("l'enfant sauvage est appelé la 1re nuit", x.to("wildchild")); x.pick(1, 2);
  x.to("wolves"); x.pick(0, 2); x.to("dawn", "end");
  check("il devient loup quand son modèle meurt", x.g().roles.p1 === "wolf" && x.E.priv("p1").pack.length === 2);
  check("rien de visible pour les autres", !JSON.stringify(x.E.pub()).includes("wildchild\",\"p1") && x.E.pub().g.origin === undefined);
}
{ // Joueur de flûte
  const x = game(["wolf", "piper", V, V, V]);
  x.to("piper"); x.pick(1, 2, 3); x.to("charmed");
  check("les charmés se reconnaissent", x.E.priv("p2").charmed.length === 2 && !x.E.priv("p4").charmed);
  x.to("vote"); x.vote({ 1: 4, 2: 4, 3: 4 }); x.to("wolves"); x.pick(0, 2); x.to("piper");
  check("le joueur de flûte ne recharme pas", x.E.options("p1").join() === "p0"); x.pick(1, 0);
  x.to("rien"); check("il gagne quand tous sont charmés", x.S.phase === "end" && x.g().winner === "piper" && x.g().winners.join() === "p1");
}
{ // Ange
  const x = game(["wolf", "angel", V, V, V]);
  x.to("vote"); x.vote({ 0: 1, 2: 1, 3: 1 }); x.to("rien");
  check("l'ange éliminé en premier gagne seul", x.g().winner === "angel" && x.g().winners.join() === "p1");
  const y = game(["wolf", "angel", V, V, V, V, V]);
  y.to("wolves"); y.pick(0, 2); y.to("vote"); y.vote({ 0: 1, 3: 1 }); y.to("wolves");
  check("éliminé ensuite, il ne gagne pas", y.S.phase === "night" && !y.g().angelWin);
}
{ // Sœurs, frères, ours
  const x = game(["wolf", "bear", "sister", "sister", "brother", "brother", "brother"]);
  check("les sœurs se réveillent", x.to("sister")); check("et se reconnaissent", x.E.priv("p2").kin.join() === "p2,p3");
  check("les frères aussi", x.to("brother") && x.E.priv("p4").kin.length === 3);
  x.to("dawn", "end"); check("l'ours grogne à côté d'un loup", x.E.pub().g.step.bear === true);
  const y = game(["wolf", V, "bear", V, V]); y.to("dawn", "end");
  check("l'ours reste calme sinon", y.E.pub().g.step.bear === false);
  const S = LG.newState("T", { id: "a" }), E = new LG.Engine(S);
  ["a", "b", "c", "d"].forEach((id) => E.join({ id, name: id }));
  E.handle("a", { t: "settings", patch: { roles: { wolf: 1, sister: 1, villager: 2, seer: 0, hunter: 0 } } }); E.handle("a", { t: "start" });
  check("une sœur seule est refusée", S.phase === "lobby");
}
{ // Rôles créés
  const c = (night, passive, team) => ({ c1: { name: "<b>X</b>", emoji: "🧿", team: team || "village", night, passive } });
  let x = game(["wolf", "c1", V, V, V], {}, c("shield", "none")); x.to("c1"); x.pick(1, 2); x.to("wolves"); x.pick(0, 2); x.to("dawn", "end");
  check("bouclier : la cible survit", x.g().alive.p2);
  x = game(["wolf", "c1", V, V, V], {}, c("none", "armor")); x.to("wolves"); x.pick(0, 1); x.to("dawn", "end");
  check("armure : survit à la 1re attaque", x.g().alive.p1);
  x = game(["wolf", "c1", V, V, V], {}, c("mute", "none")); x.to("c1"); x.pick(1, 2); x.to("vote"); x.vote({ 2: 3 });
  check("silence : la cible ne vote pas", !Object.keys(x.g().step.data.votes).length);
  x = game(["wolf", "c1", V, V, V, V, V], {}, c("probe", "none", "wolves")); x.to("wolves");
  check("un rôle créé côté loups chasse avec la meute", x.E.actors(x.g().step).join() === "p0,p1");
  check("camp ou pouvoir inconnu refusé", (() => { x.S.phase = "lobby"; x.E.handle("p0", { t: "settings", patch: { custom: { c2: { name: "a", emoji: "<b>", team: "zz", night: "zz", passive: "zz" }, __proto__: {} } } }); const k = x.S.settings.custom.c2; return k.team === "village" && k.night === "none" && k.emoji === "🎭"; })());
}
{ // Second tour, vote secret, carte des votes
  const x = game(["wolf", V, V, V, V], { runoff: true, secretVote: true });
  x.to("vote"); x.vote({ 0: 1, 2: 1, 1: 0, 3: 0 });
  check("vote secret : rien de public", !JSON.stringify(x.E.pub().g.step.votes).includes("p") && x.E.priv("p0").myVote === "p1");
  check("égalité : défense des accusés", x.to("defense")); x.to("vote");
  check("second tour limité aux accusés", x.E.options("p4").sort().join() === "p0,p1");
  check("carte des votes sans les noms", x.E.pub().g.voteLog[0].votes === null);
  x.vote({ 2: 0, 3: 0, 4: 0 }); x.to("rien");
  check("à la fin, la carte est complète", x.S.phase === "end" && x.E.pub().g.voteLog[1].votes.p2 === "p0");
  check("vote décisif retrouvé", x.g().best.some((b) => b.k === "vote" && b.p === "p4" && b.q === "p0"));
}
{ // Narrateur : oubli, annulation, journal
  const x = game(["wolf", "seer", V, V, V]);
  x.to("seer"); const id = x.g().step.id;
  x.E.handle("narr", { t: "nskip" });
  check("oubli : on prévient d'abord", x.g().step.id === id && x.g().step.sub === "act" && x.E.priv("narr").boss.warn);
  x.E.handle("narr", { t: "nskip" }); check("second appui : on passe", x.g().step.sub === "end");
  x.E.handle("narr", { t: "nundo" }); check("annuler revient à la voyante", x.g().step.t === "seer" && x.g().step.sub === "act" && x.g().step.id > id);
  x.pick(1, 0); check("elle peut alors jouer", x.g().know.p1.length === 1);
  check("journal du narrateur", x.E.priv("narr").narr.nlog.some((l) => l.k === "seer" && l.by === "p1" && l.to[0] === "p0"));
  check("un joueur ne voit ni journal ni annulation", !x.E.priv("p2").narr && !x.E.priv("p2").boss);
  x.E.handle("p2", { t: "nundo" }); check("un joueur ne peut pas annuler", x.g().know.p1.length === 1);
}
{ // Absents
  const x = game(["wolf", "hunter", V, V, V, V], { manual: false });
  x.E.join({ id: "new", name: "Nouveau" }); x.to("vote");
  x.E.setOnline("p5", false); clock += 50000; x.vote({ 0: 2, 1: 2, 2: 0, 3: 2, 4: 2 });
  check("le vote n'attend pas un absent", x.g().step.ends - clock <= 4000);
  x.E.handle("narr", { t: "away", id: "p5", by: "new" });
  check("un spectateur le remplace", x.g().roles.new === V && !("p5" in x.g().roles) && x.E.priv("p5").spectator);
  x.E.handle("narr", { t: "away", id: "p1" });
  check("retrait propre : pas de tir du chasseur", !x.g().alive.p1 && !x.g().pending.length);
}
{ // Éliminés, métiers, mains levées
  const x = game(["wolf", V, V, V, V, V], { jobs: true, turns: true });
  x.to("wolves"); x.pick(0, 1); x.to("discuss");
  x.E.handle("p1", { t: "bet", team: "wolves" }); x.E.handle("p2", { t: "bet", team: "wolves" });
  check("pari réservé aux éliminés et secret", x.g().bets.p1 === "wolves" && !x.g().bets.p2 && x.E.pub().g.bets === undefined);
  x.E.handle("p2", { t: "hand" });
  check("main levée visible du narrateur seulement", x.E.priv("narr").boss.hands.join() === "p2" && !JSON.stringify(x.E.priv("p3")).includes("hands") && !JSON.stringify(x.E.pub()).includes("\"hands\""));
  const turn = x.E.pub().g.step.turn; x.E.handle(turn, { t: "pass" }); check("tour de parole suivant", x.E.pub().g.step.turn !== turn);
  x.g().jobs.p2 = "baker"; x.E.handle("p2", { t: "job", id: "p3" }); x.E.handle("p2", { t: "job", id: "p4" });
  check("métier utilisé une seule fois", x.g().bread === "p3" && x.E.weight("p3") === 2);
  x.E.handle("p1", { t: "guess", id: "p4" }); x.to("vote"); x.vote({ 0: 4, 2: 4, 3: 4 }); x.to("verdict", "end");
  check("pronostic juste compté", x.g().ghost.p1 === 1);
}
{ // Même rôle évité, rejouer
  let same = 0;
  const x = game(["wolf", "seer", "witch", "guard", V, V, V, V]);
  for (let i = 0; i < 40; i++) {
    const before = Object.assign({}, x.S.last);
    x.S.phase = "end"; x.E.handle("p0", { t: "again" });
    if (x.S.phase !== "deal") { same = 99; break; }
    Object.keys(before).forEach((id) => { if (before[id] !== V && before[id] === x.g().roles[id]) same++; });
  }
  check("jamais deux fois de suite le même rôle spécial (" + same + ")", same === 0);
}
{ // Amoureux et charmés : tout le monde regarde son téléphone, sans rien trahir
  const x = game(["wolf", "cupid", V, V, V, V]);
  x.to("cupid"); x.pick(1, 2, 3);
  check("les amoureux se découvrent", x.to("lovers"));
  const a = x.E.priv("p2"), b = x.E.priv("p4");
  check("chacun lit son secret", a.lover === "p3" && b.lover === undefined && a.secret.done === false && b.secret.done === false);
  check("tous sont appelés de la même façon", x.g().seat.every((id) => x.g().buzz[id]) && !JSON.stringify(x.E.pub().g.step).match(/p[0-5]/) && x.E.pub().g.lovers === null);
  const far = x.g().step.ends - clock;
  for (let i = 0; i < 5; i++) x.E.handle("p" + i, { t: "ready" });
  check("on attend le dernier", far >= 30000 && x.g().step.ends - clock >= 30000);
  x.E.handle("p5", { t: "ready" });
  check("puis la nuit continue", x.g().step.ends - clock <= 1200 && x.E.priv("p5").secret.done);
  const y = game(["wolf", "piper", V, V, V]); y.to("piper"); y.pick(1, 2, 3); y.to("charmed");
  check("même écran pour les joueurs charmés", y.E.priv("p2").secret && y.E.priv("p4").secret && !y.E.priv("p4").charmed);
}
{ // Maire : une seule voix, double seulement en cas d'égalité
  const elect = (patch) => { const x = game(["wolf", V, V, V, V, V], Object.assign({ mayor: true }, patch)); x.to("mayor"); x.vote({ 0: 1, 1: 1, 2: 1 }); x.to("vote"); return x; };
  let x = elect();
  check("le maire est élu", x.g().mayor === "p1" && x.E.weight("p1") === 1 && !x.E.pub().g.step.w.p1);
  x.vote({ 1: 2, 3: 4, 5: 4 }); check("sa voix compte une fois", x.E.pub().g.step.votes.p1 === "p2"); x.to("verdict", "end");
  check("la majorité l'emporte sur le maire", x.E.pub().g.step.res.id === "p4" && !x.E.pub().g.step.res.byMayor);
  x = elect(); x.vote({ 1: 2, 3: 4 }); x.to("verdict", "end");
  check("égalité : sa voix compte double", x.E.pub().g.step.res.id === "p2" && x.E.pub().g.step.res.byMayor && x.E.pub().g.step.res.tie.length === 2);
  x = elect(); x.vote({ 1: 5, 3: 4, 0: 4, 2: 3, 4: 3 }); 
  check("il choisit si sa voix visait quelqu'un d'autre", x.to("tiebreak")); x.pick(1, 3); x.to("verdict", "end");
  check("et son choix tranche", x.E.pub().g.step.res.id === "p3");
  x = elect({ secretVote: true }); x.vote({ 1: 2, 3: 4 });
  check("vote secret : sa voix n'est pas révélée, il choisit", x.to("tiebreak") && !x.E.pub().g.voteLog[0].votes);
  x = elect({ runoff: true }); x.vote({ 1: 2, 3: 4 });
  check("second tour avant le maire", x.to("defense")); x.to("vote"); x.vote({ 1: 4, 3: 2 }); x.to("verdict", "end");
  check("puis la voix du maire tranche", x.E.pub().g.step.res.id === "p4");
  const z = game(["wolf", V, V, V, V], { mayor: true, mayorSec: 240 }); z.to("mayor");
  check("durée de l'élection réglable", z.g().step.ends - clock === 240000 && LG.defaultSettings().mayorSec === 180);
  z.E.handle("p0", { t: "abort" }); z.E.handle("p0", { t: "settings", patch: { mayorSec: 5 } }); check("durée bornée", z.S.settings.mayorSec === 30);
}
{ // Villages
  const S = LG.newState("AAAA", { id: "h" }), E = new LG.Engine(S);
  E.join({ id: "h", name: "h" }); for (let i = 0; i < 44; i++) E.join({ id: "x" + i, name: "x" + i });
  E.handle("h", { t: "start" }); check("plus de 30 : il faut des villages", S.phase === "lobby");
  E.handle("h", { t: "split", k: 3 });
  check("groupes équilibrés", S.split.groups.map((g) => g.ids.length).join() === "15,15,15" && S.split.groups[0].ids[0] === "h");
  const lead = S.split.groups[1].ids[0], other = S.split.groups[1].ids[1];
  E.handle(other, { t: "vcode", code: "ZZZZ", fp: "abcdefghijkl" }); check("seul le meneur donne le code", !S.split.groups[1].code);
  E.handle(lead, { t: "vcode", code: "BBBB", fp: "abcdefghijkl" }); check("code du village reçu", S.split.groups[1].code === "BBBB");
}
console.log(ko ? `${ko} échec(s), ${ok} réussi(s)` : `OK : ${ok} règles vérifiées`);
process.exit(ko ? 1 : 0);
