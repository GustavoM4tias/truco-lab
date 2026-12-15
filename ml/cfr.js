/* Treino do Mestre: CFR com amostragem externa (minimização de arrependimento), em self-play.
 * Uso: node ml/cfr.js [minutos=30] [núcleos=6] [pasta=dados/treino-1]
 *
 * Em cada mão sorteada, o "viajante" testa TODAS as suas ações em cada decisão e compara quanto cada
 * uma rendeu (aqui o treino usa as cartas dos dois lados). A diferença vira "arrependimento"; ações
 * com mais arrependimento passam a ser escolhidas mais vezes. A MÉDIA das escolhas ao longo do
 * treino é a estratégia final. Vários núcleos atualizam a mesma tabela (memória compartilhada).
 *
 * Saídas: <pasta>/estrategia.bin, <pasta>/treino.log e plataforma/mestre-tabela.js (o que o bot usa).
 */
const { Worker, isMainThread, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const M = require('../plataforma/mestre.js');
const { NA, NINFO, handIdx, infoIdx, histCode } = M;
const PTS = [1, 3, 6, 9, 12];

if (isMainThread) {
  try { const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { } // cede a vez aos outros programas
  const minutes = parseFloat(process.argv[2] || '30');
  const cores = parseInt(process.argv[3] || '6', 10);
  const outDir = path.resolve(process.argv[4] || path.join(__dirname, '..', 'dados', 'treino-1'));
  const MINV = parseInt(process.env.MINV || '150', 10);
  fs.mkdirSync(outDir, { recursive: true });
  const sabR = new SharedArrayBuffer(NINFO * NA * 8), sabS = new SharedArrayBuffer(NINFO * NA * 8);
  const sabV = new SharedArrayBuffer(NINFO * 4), sabC = new SharedArrayBuffer(64);
  const S = new Float64Array(sabS), V = new Uint32Array(sabV), C = new Int32Array(sabC);
  const logFile = path.join(outDir, 'treino.log');
  const log = s => { const l = `[${new Date().toLocaleTimeString('pt-BR')}] ${s}`; console.log(l); fs.appendFileSync(logFile, l + '\n'); };
  const t0 = Date.now();
  let done = 0;
  for (let i = 0; i < cores; i++) {
    const w = new Worker(__filename, { workerData: { sabR, sabS, sabV, sabC, id: i } });
    w.on('error', e => { log('ERRO no núcleo ' + i + ': ' + e.stack); process.exitCode = 1; });
    w.on('exit', () => { if (++done === cores) { exportTable(true); log('fim'); } });
  }
  log(`população: ${process.env.POP || 0}`);
  log(`treino iniciado: ${minutes} min, ${cores} núcleos, ${NINFO} situações possíveis`);
  function exportTable(final) {
    const keys = [];
    for (let i = 0; i < NINFO; i++) if (V[i] >= MINV) keys.push(i);
    const n = keys.length, buf = Buffer.alloc(4 + n * 4 + n * NA);
    buf.writeUInt32LE(n, 0);
    for (let j = 0; j < n; j++) {
      const i = keys[j], o = i * NA;
      buf.writeUInt32LE(i, 4 + j * 4);
      let tot = 0;
      for (let a = 0; a < NA; a++) tot += S[o + a];
      for (let a = 0; a < NA; a++) buf[4 + n * 4 + j * NA + a] = tot > 0 ? Math.round(255 * S[o + a] / tot) : 0;
    }
    let seen = 0;
    for (let i = 0; i < NINFO; i++) if (V[i] > 0) seen++;
    fs.writeFileSync(path.join(outDir, 'estrategia.bin'), buf);
    const meta = { maos: Atomics.load(C, 1) * 1000, situacoes: n, vistas: seen, minutos: +((Date.now() - t0) / 60000).toFixed(1), final: !!final };
    fs.writeFileSync(process.env.TABELA || path.join(__dirname, '..', 'plataforma', 'mestre-tabela.js'),
      '/* Estratégia do Mestre, gerada por ml/cfr.js. Não editar à mão. */\n(function(r){var t={meta:' + JSON.stringify(meta) + ',b64:"' + buf.toString('base64') +
      '"};if(typeof module!=="undefined"&&module.exports)module.exports=t;else r.TrucoMestreTabela=t;})(typeof window!=="undefined"?window:globalThis);\n');
    log(`tabela gravada: ${n} situações com ${MINV}+ visitas (de ${seen} vistas), ${(buf.length / 1e6).toFixed(1)} MB, ${(meta.maos / 1e6).toFixed(1)} mi de mãos`);
  }
  let lastExport = Date.now();
  const timer = setInterval(() => {
    const el = (Date.now() - t0) / 60000, it = Atomics.load(C, 1) * 1000;
    log(`${el.toFixed(1)} min · ${(it / 1e6).toFixed(2)} mi de mãos · ${(it / ((Date.now() - t0) / 1000)).toFixed(0)}/s`);
    if (el >= minutes) { Atomics.store(C, 0, 1); clearInterval(timer); return; }
    if (Date.now() - lastExport > 5 * 60000) { lastExport = Date.now(); exportTable(false); }
  }, 30000);
} else {
  const R = new Float64Array(workerData.sabR), S = new Float64Array(workerData.sabS);
  const V = new Uint32Array(workerData.sabV), C = new Int32Array(workerData.sabC);
  // gerador sfc32 (o mesmo do motor), semeado pelo sistema: período longo, sem ciclos curtos
  const sd = require('crypto').randomBytes(16);
  let ra = sd.readInt32LE(0), rb = sd.readInt32LE(4), rc = sd.readInt32LE(8), rd = sd.readInt32LE(12);
  const rnd = () => { const t = (ra + rb | 0) + rd | 0; rd = rd + 1 | 0; ra = rb ^ rb >>> 9; rb = rc + (rc << 3) | 0; rc = (rc << 21 | rc >>> 11); rc = rc + t | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 20; i++) rnd();
  const deck = new Int8Array(40);
  const sigma = new Float64Array(NA);

  function resolve(r) { // r: 0|1|2(empate) -> 0 | 1 | 2(ninguém) | -1(continua)
    const n = r.length, a = r[0], b = r[1], c = r[2];
    if (n >= 2) {
      if (a !== 2 && b === a) return a;
      if (a !== 2 && b === 2) return a;
      if (a === 2 && b !== 2) return b;
    }
    if (n === 3) return c !== 2 ? c : a !== 2 ? a : 2;
    return -1;
  }
  const without = (h, k) => h.length === 1 ? [] : h.length === 2 ? [h[1 - k]] : k === 0 ? [h[1], h[2]] : k === 1 ? [h[0], h[2]] : [h[0], h[1]];

  /* estado: h0,h1 (forças crescentes) · t0,t1 (carta na mesa: -2 nada, -1 coberta) · res · lead · toPlay ·
   *         v (índice do valor) · lr (quem pediu por último, -1 ninguém) · pend (quem pediu, -1) · nobet */
  function step(s, p, a) { // devolve número (utilidade do jogador 0) ou novo estado
    const val = s.nobet ? 1 : PTS[s.v];
    if (s.pend >= 0) {
      if (a === 1) return s.pend === 0 ? val : -val;                                   // correu
      if (a === 0) return { ...s, v: s.v + 1, lr: s.pend, pend: -1 };
      return { ...s, v: s.v + 1, pend: p }; // aumentou
    }
    if (a === 4) return { ...s, pend: p };
    const hand = p ? s.h1 : s.h0, k = a === 3 ? 0 : a, st = a === 3 ? -1 : hand[k], nh = without(hand, k);
    const h0 = p ? s.h0 : nh, h1 = p ? nh : s.h1;
    let t0 = p ? s.t0 : st, t1 = p ? st : s.t1;
    const cv0 = (a === 3 && p === 0) ? s.cv0.concat([hand[0]]) : s.cv0, cv1 = (a === 3 && p === 1) ? s.cv1.concat([hand[0]]) : s.cv1;
    if ((p ? s.t0 : s.t1) === -2) return { ...s, h0, h1, t0, t1, cv0, cv1, toPlay: 1 - p };
    const w = t0 > t1 ? 0 : t1 > t0 ? 1 : 2;
    const res = s.res.concat([w]), z = resolve(res);
    if (z >= 0) return z === 0 ? val : z === 1 ? -val : 0;
    const lead = w === 2 ? s.lead : w;
    return { ...s, h0, h1, t0: -2, t1: -2, cv0, cv1, res, lead, toPlay: lead };
  }

  /* ----- adversário da população, dentro do simulador rápido (mesma lógica de plataforma/bots.js) ----- */
  const POP = parseFloat(process.env.POP || '0');
  const PSETS = POP > 0 ? require('./perfis.js').paramSets() : [];
  let rest = [];
  function takeStrongest(a) { let bi = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[bi]) bi = i; return a.splice(bi, 1)[0]; }
  function takeFollow(a, vs) {
    let win = -1, tie = -1, weak = 0;
    for (let i = 0; i < a.length; i++) { if (a[i] < a[weak]) weak = i; if (a[i] > vs && (win < 0 || a[i] < a[win])) win = i; if (a[i] === vs) tie = i; }
    return a.splice(win >= 0 ? win : tie >= 0 ? tie : weak, 1)[0];
  }
  function rollout(my, op, res, lead, cm, co) {
    for (let g = 0; g < 4; g++) {
      if (lead === 0) { if (cm === -2) cm = takeStrongest(my); if (co === -2) co = takeFollow(op, cm); }
      else { if (co === -2) co = takeStrongest(op); if (cm === -2) cm = takeFollow(my, co); }
      const w = cm > co ? 0 : co > cm ? 1 : 2;
      res.push(w);
      const z = resolve(res);
      if (z >= 0) return z;
      if (w !== 2) lead = w;
      cm = -2; co = -2;
    }
    return 2;
  }
  function estimateSim(s, p, N) {
    const mine = p ? s.h1 : s.h0, oh = p ? s.h0 : s.h1, k = oh.length;
    const pool = rest.concat(oh, p ? s.cv0 : s.cv1), L = pool.length;
    const rel = s.res.map(w => w === 2 ? 2 : w === p ? 0 : 1), lead = s.lead === p ? 0 : 1;
    const cm = p ? s.t1 : s.t0, co = p ? s.t0 : s.t1;
    let win = 0;
    for (let n = 0; n < N; n++) {
      const op = [];
      let i1 = -1, i2 = -1;
      for (let i = 0; i < k; i++) { let j; do { j = Math.floor(rnd() * L); } while (j === i1 || j === i2); if (i === 0) i1 = j; else i2 = j; op.push(pool[j]); }
      if (rollout(mine.slice(), op, rel.slice(), lead, cm, co) === 0) win++;
    }
    return win / N;
  }
  function popAct(s, p, P) {
    const hand = p ? s.h1 : s.h0;
    let pw = estimateSim(s, p, 32) + (rnd() - 0.5) * 2 * P.noise;
    pw = pw < 0 ? 0 : pw > 1 ? 1 : pw;
    if (s.pend >= 0) {
      const idx = s.v + 1;
      if (idx < 4 && ((pw >= P.raiseMin + 0.04 * idx && rnd() < P.aggr) || (pw < 0.4 && rnd() < P.bluff * 0.25))) return 4;
      return pw >= P.acceptMin + (idx - 1) * 0.05 ? 0 : 1;
    }
    if (!s.nobet && s.lr !== p && s.v < 4) {
      if ((pw >= P.raiseMin + 0.03 * s.v && rnd() < P.aggr) || (pw < 0.42 && rnd() < P.bluff * 0.35)) return 4;
    }
    const os = p ? s.t0 : s.t1;
    if (os !== -2) {
      for (let k = 0; k < hand.length; k++) if (hand[k] > os) return k;
      for (let k = 0; k < hand.length; k++) if (hand[k] === os) return k;
      return (s.res.length >= 1 && rnd() < P.cover) ? 3 : 0;
    }
    if (s.res.length === 0 && hand.length === 3 && pw >= 0.7 && rnd() < P.trap) return 0;
    return hand.length - 1;
  }

  function cfr(s, trav, wt, pop) {
    if (pop) { // nó do adversário-população: ele decide pela regra dele, sem aprender
      const pp = s.pend >= 0 ? 1 - s.pend : s.toPlay;
      if (pp !== trav) {
        const c = step(s, pp, popAct(s, pp, pop));
        return typeof c === 'number' ? (trav === 0 ? c : -c) : cfr(c, trav, wt, pop);
      }
    }
    const resp = s.pend >= 0, p = resp ? 1 - s.pend : s.toPlay;
    const hand = p ? s.h1 : s.h0;
    const tb = resp ? (p ? s.t1 : s.t0) : (p ? s.t0 : s.t1);
    const rel = s.res.length ? s.res.map(w => w === 2 ? 2 : w === p ? 0 : 1) : s.res;
    const info = infoIdx(handIdx(hand), tb === -2 ? 15 : tb === -1 ? 14 : tb, histCode(rel),
      s.nobet ? 0 : s.v, s.nobet ? 1 : s.lr < 0 ? 0 : s.lr === p ? 1 : 2, resp ? 1 : 0);
    const o = info * NA;
    let l0 = 0, l1 = 0, l2 = 0, l3 = 0, l4 = 0;
    if (resp) { l0 = 1; l1 = 1; l4 = s.v + 1 < 4 ? 1 : 0; }
    else {
      const n = hand.length;
      l0 = 1; l1 = n > 1 && hand[1] !== hand[0] ? 1 : 0; l2 = n > 2 && hand[2] !== hand[1] ? 1 : 0;
      // poda de jogadas dominadas: perdendo a vaza, só a menor carta; coberta só para descartar o que já perde
      if (tb !== -2) { if (l1 && hand[1] < tb) l1 = 0; if (l2 && hand[2] < tb) l2 = 0; }
      l3 = (s.res.length >= 1 && tb !== -2 && hand[0] < tb) ? 1 : 0;
      l4 = (!s.nobet && s.lr !== p && s.v < 4) ? 1 : 0;
    }
    const legal = [l0, l1, l2, l3, l4];
    let tot = 0, nl = 0;
    for (let a = 0; a < NA; a++) if (legal[a]) { nl++; const r = R[o + a]; if (r > 0) tot += r; }
    const sg = [0, 0, 0, 0, 0];
    for (let a = 0; a < NA; a++) if (legal[a]) sg[a] = tot > 0 ? (R[o + a] > 0 ? R[o + a] / tot : 0) : 1 / nl;
    if (p === trav) {
      const u = [0, 0, 0, 0, 0];
      let node = 0;
      for (let a = 0; a < NA; a++) {
        if (!legal[a]) continue;
        const c = step(s, p, a);
        u[a] = typeof c === 'number' ? (trav === 0 ? c : -c) : cfr(c, trav, wt, pop);
        node += sg[a] * u[a];
      }
      for (let a = 0; a < NA; a++) if (legal[a]) R[o + a] += u[a] - node;
      return node;
    }
    V[info]++;
    let r = rnd(), pick = -1, last = -1;
    for (let a = 0; a < NA; a++) {
      if (!legal[a]) continue;
      S[o + a] += wt * sg[a];
      last = a;
      if (pick < 0) { r -= sg[a]; if (r < 0) pick = a; }
    }
    if (pick < 0) pick = last;
    const c = step(s, p, pick);
    return typeof c === 'number' ? (trav === 0 ? c : -c) : cfr(c, trav, wt, pop);
  }

  let it = 0;
  const asc = (a, b) => a - b;
  while (!Atomics.load(C, 0)) {
    for (let n = 0; n < 1000; n++) {
      for (let i = 0; i < 40; i++) deck[i] = i;
      for (let i = 0; i < 7; i++) { const j = i + Math.floor(rnd() * (40 - i)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
      const mr = ((deck[0] >> 2) + 1) % 10;
      const st = c => (c >> 2) === mr ? 10 + (c & 3) : c >> 2;
      const h0 = [st(deck[1]), st(deck[2]), st(deck[3])].sort(asc), h1 = [st(deck[4]), st(deck[5]), st(deck[6])].sort(asc);
      rest = []; for (let i = 7; i < 40; i++) rest.push(st(deck[i]));
      const pop = (POP > 0 && rnd() < POP) ? PSETS[Math.floor(rnd() * PSETS.length)] : null;
      const nobet = rnd() < 0.12; // mãos sem aposta (mão de onze depois de "jogar", 11x11)
      it++;
      cfr({ h0, h1, t0: -2, t1: -2, cv0: [], cv1: [], res: [], lead: 0, toPlay: 0, v: 0, lr: -1, pend: -1, nobet }, it & 1, it, pop);
    }
    Atomics.add(C, 1, 1);
  }
}
