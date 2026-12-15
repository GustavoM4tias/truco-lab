/* O que o Mestre faria no lugar do humano, decisão por decisão.
 * Uso: node ml/comparar.js [arquivo.jsonl=dados/partidas.jsonl]
 * Para cada decisão do humano, olha na tabela do Mestre a frequência da ação que o humano escolheu.
 * "Divergência" = o Mestre faria aquilo em menos de 5% das vezes. Não é prova de erro (pode ter sido
 * clique errado, ou leitura do adversário), mas mostra onde os estilos se separam.
 */
const fs = require('fs');
const path = require('path');
const E = require('../plataforma/engine.js');
const A = require('../plataforma/analise.js');
const B = require('../plataforma/bots.js');
const M = require('../plataforma/mestre.js');

const file = process.argv[2] || path.join(__dirname, '..', 'dados', 'partidas.jsonl');
const recs = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => A.normalize(JSON.parse(l)));
M.tableSize(); // carrega a tabela
const cat = {}, ex = [];
const add = (k, f) => { const c = cat[k] || (cat[k] = { n: 0, div: 0, soma: 0 }); c.n++; c.soma += f; if (f < 0.05) c.div++; };
let semTabela = 0, pontosFold = 0, folds = 0;
for (const rec of recs) {
  E.replay(rec, (g, p, a, ev, hd) => {
    if (A.playerKey(rec, p) !== 'humano') return;
    const v = g.viewFor(p);
    if (v.phase !== 'turn' && v.phase !== 'response') return;
    if (a.type === 'fold') { folds++; pontosFold += v.value; add('correr da mão na própria vez', 0); return; }
    const en = M.encode(v), pr = M.lookup(en.idx);
    if (!pr) { semTabela++; return; }
    let slot, nome;
    if (v.phase === 'response') { slot = a.type === 'accept' ? 0 : a.type === 'run' ? 1 : 4; nome = 'resposta: ' + ({ accept: 'aceitar', run: 'correr', raise: 'aumentar' })[a.type]; }
    else if (a.type === 'raise') { slot = 4; nome = 'pedir truco/aumento'; }
    else if (a.cov) { slot = 3; nome = 'jogar coberta'; }
    else {
      const s = M.s14(v.hand[a.index], v.manilha);
      slot = en.hand.findIndex(x => x.s === s);
      const abre = !v.rounds[v.roundIdx].plays[1 - p];
      nome = (abre ? 'abrir vaza ' : 'responder vaza ') + (v.roundIdx + 1);
    }
    let tot = 0; for (let i = 0; i < 5; i++) tot += pr[i];
    const f = tot ? pr[slot] / tot : 0;
    add(nome, f);
    if (f < 0.05 && ex.length < 14) {
      const best = [...pr].map((x, i) => [x, i]).sort((x, y) => y[0] - x[0])[0];
      const lab = v.phase === 'response' ? { 0: 'aceitar', 1: 'correr', 4: 'aumentar' }[best[1]] : best[1] === 4 ? 'pedir' : best[1] === 3 ? 'coberta' : 'jogar ' + v.hand[en.hand[best[1]].i].id;
      const op = v.rounds[v.roundIdx].plays[1 - p];
      ex.push(`${rec.names[1]} · mão ${hd.no} · vaza ${v.roundIdx + 1} · placar ${g.score[p]}x${g.score[1 - p]} · vira ${v.vira.id} · sua mão ${v.hand.map(c => c.id).join(' ')} · mesa ${op ? (op.c ? op.c.id : 'coberta') : '—'} · você: ${a.type === 'play' ? 'jogou ' + v.hand[a.index].id + (a.cov ? ' coberta' : '') : a.type} · Mestre: ${lab} (${Math.round(100 * best[0] / tot)}%)`);
    }
  });
}
console.log('\n== Decisões do humano vistas pela tabela do Mestre ==');
let N = 0, D = 0;
for (const k of Object.keys(cat).sort()) {
  const c = cat[k]; N += c.n; D += c.div;
  console.log(`${k.padEnd(30)} ${String(c.n).padStart(4)} decisões · Mestre faria igual em média ${(100 * c.soma / c.n).toFixed(0).padStart(3)}% das vezes · divergências ${c.div}`);
}
console.log(`\nTOTAL ${N} decisões · ${D} divergências (${(100 * D / N).toFixed(0)}%) · ${semTabela} sem situação na tabela`);
console.log(`Correu da mão na própria vez ${folds} vezes, entregando ${pontosFold} pontos sem o adversário precisar pedir.`);
console.log('\nExemplos de divergência:');
for (const e of ex) console.log(' · ' + e);
