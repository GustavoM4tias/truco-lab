/* Combina duas tabelas do Mestre treinadas de forma independente (média ponderada pelo nº de mãos).
 * Duas rodadas de treino erram em lugares diferentes; a média reduz o ruído das situações raras.
 * Uso: node ml/combinar.js <tabelaA.js> <tabelaB.js> <saida.js> */
const path = require('path'), fs = require('fs');
const NA = 5;
function load(f) {
  const t = require(path.resolve(f)), b = Buffer.from(t.b64, 'base64'), n = b.readUInt32LE(0), m = new Map();
  for (let j = 0; j < n; j++) m.set(b.readUInt32LE(4 + j * 4), b.subarray(4 + n * 4 + j * NA, 4 + n * 4 + (j + 1) * NA));
  return { m, maos: t.meta.maos || 1 };
}
const A = load(process.argv[2]), B = load(process.argv[3]);
const wa = A.maos / (A.maos + B.maos), wb = 1 - wa;
const keys = [...new Set([...A.m.keys(), ...B.m.keys()])].sort((x, y) => x - y);
const n = keys.length, buf = Buffer.alloc(4 + n * 4 + n * NA);
buf.writeUInt32LE(n, 0);
let both = 0;
keys.forEach((k, j) => {
  const a = A.m.get(k), b = B.m.get(k);
  buf.writeUInt32LE(k, 4 + j * 4);
  if (a && b) both++;
  for (let i = 0; i < NA; i++) buf[4 + n * 4 + j * NA + i] = a && b ? Math.round(wa * a[i] + wb * b[i]) : (a || b)[i];
});
const meta = { maos: A.maos + B.maos, situacoes: n, combinada: true, final: true };
fs.writeFileSync(process.argv[4], '/* Estratégia do Mestre, combinada por ml/combinar.js. Não editar à mão. */\n(function(r){var t={meta:' + JSON.stringify(meta) + ',b64:"' + buf.toString('base64') +
  '"};if(typeof module!=="undefined"&&module.exports)module.exports=t;else r.TrucoMestreTabela=t;})(typeof window!=="undefined"?window:globalThis);\n');
console.log(`combinada: ${n} situações (${both} nas duas), ${(meta.maos / 1e6).toFixed(1)} mi de mãos, pesos ${wa.toFixed(2)}/${wb.toFixed(2)}`);
