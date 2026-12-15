/* Auditoria das partidas humano × Mestre: placar e jogadas do Mestre que merecem conferência.
 * Uso: node ml/auditoria.js [arquivo.jsonl=dados/partidas.jsonl] [bot=mestre]
 * Para cada decisão do Mestre, refaz a situação (só o que ele via) e marca:
 *  DOMINADA  — perdeu a vaza com uma carta mais alta tendo outra mais baixa (desperdício);
 *  COBERTA   — jogou coberta uma carta que podia ganhar ou empatar a vaza;
 *  CERTEZA   — tinha vitória garantida e não pediu, ou derrota garantida e pagou;
 *  CORREU    — correu de um pedido: mostra a chance real de ganhar e o que a tabela mandava;
 *  BLEFE     — pediu com derrota já garantida.
 */
const fs = require('fs'), path = require('path');
const E = require('../plataforma/engine.js'), A = require('../plataforma/analise.js'), B = require('../plataforma/bots.js'), M = require('../plataforma/mestre.js');
const file = process.argv[2] || path.join(__dirname, '..', 'dados', 'partidas.jsonl'), bot = process.argv[3] || 'mestre';
M.tableSize();
const recs = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => A.normalize(JSON.parse(l))).filter(r => r.players && r.players.some(p => p && p.id === bot));
const rng = E.rngFrom(E.sha256('auditoria'));
const cnt = {}, lines = [];
let hw = 0, pts = [0, 0], hands = 0, dec = 0;
recs.forEach((rec, mi) => {
  const bp = rec.players.findIndex(p => p && p.id === bot), hp = 1 - bp;
  if (rec.winner === hp) hw++;
  pts[0] += rec.final ? rec.final[hp] : 0; pts[1] += rec.final ? rec.final[bp] : 0; hands += rec.hands.length;
  lines.push(`\n— Partida ${mi + 1} · ${new Date(rec.ts).toLocaleTimeString('pt-BR')} · Você ${rec.final ? rec.final[hp] : '?'} × ${rec.final ? rec.final[bp] : '?'} Mestre${rec.abandoned ? ' (abandonada)' : ''}`);
  E.replay(rec, (g, p, a, ev, hd) => {
    if (p !== bp) return;
    const v = g.viewFor(p);
    if (v.phase !== 'turn' && v.phase !== 'response') return;
    dec++;
    const mr = v.manilha, cur = v.rounds[v.roundIdx], op = cur.plays[1 - p], mine = cur.plays[p];
    const hs = v.hand.map(c => M.s14(c, mr)), cert = M.certainty(v);
    const where = `mão ${hd.no} vaza ${v.roundIdx + 1} · placar V${g.score[hp]}×M${g.score[bp]} · vira ${v.vira.id} · Mestre tinha ${v.hand.map(c => c.id).join(' ') || '(nada)'} · mesa ${op ? (op.c ? op.c.id : 'coberta') : mine ? 'dele: ' + (mine.cov ? 'coberta' : mine.c.id) : '—'} · vale ${v.value}`;
    const flag = (k, t) => { cnt[k] = (cnt[k] || 0) + 1; lines.push(`  [${k}] ${where} → ${t}`); };
    const pr = M.lookup(M.encode(v).idx);
    const tab = pr ? (() => { let t = 0; for (const x of pr) t += x; return [...pr].map(x => Math.round(100 * x / t)); })() : null;
    if (a.type === 'play') {
      const s = hs[a.index], os = op ? (op.cov ? -1 : M.s14(op.c, mr)) : null, low = Math.min(...hs);
      if (!a.cov && os != null && s < os && s > low) flag('DOMINADA', `jogou ${v.hand[a.index].id} (perde) tendo carta menor`);
      if (a.cov && (os == null || s >= os)) flag('COBERTA', `cobriu ${v.hand[a.index].id}${os == null ? ' abrindo a vaza' : ', que ganhava/empatava'}`);
      if (cert.win && v.canRaise) flag('CERTEZA', 'vitória garantida e não pediu');
    } else if (a.type === 'run') {
      const pw = B.estimate(v, rng, 2000).win;
      flag('CORREU', `chance de ganhar ${Math.round(100 * pw)}% · tabela: aceitar ${tab ? tab[0] : '?'}% / correr ${tab ? tab[1] : '?'}% / aumentar ${tab ? tab[4] : '?'}%${cert.win ? ' · TINHA VITÓRIA GARANTIDA' : ''}`);
    } else if (a.type === 'raise' && cert.lose) flag('BLEFE', `pediu ${ev.level || ''} com a vaza decisiva já perdida · tabela manda pedir ${tab ? tab[4] : '?'}%`);
    else if (a.type === 'accept' && cert.lose) flag('CERTEZA', 'pagou com derrota garantida');
  });
});
console.log(`== ${recs.length} partidas contra o ${bot}: você ganhou ${hw}, perdeu ${recs.length - hw} · pontos ${pts[0]} × ${pts[1]} · ${hands} mãos · ${dec} decisões do Mestre ==`);
console.log(lines.join('\n'));
console.log('\nResumo: ' + (Object.keys(cnt).map(k => `${k} ${cnt[k]}`).join(' · ') || 'nada marcado'));
