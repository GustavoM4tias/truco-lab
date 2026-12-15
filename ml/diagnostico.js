/* Diagnóstico das partidas gravadas: perfil de cada jogador e ERROS DE LÓGICA.
 * Uso: node ml/diagnostico.js [arquivo.jsonl=dados/partidas.jsonl]
 *
 * "Erro de lógica" = lance ruim que dá para provar só com o que o jogador via:
 *   - vitória garantida: ele tem uma carta que fecha a mão com certeza (ganha esta vaza e a vaza decide);
 *   - derrota garantida: nenhuma carta dele ganha ou empata a vaza que decide a mão.
 * Não é questão de estilo nem de sorte: é aritmética. Um bot bom nunca deveria cometer esses.
 */
const fs = require('fs');
const path = require('path');
const E = require('../plataforma/engine.js');
const A = require('../plataforma/analise.js');

const file = process.argv[2] || path.join(__dirname, '..', 'dados', 'partidas.jsonl');
const recs = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(A.normalize);

/* O que o jogador `p` pode provar neste instante, só com o view dele. */
function certainty(v) {
  const me = v.me, mr = v.manilha;
  const cur = v.rounds[v.roundIdx], op = cur.plays[1 - me], mine = cur.plays[me];
  if (mine || !v.hand.length) return { win: false, lose: false }; // já jogou nesta vaza: depende do outro
  const hs = v.hand.map(c => E.strength(c, mr));
  const after = w => E.resolveResults(v.results.concat([w]));
  const winEnds = after(me).done && after(me).winner === me;
  const tieEnds = after('t').done && after('t').winner === me;
  const loseEnds = after(1 - me).done && after(1 - me).winner === 1 - me;
  let win = false, lose = false;
  if (op) {
    const os = op.cov ? -1 : E.strength(op.c, mr);
    const best = Math.max(...hs);
    if ((winEnds && best > os) || (tieEnds && best >= os)) win = true;
    const tieLoses = after('t').done && after('t').winner === 1 - me;
    if (loseEnds && best < os) lose = true;
    if (loseEnds && tieLoses && best <= os) lose = true;
  } else if (winEnds) {
    // abrindo a vaza que decide: garantido só se a minha maior carta ganha de qualquer carta ainda não vista
    const known = new Set([v.vira.id]);
    v.hand.forEach(c => known.add(c.id));
    v.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    const unseenMax = Math.max(...E.makeDeck().filter(c => !known.has(c.id)).map(c => E.strength(c, mr)));
    if (Math.max(...hs) > unseenMax) win = true;
  }
  return { win, lose };
}

const who = (rec, p) => A.playerKey(rec, p);
const S = {};
const stat = k => S[k] || (S[k] = { certWin: 0, naoPediu: 0, correuGanho: 0, desistiuGanho: 0, certLose: 0, aceitouPerdido: 0, blefePerdido: 0, exemplos: [] });
for (const rec of recs) {
  E.replay(rec, (g, p, a, ev, hd) => {
    const v = g.viewFor(p);
    if (v.phase !== 'turn' && v.phase !== 'response') return;
    const c = certainty(v), s = stat(who(rec, p));
    const ex = (txt) => { if (s.exemplos.length < 6) s.exemplos.push(`${rec.names.join(' x ')} · mão ${hd.no} · vaza ${v.roundIdx + 1}: ${txt} (mão: ${v.hand.map(x => x.id).join(' ')}; mesa: ${(v.rounds[v.roundIdx].plays[1 - p] || {}).c ? v.rounds[v.roundIdx].plays[1 - p].c.id : '—'}; vira ${v.vira.id}; placar ${g.score[p]}x${g.score[1 - p]})`); };
    if (c.win) {
      s.certWin++;
      if (v.phase === 'response' && a.type === 'run') { s.correuGanho++; ex('CORREU do pedido com vitória garantida'); }
      else if (a.type === 'fold') { s.desistiuGanho++; ex('correu da mão com vitória garantida'); }
      else if (a.type !== 'raise' && v.legal.some(x => x.type === 'raise')) { s.naoPediu++; ex('não pediu/aumentou com vitória garantida'); }
    }
    if (c.lose) {
      s.certLose++;
      if (v.phase === 'response' && a.type !== 'run') { s.aceitouPerdido++; ex('ACEITOU/aumentou com derrota garantida'); }
      else if (v.phase === 'turn' && a.type === 'raise') s.blefePerdido++;
    }
  });
}

const an = A.analyze(recs, { samples: 400 });
const pct = (x, d = 0) => x == null ? '—' : (x * 100).toFixed(d) + '%';
console.log(`\n== ${recs.length} partidas, ${an.rows.length} decisões ==`);
for (const p of an.profiles) {
  console.log(`\n[${p.quem}] partidas ${p.partidas} (vitórias ${p.vitorias}) · mãos ${p.maos} (ganhou ${pct(p.maoGanha)}) · pontos/mão ${p.pontosPorMao == null ? '—' : p.pontosPorMao.toFixed(2)}`);
  console.log(`  pede truco ${pct(p.truco)} (${p.trucoPed}/${p.trucoOp}) · blefe ${pct(p.blefe)} · pede c/ mão forte ${pct(p.trucoForte)}`);
  console.log(`  resposta (${p.resp}): aceita ${pct(p.aceita)} · corre ${pct(p.corre)} · aumenta ${pct(p.aumenta)} · chance média ao aceitar ${pct(p.pAceitou)} / ao correr ${pct(p.pCorreu)}`);
  console.log(`  abre a 1ª com a maior ${pct(p.abreAlta)} (${p.abre1}) · armadilha ${pct(p.armadilha)} (${p.trapOp}) · coberta ${pct(p.coberta)} · desistiu ${p.desist} · onze: jogou ${pct(p.onzeJoga)} (${p.onzeN})`);
  if (p.msMediana != null) console.log(`  tempo mediano ${(p.msMediana / 1000).toFixed(1)} s · lances do relógio ${p.autos}`);
}
console.log('\n== Erros de lógica (prováveis só com o que o jogador via) ==');
for (const k in S) {
  const s = S[k];
  console.log(`\n[${k}] vitória garantida em ${s.certWin} decisões: não pediu ${s.naoPediu}, correu do pedido ${s.correuGanho}, desistiu ${s.desistiuGanho}`);
  console.log(`      derrota garantida em ${s.certLose} decisões: aceitou ${s.aceitouPerdido}, blefou ${s.blefePerdido}`);
  for (const e of s.exemplos) console.log('      · ' + e);
}
// como os pontos foram feitos
const how = {};
for (const rec of recs) for (const hd of rec.hands) if (hd.how && hd.winner != null) {
  const k = who(rec, hd.winner) === 'humano' ? 'humano' : 'bots';
  const h = how[k] || (how[k] = { cards: 0, run: 0, fold: 0, 'onze-run': 0, pts: 0 });
  h[hd.how]++; h.pts += hd.points;
}
console.log('\n== Como as mãos foram ganhas ==');
for (const k in how) console.log(`[${k}] nas cartas ${how[k].cards} · o outro correu do pedido ${how[k].run} · o outro correu da mão ${how[k].fold + how[k]['onze-run']} · pontos ${how[k].pts}`);
// calibração do estimador: a "chance de ganhar" bate com o que aconteceu?
const cal = [[0, .2], [.2, .4], [.4, .6], [.6, .8], [.8, 1.01]].map(([a, b]) => {
  const r = an.rows.filter(x => x.fase === 'turn' && x.vaza === 1 && x.abre_vaza && x.p_ganhar >= a && x.p_ganhar < b && x.ganhou_mao !== '');
  return `${pct(a)}–${pct(Math.min(b, 1))}: ganhou ${r.length ? pct(r.filter(x => x.ganhou_mao === 1).length / r.length) : '—'} (${r.length})`;
});
console.log('\n== Estimador × realidade (ao abrir a 1ª vaza) ==\n' + cal.join(' | '));
console.log('\nnúcleos de CPU:', require('os').cpus().length, '· memória livre (GB):', (require('os').freemem() / 1e9).toFixed(1));
