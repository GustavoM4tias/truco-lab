/* Auditoria das mesas (API / Modo Mesa): refaz cada mesa e olha cada decisão de aposta do Mestre.
 * p = chance de ganhar a mão contra cartas ao acaso do adversário (B.estimate), só com o que o Mestre via.
 * Marca: PAGOU-FRACO (pagou com p baixo), CORREU-FORTE (correu com p alto), BLEFE (pediu com p baixo),
 * e mostra o que a tabela mandava (aceita/corre/aumenta ou cartas/coberta/pede).
 * Uso: node ml/mesa-audit.js [--tudo] [apelido]   (lê dados/mesas-estado.json; --baixar busca do banco antes) */
const fs = require('fs'), path = require('path');
require('../plataforma/mestre-tabela.js');
const E = require('../plataforma/engine.js'), B = require('../plataforma/bots.js'), M = require('../plataforma/mestre.js'), Mesa = require('../plataforma/mesa.js');
const ARQ = path.join(__dirname, '..', 'dados', 'mesas-estado.json');
(async () => {
  if (process.argv.includes('--baixar') || !fs.existsSync(ARQ)) {
    fs.readFileSync(path.join(__dirname, '..', 'plataforma', '.env.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
    const { neon } = require('../plataforma/node_modules/@neondatabase/serverless');
    const rows = await neon(process.env.DATABASE_URL)`select id, apelido, criada, estado from mesas order by criada`;
    fs.writeFileSync(ARQ, JSON.stringify(rows.map(r => r.estado)));
  }
  const tudo = process.argv.includes('--tudo'), filtro = process.argv.slice(2).filter(a => !a.startsWith('--'))[0];
  const mesas = JSON.parse(fs.readFileSync(ARQ, 'utf8')).filter(s => s.maos && s.maos.length && (filtro ? s.apelido === filtro : !/^Teste/.test(s.apelido || '')));  // mesas 'Teste' = a mesma mão repetida por script
  const rng = E.rngFrom(E.sha256('mesa-audit')), orig = M.decide;
  let cur = null;
  const NOVO = Object.assign({}, M.TILT), rn = E.rngFrom(E.sha256('novo'));
  const comNovo = (view, mem) => { // o que o Mestre de hoje faria na mesma situação (60 sorteios)
    const ant = {}; for (const k in NOVO) { ant[k] = M.TILT[k]; M.TILT[k] = NOVO[k]; }
    const c = {}; for (let i = 0; i < 60; i++) { const t = orig(view, rn, mem ? JSON.parse(JSON.stringify(mem)) : null).type; c[t] = (c[t] || 0) + 1; }
    for (const k in ant) M.TILT[k] = ant[k];
    return c;
  };
  M.decide = (view, r, mem) => {
    const nv = (view.phase === 'turn' || view.phase === 'response') ? comNovo(view, mem) : null;
    const a = orig(view, r, mem);
    if (view.phase === 'turn' || view.phase === 'response' || view.phase === 'onze') {
      const en = view.phase === 'onze' ? null : M.encode(view), pr = en ? ((en.idx2 >= 0 && M.lookup(en.idx2)) || M.lookup(en.idx)) : null;
      cur.push({ hand: view.handNo, phase: view.phase, ri: view.roundIdx, score: view.score.slice(), value: view.value, pend: view.pending ? view.pending.level : null,
        cards: view.hand.map(c => c.id).join(' '), vira: view.vira.id, res: view.results.map(w => w === 't' ? '=' : w === view.me ? 'M' : 'a').join(''),
        mesa: (() => { const c = view.rounds[view.roundIdx], o = c.plays[1 - view.me], m = c.plays[view.me]; return o ? 'dele ' + (o.cov ? 'coberta' : o.c.id) : m ? 'minha ' + (m.cov ? 'coberta' : m.c.id) : '—'; })(),
        p: B.estimate(view, rng, 600).win, cert: M.certainty(view), pr: pr ? Array.from(pr).map(x => Math.round(x / 2.55)) : null, a,
        nv, mem: mem ? { R: mem.R, A: mem.A, oppR: mem.oppRaises, hands: mem.hands, pubW: mem.pubW, pubL: mem.pubL } : null });
    }
    return a;
  };
  const TODAS = [];
  const T = { n: 0 }, add = (k, pts) => { const t = T[k] = T[k] || { n: 0, pts: 0 }; t.n++; t.pts += pts; };
  for (const st of mesas) {
    cur = [];
    let m; try { m = Mesa.montar(st); } catch (e) { continue; }
    const hands = (m.g.record.hands || []).filter(h => h.how);
    const res = no => { const h = hands.find(x => x.no === no); return h ? (h.winner == null ? 0 : h.winner === 1 ? h.points : -h.points) : null; };
    const linhas = [];
    for (const d of cur) {
      const r = res(d.hand); if (r == null) continue;
      TODAS.push({ ap: st.apelido, mesa: st.id, hand: d.hand, phase: d.phase, ri: d.ri, value: d.value, pend: d.pend, p: +d.p.toFixed(3), t: d.a.type, win: d.cert.win, lose: d.cert.lose, r, score: d.score, how: (hands.find(x => x.no === d.hand) || {}).how, pr: d.pr, mem: d.mem, mesaC: d.mesa });
      const t = d.a.type; let tag = null;
      if (d.phase === 'response') {
        const k = d.p < 0.25 ? 'fraca' : d.p < 0.5 ? 'média-' : d.p < 0.75 ? 'média+' : 'forte';
        add(`resposta ${t} · mão ${k}`, r);
        if (t === 'accept' && d.p < 0.2 && !d.cert.win) tag = 'PAGOU-FRACO';
        if (t === 'run' && d.p >= 0.5) tag = 'CORREU-FORTE';
        if (t === 'raise' && d.p < 0.5 && !d.cert.win) tag = 'AUMENTOU-FRACO';
      } else if (d.phase === 'turn' && t === 'raise') {
        const k = d.cert.win ? 'ganha certa' : d.cert.lose ? 'perdida' : d.p < 0.35 ? 'fraca' : d.p < 0.6 ? 'média' : 'forte';
        add(`pedido ${d.value}→ · mão ${k}`, r);
        if (!d.cert.win && d.p < 0.35) tag = 'BLEFE';
      } else if (d.phase === 'onze') add(`onze ${t} · p ${d.p < 0.4 ? '<40' : d.p < 0.55 ? '40-55' : '55+'}`, r);
      const mudou = d.nv && (d.nv[t] || 0) < 30;
      if (mudou) { tag = (tag ? tag + ' ' : '') + 'MUDA→' + Object.entries(d.nv).map(([k, n]) => k + ' ' + Math.round(n / 0.6) + '%').join(', '); add('decisões que mudam', r); }
      if (tag || tudo) linhas.push(`  ${tag || '·'} mão ${d.hand} v${d.ri + 1} [${d.res}] placar a${d.score[0]}×M${d.score[1]} vira ${d.vira} M[${d.cards}] mesa ${d.mesa} vale ${d.value}${d.pend ? ' pedido ' + d.pend : ''} → ${t}${d.a.cov ? ' coberta' : ''} | p=${(d.p * 100).toFixed(0)}% tabela=${d.pr ? d.pr.join('/') : '—'} mem R${d.mem.R}/A${d.mem.A} pediu ${d.mem.oppR}/${d.mem.hands} pub ${d.mem.pubW}/${d.mem.pubL} | mão deu ${r > 0 ? '+' : ''}${r}`);
    }
    if (linhas.length) console.log(`\n## ${st.id} ${st.apelido}\n` + linhas.join('\n'));
  }
  fs.writeFileSync(path.join(__dirname, '..', 'dados', 'derivados', 'mesa-decisoes.json'), JSON.stringify(TODAS)); // todas as decisões, para análise
  console.log('\n== saldo do Mestre por tipo de decisão (pontos da mão em que a decisão aconteceu) ==');
  for (const k of Object.keys(T).sort()) if (k !== 'n') console.log(`${k.padEnd(34)} ${String(T[k].n).padStart(3)} vezes  saldo ${T[k].pts > 0 ? '+' : ''}${T[k].pts}`);
})().catch(e => { console.error('falhou: ' + (e.stack || e)); process.exit(1); });
