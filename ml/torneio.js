/* Torneio de self-play: todos os bots contra todos.
 * Uso: node ml/torneio.js [partidas_por_confronto=200] [semente=data-de-hoje]
 * Grava as partidas inteiras em dados/selfplay/ e imprime a tabela de confrontos.
 * Com a mesma semente, o torneio inteiro sai igual (reprodutível).
 */
const fs = require('fs');
const path = require('path');
const B = require('../plataforma/bots.js');
const A = require('../plataforma/analise.js');

const N = Math.max(2, Number(process.argv[2]) || 200);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const seed = process.argv[3] || stamp;
const dir = path.join(__dirname, '..', 'dados', 'selfplay');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${stamp}_torneio_${N}.jsonl`);
const out = fs.openSync(file, 'w');

const ids = B.PROFILES.map(p => p.id);
const t0 = Date.now();
const lines = [];
let total = 0;
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  let w = 0;
  for (let k = 0; k < N; k++) {
    // metade das partidas com cada um sentado em cada cadeira e abrindo: tira a vantagem de posição
    const swap = k % 2 === 1, a = swap ? ids[j] : ids[i], b = swap ? ids[i] : ids[j];
    const g = B.simulateMatch(a, b, { seed: `${seed}:${ids[i]}:${ids[j]}:${k}`, firstMao: (k >> 1) % 2 });
    g.record.ts = t0;
    fs.writeSync(out, JSON.stringify(g.record) + '\n');
    if ((g.matchWinner === 0) !== swap) w++;
    total++;
  }
  const ic = A.wilson(w, N);
  const leitura = ic.lo > 0.5 ? `${ids[i]} é melhor` : ic.hi < 0.5 ? `${ids[j]} é melhor` : 'empate técnico';
  lines.push(`${ids[i].padEnd(13)} x ${ids[j].padEnd(13)} ${(ic.p * 100).toFixed(1).padStart(5)}%  IC95 ${(ic.lo * 100).toFixed(0)}–${(ic.hi * 100).toFixed(0)}%  ${leitura}`);
}
fs.closeSync(out);
console.log(`${total} partidas em ${((Date.now() - t0) / 1000).toFixed(1)} s (semente "${seed}")`);
console.log('vitórias do primeiro sobre o segundo:');
console.log(lines.join('\n'));
console.log('gravado em', path.relative(path.join(__dirname, '..'), file));
