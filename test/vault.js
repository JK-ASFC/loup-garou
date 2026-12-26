// Clé de secours partagée entre les joueurs : node test/vault.js
const fs = require("fs"), path = require("path");
global.window = { LG_CONFIG: {}, addEventListener() {}, crypto: globalThis.crypto };
global.location = { search: "" };
global.document = { getElementById: () => null, addEventListener() {} };
try { global.localStorage = { getItem: () => null, setItem() {} }; } catch (e) { /* déjà fourni */ }
(0, eval)(fs.readFileSync(path.join(__dirname, "../js/net.js"), "utf8"));
const N = window.LGNet;
let ok = 0, ko = 0;
const check = (name, c) => { if (c) ok++; else { ko++; console.log("ÉCHEC :", name); } };
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
for (let n = 2; n <= 30; n++) {
  const t = Math.max(2, Math.ceil(n / 3)), raw = N.newRawKey(), parts = N.splitKey(raw, n, t);
  const mix = parts.slice().sort(() => Math.random() - 0.5);
  check(`${n} joueurs : ${t} morceaux suffisent`, same(N.joinKey(mix.slice(0, t)), raw));
  check(`${n} joueurs : ${t - 1} morceaux ne suffisent pas`, !same(N.joinKey(mix.slice(0, t - 1)), raw));
}
(async () => {
  const raw = N.newRawKey(), box = await N.seal(await N.vaultKey(raw), { code: "ABCD" });
  check("l'état se rouvre avec la bonne clé", (await N.open(await N.vaultKey(raw), box)).code === "ABCD");
  check("refusé avec une autre clé", await N.open(await N.vaultKey(N.newRawKey()), box).then(() => false, () => true));
  console.log(ko ? `${ko} échec(s)` : `OK : ${ok} vérifications de la clé de secours`);
  process.exit(ko ? 1 : 0);
})();
