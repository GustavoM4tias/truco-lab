/* Baixa as mesas do Modo Mesa / API (terminadas ou não) e refaz cada uma em registro de partida.
 * Grava dados/partidas-mesa.jsonl (uma linha por mesa, só mãos completas) e imprime um resumo por adversário.
 * Nas mãos da mesa, start[0] (adversário) só tem as cartas que ele jogou; o resto é null.
 * Uso: node ml/mesas.js [--log]   (--log imprime cada mão em uma linha) */
const fs = require('fs'), path = require('path');
const env = path.join(__dirname, '..', 'plataforma', '.env.local');
fs.readFileSync(env, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
require('../plataforma/mestre-tabela.js');
const Mesa = require('../plataforma/mesa.js');
const { neon } = require('../plataforma/node_modules/@neondatabase/serverless');
(async () => {
  const q = neon(process.env.DATABASE_URL);
  const rows = await q`select id, apelido, fim, criada, estado from mesas order by criada`;
  const out = [];
  for (const r of rows) {
    let m; try { m = Mesa.montar(r.estado); } catch (e) { console.error('mesa ' + r.id + ': ' + e.message); continue; }
    const rec = JSON.parse(JSON.stringify(m.g.record));
    rec.hands = (rec.hands || []).filter(h => h.how);
    if (!rec.hands.length) continue;
    rec.id = 'mesa-' + r.id; rec.kind = 'mesa'; rec.ts = r.estado.ts || +new Date(r.criada); rec.jogador = r.apelido || null; rec.terminada = !!m.g.over;
    if (!rec.final) rec.final = rec.hands[rec.hands.length - 1].score;
    out.push(rec);
  }
  fs.writeFileSync(path.join(__dirname, '..', 'dados', 'partidas-mesa.jsonl'), out.map(x => JSON.stringify(x)).join('\n') + '\n');
  const by = {};
  for (const r of out) { const b = by[r.jogador] = by[r.jogador] || { mesas: 0, fim: 0, vitMestre: 0, maos: 0, ptsAdv: 0, ptsMestre: 0 };
    b.mesas++; b.maos += r.hands.length; if (r.terminada) { b.fim++; if (r.winner === 1) b.vitMestre++; }
    for (const h of r.hands) if (h.winner != null) b[h.winner === 1 ? 'ptsMestre' : 'ptsAdv'] += h.points; }
  console.table(by);
  if (process.argv.includes('--log')) for (const r of out) {
    console.log(`\n## ${r.id} ${r.jogador} ${r.terminada ? 'FIM ' + r.final.join('x') : 'parada'}`);
    let sc = [0, 0];
    for (const h of r.hands) {
      const ev = h.events.filter(e => e.t !== 'deal').map(e => { const w = e.p === 1 ? 'M' : e.p === 0 ? 'a' : '';
        return e.t === 'play' ? w + ':' + (e.cov ? '(' + (e.c || '?') + ')' : e.c) : e.t === 'raise' ? w + ':PEDE' + e.level : e.t === 'accept' ? w + ':aceita' : e.t === 'run' ? w + ':CORRE' : e.t === 'fold' ? w + ':desiste' : e.t === 'go' ? w + ':vou' : e.t === 'round' ? '|' + (e.w === 't' ? '=' : e.w === 1 ? 'M' : 'a') : null; }).filter(Boolean).join(' ');
      console.log(`${sc.join('x')} ${h.kind === 'normal' ? '' : h.kind + ' '}v${h.vira} mao${h.mao === 1 ? 'M' : 'a'} M[${h.start[1].join(' ')}] ${ev} => ${h.winner == null ? '0' : (h.winner === 1 ? 'M' : 'a') + '+' + h.points}`);
      sc = h.score || sc;
    }
  }
})().catch(e => { console.error('falhou: ' + e.message); process.exit(1); });
