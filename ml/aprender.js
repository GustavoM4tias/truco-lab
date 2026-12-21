/* Reanálise do histórico: recalcula, a partir das mesas reais, os números que o Mestre por conta usa
 * (plataforma/mestre-conta.js, objeto P) e mostra o quanto as previsões dele batem com o que aconteceu.
 *
 *   node ml/aprender.js            usa dados/mesas-estado.json
 *   node ml/aprender.js --baixar   baixa as mesas do banco antes
 *
 *   node ml/aprender.js --aplicar  grava os números novos em plataforma/mestre-conta.js (bloco APRENDIDO)
 *
 * Sem --aplicar não altera o Mestre: só grava dados/derivados/modelo-conta.json com os números novos, os atuais e a
 * conferência. Trocar os números do Mestre é uma versão nova: só a pedido, depois de olhar este relatório.
 */
const fs = require('fs'), path = require('path');
require('../plataforma/mestre-tabela.js');
const E = require('../plataforma/engine.js'), M = require('../plataforma/mestre.js'), Mesa = require('../plataforma/mesa.js'), CT = require('../plataforma/mestre-conta.js');
const ARQ = path.join(__dirname, '..', 'dados', 'mesas-estado.json'), SAIDA = path.join(__dirname, '..', 'dados', 'derivados', 'modelo-conta.json');

(async () => {
  if (process.argv.includes('--baixar') || !fs.existsSync(ARQ)) {
    fs.readFileSync(path.join(__dirname, '..', 'plataforma', '.env.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
    const { neon } = require('../plataforma/node_modules/@neondatabase/serverless');
    const rows = await neon(process.env.DATABASE_URL)`select id, apelido, criada, estado from mesas order by criada`;
    fs.writeFileSync(ARQ, JSON.stringify(rows.map(r => r.estado)));
  }
  const mesas = JSON.parse(fs.readFileSync(ARQ, 'utf8')).filter(s => s.maos && s.maos.length && !/^teste/i.test(s.apelido || ''));
  const ATUAL = JSON.parse(JSON.stringify(CT.P)), ctx = { wq: M.wq, nextLevel: E.nextLevel, cg: 1, cp: 1 }, snap = v => JSON.parse(JSON.stringify(v));

  /* ---- 1. refaz todas as mesas e guarda as situações que ensinam alguma coisa ---- */
  const orig = M.decide; let cur;
  const PAGO = [], PEDIDO = [], MAOS = [];
  M.decide = (view, r, mem) => {
    const a = orig(view, r, mem);
    if (view.kind === 'normal' && ((view.phase === 'turn' && a.type === 'raise') || (view.phase === 'response' && a.type === 'accept'))) cur.push({ view: snap(view), mem: mem ? snap(mem) : null, a: a.type });
    return a;
  };
  let partidas = 0, vit = 0;
  for (const st of mesas) {
    cur = []; let m; try { m = Mesa.montar(st); } catch (e) { continue; }
    const hs = (m.g.record.hands || []).filter(h => h.how && h.winner != null);
    if (m.g.over) { partidas++; if (m.g.score[1] > m.g.score[0]) vit++; }
    for (const h of hs) MAOS.push(h);
    for (const d of cur) {
      const h = hs.find(x => x.no === d.view.handNo); if (!h) continue;
      const win = h.winner === 1 ? 1 : 0;
      if (d.a === 'accept') PAGO.push({ view: d.view, mem: d.mem, win, alto: d.view.pending.level > 3, naMesa: !!d.view.rounds[d.view.roundIdx].plays[d.view.me] });
      else {
        const L = E.nextLevel(d.view.value), i = h.events.findIndex(e => e.t === 'raise' && e.p === 1 && e.level === L); if (i < 0 || !h.events[i + 1]) continue;
        const nx = h.events[i + 1], fold = nx.t === 'run' && nx.p === 0 ? 1 : 0;
        PEDIDO.push({ view: d.view, mem: d.mem, fold, win, net: (h.winner === 1 ? 1 : -1) * h.value, mostrou: !fold && h.how === 'cards' && h.value === L, V: d.view.value, ri: d.view.roundIdx, resp: !!d.view.rounds[d.view.roundIdx].plays[1 - d.view.me] });
      }
    }
  }
  M.decide = orig;
  console.log(`mesas ${mesas.length} · partidas terminadas ${partidas} (Mestre ganhou ${vit}, ${(100 * vit / Math.max(1, partidas)).toFixed(0)}%) · mãos ${MAOS.length}`);
  console.log(`situações: ${PAGO.length} pedidos dele pagos pelo Mestre · ${PEDIDO.length} pedidos do Mestre`);

  /* ---- 2. como gente joga as cartas (mãos com as 3 cartas dele à vista) ---- */
  const R = '4567QJKA23', NP = '♦♠♥♣', str = (c, v) => { const r = R.indexOf(c[0]), mm = (R.indexOf(v[0]) + 1) % 10; return r === mm ? 10 + NP.indexOf(c[1]) : r; };
  const l1M = [0, 0, 0], l1N = [0, 0, 0]; let comG = 0, entregou = 0, vistas = 0;
  for (const h of MAOS) {
    const plays = h.events.filter(e => e.t === 'play'), op = plays.filter(e => e.p === 0);
    if (op.length < 3 || op.some(e => !e.c || e.cov)) continue;
    vistas++;
    const hand = op.map(e => str(e.c, h.vira)).sort((a, b) => a - b), p0 = plays[0], p1 = plays[1];
    if (p0.p === 0) { const s = str(p0.c, h.vira), pos = s === hand[2] ? 2 : s === hand[0] ? 0 : 1; (hand[2] >= 10 ? l1M : l1N)[pos]++; }
    else if (p1 && p1.p === 0 && p0.c && !p0.cov) { const cm = str(p0.c, h.vira), s = str(p1.c, h.vira), lw = hand.findIndex(x => x > cm); if (lw > 0) { comG++; if (s < cm) entregou++; } }
  }
  const norm = a => { const t = a[0] + a[1] + a[2] || 1; return a.map(x => +(x / t).toFixed(2)); };
  const NOVO = JSON.parse(JSON.stringify(ATUAL));
  NOVO.lead1M = norm(l1M); NOVO.lead1N = norm(l1N); NOVO.giveUp1 = +(entregou / Math.max(1, comG)).toFixed(2);
  console.log(`\n== cartas (${vistas} mãos com as 3 cartas dele à vista)`);
  console.log(`abre a 1ª com manilha [menor, meio, maior]: ${JSON.stringify(NOVO.lead1M)} (n ${l1M[0] + l1M[1] + l1M[2]}) · sem manilha: ${JSON.stringify(NOVO.lead1N)} (n ${l1N[0] + l1N[1] + l1N[2]}) · entrega a 1ª podendo ganhar: ${NOVO.giveUp1} (n ${comG})`);
  Object.assign(CT.P, { lead1M: NOVO.lead1M, lead1N: NOVO.lead1N, giveUp1: NOVO.giveUp1 });

  /* ---- 3. quando ELE pede: quanto é blefe, e qual a chance real do Mestre ao pagar ---- */
  const ll = (p, y) => { p = Math.min(0.98, Math.max(0.02, p)); return -(y ? Math.log(p) : Math.log(1 - p)); };
  const bruta = c => { CT.decide(c.view, c.mem, ctx); return CT.ultima().bruta; };
  const tru = PAGO.filter(c => !c.alto), T = tru.filter(c => c.naMesa), N = tru.filter(c => !c.naMesa), HI = PAGO.filter(c => c.alto);
  CT.P.calT = CT.P.calN = CT.P.calHi = null;
  const perda = rows => { let s = 0; for (const c of rows) s += ll(bruta(c), c.win); return s / Math.max(1, rows.length); };
  let bt = null; for (const e of [0.05, 0.1, 0.15, 0.2, 0.3]) { CT.P.askEpsT = e; const s = perda(T); if (!bt || s < bt.s) bt = { s, e }; } CT.P.askEpsT = NOVO.askEpsT = bt.e;
  let bn = null; for (const e of [0.02, 0.05, 0.1, 0.2]) for (const k of [3, 5, 8, 12]) { CT.P.askEps = e; CT.P.askK = k; const s = perda(N); if (!bn || s < bn.s) bn = { s, e, k }; } CT.P.askEps = NOVO.askEps = bn.e; CT.P.askK = NOVO.askK = bn.k;
  const curva = (rows, nb, pontas) => {   // chance prevista x real, em faixas de mesmo tamanho, forçada a não descer
    rows.forEach(c => { c.p = bruta(c); }); rows.sort((a, b) => a.p - b.p);
    const per = Math.max(1, Math.ceil(rows.length / nb)); let B = [];
    for (let i = 0; i < rows.length; i += per) { const sl = rows.slice(i, i + per); B.push({ x: sl.reduce((s, c) => s + c.p, 0) / sl.length, y: sl.reduce((s, c) => s + c.win, 0) / sl.length, n: sl.length }); }
    const cru = B.map(b => `${(b.x * 100).toFixed(0)}→${(b.y * 100).toFixed(0)}% (n${b.n})`).join('  ');
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < B.length - 1; i++) if (B[i].y > B[i + 1].y) { const n = B[i].n + B[i + 1].n; B.splice(i, 2, { x: (B[i].x * B[i].n + B[i + 1].x * B[i + 1].n) / n, y: (B[i].y * B[i].n + B[i + 1].y * B[i + 1].n) / n, n }); ch = true; break; } }
    const pts = B.map(b => [+b.x.toFixed(3), +b.y.toFixed(3)]);
    return { cru, pts: pontas(pts) };
  };
  const cT = curva(T, 8, p => [[0.05, +Math.min(p[0][1], 0.33).toFixed(3)]].concat(p.filter(q => q[0] > 0.05 && q[0] < 0.95), [[0.97, 0.95], [1, 1]]));
  const cN = curva(N, 6, p => [[0.05, +Math.min(0.15, p[0][1]).toFixed(3)]].concat(p.filter(q => q[0] > 0.05 && q[0] < 0.97), [[1, 1]]));
  const cH = curva(HI, 5, p => [[0.03, 0.03]].concat(p.filter(q => q[0] > 0.03 && q[0] < 0.97), [[0.987, 1]]));
  NOVO.calT = cT.pts; NOVO.calN = cN.pts; NOVO.calHi = cH.pts;
  console.log(`\n== ele pede truco (conta do Mestre → o que aconteceu)`);
  console.log(`minha carta na mesa (${T.length}): blefe-base ${bt.e} · ${cT.cru}`);
  console.log(`sem carta na mesa   (${N.length}): blefe-base ${bn.e}, K ${bn.k} · ${cN.cru}`);
  console.log(`aumento para 6+     (${HI.length}): ${cH.cru}`);
  Object.assign(CT.P, { calT: NOVO.calT, calN: NOVO.calN, calHi: NOVO.calHi });

  /* ---- 4. quando o MESTRE pede: quanto ele corre, por situação ---- */
  const obs = {}, pp = c => { CT.decide(c.view, c.mem, ctx); return CT.ultima(); };
  const ped1 = PEDIDO.filter(c => c.V === 1);
  CT.P.foldObs = {};
  for (const c of ped1) { const i = pp(c); c.ch = i.chance; c.pfm = i.pedir ? i.pedir.corre : null; const k = c.ri + (c.resp ? 'r' : 'a') + (c.ch < 0.3 ? 0 : c.ch < 0.7 ? 1 : 2); const o = obs[k] = obs[k] || [0, 0]; o[0]++; o[1] += c.fold; }
  NOVO.foldObs = {}; for (const k of Object.keys(obs).sort()) if (obs[k][0] >= 8) NOVO.foldObs[k] = [obs[k][0], +(obs[k][1] / obs[k][0]).toFixed(2)];
  const alto = PEDIDO.filter(c => c.V >= 3); NOVO.foldBase = +(ped1.filter(c => c.fold).length / Math.max(1, ped1.length)).toFixed(2);
  console.log(`\n== o Mestre pede truco (${ped1.length}): ele correu em ${(100 * NOVO.foldBase).toFixed(0)}% · aumentos para 6+ (${alto.length}): correu em ${(100 * alto.filter(c => c.fold).length / Math.max(1, alto.length)).toFixed(0)}%`);
  console.log('por situação [vaza, a=abrindo r=respondendo, força 0/1/2]: ' + Object.keys(NOVO.foldObs).map(k => `${k}: ${(100 * NOVO.foldObs[k][1]).toFixed(0)}% (n${NOVO.foldObs[k][0]})`).join(' · '));

  /* ---- 4b. quando PAGAM o pedido do Mestre: o que a mão rendeu de fato (em pontos, já com ele aumentando depois) ---- */
  {
    const pg = ped1.filter(c => !c.fold); CT.P.calP = null;
    for (const c of pg) { const i = pp(c); c.p2 = i.pedir ? i.pedir.cru : null; c.q = Math.max(0, Math.min(1, (c.net / 3 + 1) / 2)); }
    const rows = pg.filter(c => c.p2 != null).sort((a, b) => a.p2 - b.p2), per = Math.max(1, Math.ceil(rows.length / 8)); let B = [];
    for (let i = 0; i < rows.length; i += per) { const sl = rows.slice(i, i + per); B.push({ x: sl.reduce((s, c) => s + c.p2, 0) / sl.length, y: sl.reduce((s, c) => s + c.q, 0) / sl.length, w: sl.reduce((s, c) => s + c.win, 0) / sl.length, n: sl.length }); }
    console.log(`\n== pagaram o truco do Mestre (${rows.length}): conta previa → ganhou a mão (rendimento em pontos, 50% = zero a zero)`);
    console.log(B.map(b => `${(b.x * 100).toFixed(0)}→${(b.w * 100).toFixed(0)}% (${(b.y * 100).toFixed(0)}%, n${b.n})`).join('  '));
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < B.length - 1; i++) if (B[i].y > B[i + 1].y) { const n = B[i].n + B[i + 1].n; B.splice(i, 2, { x: (B[i].x * B[i].n + B[i + 1].x * B[i + 1].n) / n, y: (B[i].y * B[i].n + B[i + 1].y * B[i + 1].n) / n, n }); ch = true; break; } }
    NOVO.calP = [[0, 0]].concat(B.filter(b => b.x > 0.01 && b.x < 0.995).map(b => [+b.x.toFixed(3), +b.y.toFixed(3)]), [[1, 1]]);
    CT.P.calP = NOVO.calP;
  }

  /* ---- 5. conferência: números ATUAIS do Mestre x números NOVOS, nas mesmas situações ---- */
  const confere = (P, nome) => {
    const g = JSON.parse(JSON.stringify(CT.P)); Object.keys(CT.P).forEach(k => delete CT.P[k]); Object.assign(CT.P, JSON.parse(JSON.stringify(P)));
    let s1 = 0, s2 = 0, n2 = 0;
    for (const c of PAGO) { CT.decide(c.view, c.mem, ctx); s1 += ll(CT.ultima().chance, c.win); }
    for (const c of ped1) { CT.decide(c.view, c.mem, ctx); const i = CT.ultima().pedir; if (i) { s2 += ll(i.corre, c.fold); n2++; } }
    Object.keys(CT.P).forEach(k => delete CT.P[k]); Object.assign(CT.P, g);
    const r = { pagar: +(s1 / Math.max(1, PAGO.length)).toFixed(4), correr: +(s2 / Math.max(1, n2)).toFixed(4) };
    console.log(`${nome.padEnd(22)} erro ao prever "ganho se pagar": ${r.pagar}   erro ao prever "ele corre": ${r.correr}   (menor é melhor; 0,693 = chutar 50%)`);
    return r;
  };
  console.log('\n== conferência');
  const eA = confere(ATUAL, 'números no Mestre'), eN = confere(NOVO, 'números desta análise');
  const mud = Object.keys(NOVO).filter(k => JSON.stringify(NOVO[k]) !== JSON.stringify(ATUAL[k]));
  console.log('\nnúmeros que mudariam: ' + (mud.length ? mud.join(', ') : 'nenhum'));
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify({ quando: new Date().toISOString(), mesas: mesas.length, partidas, vitorias: vit, maos: MAOS.length, situacoes: { pagos: PAGO.length, pedidos: PEDIDO.length }, atual: ATUAL, novo: NOVO, erro: { atual: eA, novo: eN }, mudariam: mud }, null, 1));
  if (process.argv.includes('--aplicar')) {
    const arq = path.join(__dirname, '..', 'plataforma', 'mestre-conta.js'), src = fs.readFileSync(arq, 'utf8'), ap = {};
    ['lead1M', 'lead1N', 'giveUp1', 'askEpsT', 'askEps', 'askK', 'calT', 'calN', 'calHi', 'foldBase', 'foldObs', 'calP'].forEach(k => { ap[k] = NOVO[k]; });   // sempre o conjunto inteiro, não só o que mudou
    const novoSrc = src.replace(/\/\*APRENDIDO\*\/[\s\S]*?\/\*FIM\*\//, '/*APRENDIDO*/' + JSON.stringify(Object.assign({ _quando: new Date().toISOString().slice(0, 10), _mesas: mesas.length, _partidas: partidas }, ap)) + '/*FIM*/');
    if (!/\/\*APRENDIDO\*\//.test(src)) throw new Error('bloco APRENDIDO não encontrado');
    fs.writeFileSync(arq, novoSrc);
    console.log('números gravados em plataforma/mestre-conta.js: publicar como versão nova do Mestre');
  } else console.log('gravado em dados/derivados/modelo-conta.json (o Mestre não foi alterado)');
})();
