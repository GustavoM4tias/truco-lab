/* Estudo dos pedidos (truco/6/9/12) do Mestre nas partidas reais: quanto rende pedir com mão fraca, média e forte.
 * Para cada pedido feito na vez dele, estima a chance de ganhar a mão naquele momento (sem ver as cartas do
 * adversário) e registra o desfecho. "Saldo" = pontos ganhos menos perdidos nas mãos em que ele pediu.
 * Uso: node ml/pedidos.js [arquivo.jsonl=dados/partidas-online.jsonl] */
const fs = require('fs'), path = require('path');
const E = require('../plataforma/engine.js'), B = require('../plataforma/bots.js'), M = require('../plataforma/mestre.js');
const file = process.argv[2] || path.join(__dirname, '..', 'dados', 'partidas-online.jsonl');
const desde = process.env.DESDE ? new Date(process.env.DESDE).getTime() : 0, jog = process.env.JOGADOR || '';
const L = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(m => m.names && m.names[1] === 'Mestre' && m.final && m.ts >= desde && (!jog || m.jogador === jog));
const rng = E.rngFrom(E.sha256('pedidos'));
const G = {};
const add = (k, x) => { const g = G[k] = G[k] || { n: 0, correu: 0, pagouGanhei: 0, pagouPerdi: 0, saldo: 0, base: 0 }; g.n++; g[x.res]++; g.saldo += x.pts; g.base += (2 * x.pw - 1) * x.valor; };
for (const rec of L) {
  const pend = {}; // mão -> primeiro pedido do Mestre naquela mão
  try {
    E.replay(rec, (g, p, a, ev, hd) => {
      if (p !== 1 || a.type !== 'raise') return;
      const v = g.viewFor(p);
      if (v.phase !== 'turn' || pend[v.handNo]) return;
      const c = M.certainty(v), pw = c.win ? 1 : c.lose ? 0 : B.estimate(v, rng, 400).win;
      pend[v.handNo] = { pw, vaza: v.roundIdx, valor: v.value, a: v.score[1], b: v.score[0] };
    });
  } catch (e) { continue; }
  for (const h of rec.hands) {
    const x = pend[h.no]; if (!x) continue;
    const ganhou = h.winner === 1, correu = /run/.test(h.how) && ganhou;
    x.res = correu ? 'correu' : ganhou ? 'pagouGanhei' : 'pagouPerdi'; x.pts = ganhou ? h.points : -h.points;
    const f = x.pw < 0.35 ? '1 fraca  (<35%)' : x.pw < 0.6 ? '2 média  (35–60%)' : x.pw < 0.999 ? '3 forte  (60%+)' : '4 certa';
    add('força ' + f, x); add('vaza ' + (x.vaza + 1), x); add('vaza ' + (x.vaza + 1) + ' · ' + f, x);
    add(x.a > x.b + 2 ? 'placar: na frente (3+)' : x.b > x.a + 2 ? 'placar: atrás (3+)' : 'placar: perto', x);
    if (x.pw < 0.35) add((x.a > x.b + 2 ? 'fraca, na frente' : x.b > x.a + 2 ? 'fraca, atrás' : 'fraca, perto'), x);
  }
}
console.log(`== pedidos do Mestre em ${L.length} partidas reais ==`);
for (const k of Object.keys(G).sort()) { const g = G[k]; const d = (g.saldo - g.base) / g.n; console.log(`${k.padEnd(30)} ${String(g.n).padStart(3)} pedidos · ele correu ${String(g.correu).padStart(3)} (${String(Math.round(100 * g.correu / g.n)).padStart(3)}%) · pagou: Mestre ganhou ${String(g.pagouGanhei).padStart(2)}, perdeu ${String(g.pagouPerdi).padStart(2)} · saldo ${((g.saldo >= 0 ? '+' : '') + g.saldo).padStart(4)} · sem pedir seria ${g.base.toFixed(0).padStart(4)} · pedir rendeu ${(d >= 0 ? '+' : '') + d.toFixed(2)}/pedido`); }
