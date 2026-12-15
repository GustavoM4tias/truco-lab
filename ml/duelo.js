/* Duelo direto entre duas tabelas do Mestre, com cartas espelhadas.
 * Uso: node ml/duelo.js <tabelaA.js> <tabelaB.js> [pares=2000] [adaptA=1] [adaptB=1] */
const path = require('path');
const E = require('../plataforma/engine.js');
function load(tab) {
  process.env.MESTRE_TABELA = path.resolve(tab);
  const f = require.resolve('../plataforma/mestre.js');
  delete require.cache[f];
  const m = require(f); m.tableSize();
  return m;
}
const MA = load(process.argv[2]), MB = load(process.argv[3]);
const pairs = parseInt(process.argv[4] || '2000', 10), adA = process.argv[5] !== '0', adB = process.argv[6] !== '0';
let w = 0, n = 0, pts = 0;
for (let k = 0; k < pairs; k++) for (const seat of [0, 1]) {
  const s = 'duelo:' + k, rA = E.rngFrom(E.sha256(s + 'a')), rB = E.rngFrom(E.sha256(s + 'b'));
  const mA = adA ? MA.newMem() : null, mB = adB ? MB.newMem() : null;
  const g = new E.Game({ seed: s }).start();
  let guard = 0;
  while (!g.over && guard++ < 5000) {
    if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
    const p = g.h.turn, v = g.viewFor(p);
    let a = p === seat ? MA.decide(v, rA, mA) : MB.decide(v, rB, mB);
    if (!g.isLegal(p, a)) a = g.legal(p)[0];
    g.act(p, a);
  }
  n++; if (g.matchWinner === seat) w++; pts += g.score[seat] - g.score[1 - seat];
}
const z = 1.96, p = w / n, m = z * Math.sqrt(p * (1 - p) / n);
console.log(`A (${path.basename(process.argv[2])}, ${MA.tableSize()}) × B (${path.basename(process.argv[3])}, ${MB.tableSize()}): A ganhou ${(100 * p).toFixed(1)}% [${(100 * (p - m)).toFixed(1)}–${(100 * (p + m)).toFixed(1)}] de ${n}`);
