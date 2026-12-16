/* Medição de sorte: separa o que foi carta do que foi jogo.
 * Para cada mão, calcula quem levaria com as cartas ABERTAS e os dois jogando perfeito, sem aposta ("mão boa").
 * Depois compara: % de mãos boas (sorte) × % dos pontos que o jogador realmente fez (resultado).
 * A diferença é o que veio de decisão: aposta, blefe, leitura.
 * Uso: node ml/sorte.js [arquivo.jsonl=dados/partidas-online.jsonl] [bot=Mestre] */
const fs = require('fs'), path = require('path');
const E = require('../plataforma/engine.js');
function abertas(hands, mr, leader, res) { // devolve 0, 1 ou null (ninguém)
  const r = E.resolveResults(res);
  if (r.done) return r.winner;
  const st = c => E.strength(E.cardFromId(c), mr), o = 1 - leader;
  let best = null;
  for (const a of hands[leader]) {
    let pior = null;
    for (const b of hands[o]) {
      const x = st(a), y = st(b), w = x > y ? leader : y > x ? o : 't';
      const nh = [[], []]; nh[leader] = hands[leader].filter(c => c !== a); nh[o] = hands[o].filter(c => c !== b);
      const v = abertas(nh, mr, w === 't' ? leader : w, res.concat([w])), sc = v === o ? 1 : v == null ? 0.5 : 0;
      if (pior == null || sc > pior.sc) pior = { sc, v };
    }
    if (best == null || 1 - pior.sc > best.sc) best = { sc: 1 - pior.sc, v: pior.v };
  }
  return best.v;
}
function medir(recs) { // do ponto de vista do jogador 0
  const s = { partidas: recs.length, vitorias: 0, maos: 0, boas: 0, pts: 0, ptsAdv: 0 };
  for (const m of recs) {
    if (m.final && m.final[0] > m.final[1]) s.vitorias++;
    for (const h of m.hands) {
      if (!h.start || h.start[0].some(c => !c) || h.start[1].some(c => !c)) continue;
      const w = abertas([h.start[0].slice(), h.start[1].slice()], E.manilhaRank(E.cardFromId(h.vira)), h.mao, []);
      s.maos++; s.boas += w === 0 ? 1 : w == null ? 0.5 : 0;
      if (h.winner === 0) s.pts += h.points; else if (h.winner === 1) s.ptsAdv += h.points;
    }
  }
  s.sorte = s.maos ? s.boas / s.maos : 0;
  s.resultado = s.pts + s.ptsAdv ? s.pts / (s.pts + s.ptsAdv) : 0;
  s.jogo = s.resultado - s.sorte; // > 0: fez mais pontos do que as cartas davam
  return s;
}
module.exports = { abertas, medir };
if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, '..', 'dados', 'partidas-online.jsonl'), bot = process.argv[3] || 'Mestre';
  const L = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(m => m.names && m.names[1] === bot && m.final).sort((a, b) => a.ts - b.ts);
  const pc = x => (100 * x).toFixed(0).padStart(3) + '%', sg = x => (x >= 0 ? '+' : '') + (100 * x).toFixed(0);
  const linha = (nome, s) => console.log(`${nome.padEnd(26)} ${String(s.partidas).padStart(3)} partidas · venceu ${String(s.vitorias).padStart(2)} · mãos boas ${pc(s.sorte)} · pontos ${pc(s.resultado)} · jogo ${sg(s.jogo).padStart(4)} pts %`);
  console.log(`== sorte × jogo contra ${bot} (ponto de vista do humano; "jogo" negativo = o ${bot} jogou melhor que as cartas) ==`);
  const porJog = {};
  for (const m of L) (porJog[m.jogador || 'sem apelido'] = porJog[m.jogador || 'sem apelido'] || []).push(m);
  for (const [j, ms] of Object.entries(porJog)) {
    linha(j + ' (tudo)', medir(ms));
    for (let i = 0; i < ms.length; i += 6) { const b = ms.slice(i, i + 6); linha(`  partidas ${i + 1}–${i + b.length}`, medir(b)); }
  }
  linha('TODOS', medir(L));
}
