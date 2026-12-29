// Vérifie que toutes les clés utilisées existent dans chaque langue : node test/i18n-check.js
const fs = require("fs"), path = require("path");
global.window = { LG_I18N: {} }; global.document = { documentElement: {} }; global.navigator = {};
eval(fs.readFileSync(path.join(__dirname, "../js/i18n.js"), "utf8"));
const D = window.LG_I18N;
const js = (f) => fs.readFileSync(path.join(__dirname, "../js", f), "utf8");
eval(js("texts.js"));
global.module = undefined;
const LG = require("../js/engine.js");
const app = ["app.js", "extra.js", "local.js", "print.js", "story.js"].map(js).join("\n");
const used = new Set([...app.matchAll(/\bt\("([\w.]+)"[,)]/gi)].map((m) => m[1]));
LG.ROLE_ORDER.forEach((r) => { used.add("role." + r); used.add("desc." + r); used.add("tip." + r); });
// Clés construites par morceaux : toutes les valeurs possibles
const all = (pre, l, post) => l.forEach((k) => used.add(pre + k + (post || "")));
all("opt.", ["runoff","secretVote","turns","events","jobs","noRepeat","silent","sameNight","decoy","tvSound","circle","soft"]);
all("opt.", ["runoff","secretVote","turns","events","jobs","noRepeat","silent","sameNight","decoy","tvSound","circle","soft"], ".d");
all("age.", LG.AGES); all("story.", LG.STORIES); all("texts.", LG.TEXT_KEYS);
all("pow.", LG.CUSTOM_NIGHT); all("pas.", LG.CUSTOM_PASSIVE);
all("job.", LG.JOBS); all("job.", LG.JOBS, ".d"); all("sys.job.", LG.JOBS);
all("event.", LG.EVENTS); all("event.", LG.EVENTS, ".d");
["wildchild","piper"].concat(LG.CUSTOM_NIGHT.slice(1)).forEach((k) => all("act." + k, [".title", ".hint"]));
["sister","brother","wildchild","piper","charmed","custom"].forEach((k) => all("n.", ["call." + k, "end." + k]));
["strike","gone"].forEach((k) => all("", ["cause." + k, "n.death." + k]));
["angel","piper"].forEach((k) => all("", ["goal." + k, "end." + k, "n.win." + k]));
all("secret.no.", ["lovers","charmed"]); all("meet.", ["sister","brother","charmed"]); all("best.", ["liar","vote","save","eye"]); all("signal.", ["light","sound","none"]);
all("err.", ["max","sister","brother","split"]); all("sys.", ["swap","gone","newhost"]); all("guide.", [1,2,3,4,5]);
all("opt.", ["show","show.d","voice.screen"]); all("v.", ["sleep","wake","calm","discuss","vote"]); all("step.", ["charmed","defense"]); all("tip.", ["custom"]);
["village","wolves","solo"].forEach((x) => { used.add("team." + x); used.add("goal." + x); });
["cupid","lovers","guard","seer","fox","wolves","lonewolf","witch","raven"].forEach((x) => { used.add("n.call." + x); used.add("n.end." + x); });
["wolves","poison","lone","vote","hunter","love","dead"].forEach((x) => { used.add("cause." + x); used.add("n.death." + x); });
["village","wolves","lonewolf","lovers","nobody"].forEach((x) => { used.add("end." + x); used.add("n.win." + x); });
["call","act","end"].forEach((x) => used.add("sub." + x));
["host","all","off"].forEach((x) => used.add("opt.voice." + x));
["seer","fox","guard","raven","lonewolf","hunter","successor","tiebreak","cupid","wolves","witch"].forEach((x) => { used.add("act." + x + ".title"); used.add("act." + x + ".hint"); });
["nightfall","lovers","wolves","dawn","mayor","discuss","vote","tiebreak","verdict","hunter","successor","deal","end"].forEach((x) => used.add("step." + x));
["join","kick","lobby"].forEach((x) => used.add("sys." + x));
["wolves","dead"].forEach((x) => used.add("chat.chan." + x));
["off","ok","nohost"].forEach((x) => used.add("conn." + x));
["sound","touch","ambient","voice","vib"].forEach((x) => used.add("set." + x));
const dyn = [...used].filter((k) => k.endsWith("."));
dyn.forEach((k) => used.delete(k));
for (const f of fs.readdirSync(path.join(__dirname, "../js/lang"))) eval(fs.readFileSync(path.join(__dirname, "../js/lang", f), "utf8"));
// Table des nouveautés : six textes par clé, mêmes variables partout
const X = window.LG_TEXTS;
const vars = (s) => JSON.stringify((String(s).match(/\{\w+\}/g) || []).sort());
let bad = 0;
for (const k of Object.keys(X)) {
  const base = k.replace("~", ""), a = X[k];
  if (a.length !== 6 || a.some((s) => !s || vars(s) !== vars(a[0]))) { bad++; console.log("texts.js :", k, "incomplet"); }
  if (k !== base && !(base in X) && !(base in D.fr)) { bad++; console.log("texts.js :", k, "sans version normale"); }
  if (k !== base && base in D.fr && vars(D.fr[base]) !== vars(a[0])) { bad++; console.log("texts.js :", k, "variables différentes"); }
}
for (const lang of Object.keys(D)) {
  const miss = [...used].filter((k) => !(k in D[lang]) && !(k in X));
  const extra = Object.keys(D[lang]).filter((k) => !(k in D.fr));
  const ph = Object.keys(D[lang]).filter((k) => D.fr[k] && JSON.stringify((D.fr[k].match(/\{\w+\}/g) || []).sort()) !== JSON.stringify((D[lang][k].match(/\{\w+\}/g) || []).sort()));
  if (miss.length || extra.length || ph.length) bad++;
  console.log(lang.padEnd(7), Object.keys(D[lang]).length, "clés", miss.length ? "MANQUE " + miss.join(",") : "", extra.length ? "EN TROP " + extra.join(",") : "", ph.length ? "VARIABLES " + ph.join(",") : "");
}
process.exit(bad ? 1 : 0);
