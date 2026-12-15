/* Tabela de "chance de ganhar a PARTIDA" para cada placar (meu x dele), entre dois jogadores iguais.
 * Uso: node ml/equidade.js [partidas=1500]
 * 1) joga Mestre × Mestre e mede quantos pontos uma mão normal costuma valer;
 * 2) mede a distribuição da força de uma mão sem aposta (para a mão de onze);
 * 3) resolve de trás para a frente: W[a][b] = média de W nos placares seguintes.
 * Com W, o risco de cada aposta vira conta: "se eu pagar e perder, vou de W[a][b] para W[a][b+3]".
 */
const E = require('../plataforma/engine.js'), B = require('../plataforma/bots.js'), M = require('../plataforma/mestre.js');
const N = parseInt(process.argv[2] || '1500', 10);
const D = { 0: 0, 1: 0, 3: 0, 6: 0, 9: 0, 12: 0 };
let nh = 0;
for (let i = 0; i < N; i++) {
  const g = B.simulateMatch('mestre', 'mestre', { seed: 'eq' + i });
  for (const h of g.record.hands) if (h.kind === 'normal') { D[h.winner == null ? 0 : h.points]++; nh++; }
}
const P = {}; for (const k of [1, 3, 6, 9, 12]) P[k] = D[k] / (nh - D[0]);
// força de uma mão qualquer no início (chance de ganhar a mão sem aposta)
const rng = E.rngFrom(E.sha256('eq-forca')), F = [];
for (let i = 0; i < 3000; i++) {
  const g = new E.Game({ seed: 'f' + i }).start();
  F.push(B.estimate(g.viewFor(i & 1), rng, 200).win);
}
const W = Array.from({ length: 12 }, () => new Array(12).fill(0));
const w = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : W[a][b];
W[11][11] = 0.5;
const th = {};
for (let b = 10; b >= 0; b--) { // eu com 11: jogo (vale 3) ou corro (1 para ele)
  const run = w(11, b + 1), lose = w(11, b + 3);
  let s = 0; for (const p of F) s += Math.max(run, p + (1 - p) * lose);
  W[11][b] = s / F.length; W[b][11] = 1 - W[11][b];
  th[b] = +((run - lose) / (1 - lose)).toFixed(3);
}
for (let sum = 20; sum >= 0; sum--) for (let a = Math.min(10, sum); a >= 0; a--) {
  const b = sum - a; if (b > 10 || b < 0) continue;
  let s = 0; for (const k of [1, 3, 6, 9, 12]) s += P[k] * 0.5 * (w(a + k, b) + w(a, b + k));
  W[a][b] = s;
}
console.log('pontos por mão normal:', Object.entries(P).map(([k, v]) => `${k}: ${(100 * v).toFixed(1)}%`).join(' · '));
console.log('mão de onze — chance mínima para jogar, por placar do adversário:', JSON.stringify(th));
console.log('W=' + JSON.stringify(W.map(r => r.map(x => +x.toFixed(3)))));
const pst = (a, b, V, L) => (w(a, b + V) - w(a, b + L)) / (w(a + L, b) - w(a, b + L));
console.log('\nChance mínima para ACEITAR um truco (na conta de pontos seria sempre 33%):');
for (const [a, b] of [[0, 0], [3, 3], [6, 6], [9, 9], [10, 10], [3, 9], [9, 3], [5, 10], [10, 5], [8, 8]]) console.log(`  ${a}×${b}: ${(100 * pst(a, b, 1, 3)).toFixed(0)}%`);
