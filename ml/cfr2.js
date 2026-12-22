/* Treino da versão 2.0: aprende contra PESSOAS (rede feita das mesas reais, ml/humano.js) e contra si mesmo ao mesmo tempo.
 * Uma parte das mãos (GENTE) é contra a rede de pessoas; o resto é contra a própria estratégia, para não abrir brechas.
 * Diferenças para ml/cfr.js: o placar entra na situação e o prêmio é a chance de ganhar a PARTIDA (não pontos da mão);
 * a força das cartas já considera as que saíram; o lado da pessoa vem de quem jogou de verdade, não de robôs inventados.
 * Uso: node ml/cfr2.js <minutos> <núcleos> <saida.json|.bin> <gente.json> [GENTE=0.6] */
const { Worker, isMainThread, workerData } = require('worker_threads'), fs = require('fs');
const E = require('../plataforma/engine.js'), H = require('./humano.js'), V = require('../plataforma/mestre2.js');
const { NA, CHAVES, idxHand, bucket, chave } = V, PTS = [1, 3, 6, 9, 12];
if (isMainThread) {
  try { const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { }
  const [min = 1, cores = 4, saida, gente, G = 0.6] = process.argv.slice(2), MINV = +(process.env.MINV || 40);
  const mk = b => new SharedArrayBuffer(b), sR = mk(CHAVES * NA * 4), sS = mk(CHAVES * NA * 4), sV = mk(CHAVES * 4), sC = mk(16);
  const C = new Int32Array(sC), t0 = Date.now(); let fimn = 0;
  for (let i = 0; i < +cores; i++) { const w = new Worker(__filename, { workerData: { sR, sS, sV, sC, gente, G: +G, id: i, ms: +min * 6e4 } }); w.on('error', e => { console.error(e); process.exit(1); });
    w.on('exit', () => { if (++fimn < +cores) return;
      const S = new Float32Array(sS), Vv = new Uint32Array(sV), ks = []; let vistas = 0;
      for (let k = 0; k < CHAVES; k++) { if (Vv[k]) vistas++; if (Vv[k] >= MINV) ks.push(k); }
      const n = ks.length, buf = Buffer.alloc(4 + n * 4 + n * NA); buf.writeUInt32LE(n, 0);
      ks.forEach((k, j) => { buf.writeUInt32LE(k, 4 + j * 4); let t = 0; for (let a = 0; a < NA; a++) t += S[k * NA + a]; for (let a = 0; a < NA; a++) buf[4 + n * 4 + j * NA + a] = t > 0 ? Math.round(255 * S[k * NA + a] / t) : 0; });
      fs.writeFileSync(saida, buf);
      console.log(`${(Atomics.load(C, 0) / 1000).toFixed(2)} mi de mãos · ${n} situações com ${MINV}+ visitas de ${vistas} · ${(buf.length / 1e6).toFixed(1)} MB · ${((Date.now() - t0) / 1000).toFixed(0)}s · GENTE ${G} · ROBOS ${process.env.ROBOS || 0}`);
    }); }
} else {
  const R = new Float32Array(workerData.sR), S = new Float32Array(workerData.sS), N = new Uint32Array(workerData.sV), C = new Int32Array(workerData.sC), { G, ms } = workerData;
  const W = JSON.parse(fs.readFileSync(workerData.gente, 'utf8')), rnd = E.rngFrom(require('crypto').randomBytes(16).toString('hex')), wq = V.wq;
  const NIV = [1, 3, 6, 9, 12];
  const resolve = r => { const z = E.resolveResults(r.map(x => x === 2 ? 't' : x)); return !z.done ? -1 : z.winner === null ? 2 : z.winner; };
  /* estado: h[p] cartas {s} crescentes, t[p] carta na mesa (null nada, -1 coberta), res, lead, vez, v, lr, pend, nobet(0/1/2 onze/ferro), sc, saiu = cartas à vista */
  const util = (s, w, pts) => { const a = s.sc[0], b = s.sc[1]; return w === 0 ? wq(a + pts, b) : w === 1 ? wq(a, b + pts) : wq(a, b); }; // do jogador 0
  function passo(s, p, a) {
    const val = s.kind === 1 ? 3 : PTS[s.v];
    if (s.pend >= 0) { if (a === 1) return util(s, s.pend, val); if (a === 0) return { ...s, v: s.v + 1, lr: s.pend, pend: -1 }; return { ...s, v: s.v + 1, pend: p }; }
    if (a === 4) return { ...s, pend: p };
    if (a === 5) return util(s, 1 - p, val);
    const hand = s.h[p], k = a === 3 ? 0 : a, st = a === 3 ? -1 : hand[k], h = s.h.slice(), t = s.t.slice(); h[p] = hand.filter((_, i) => i !== k); t[p] = st;
    const saiu = a === 3 ? s.saiu : s.saiu.concat([st]);
    if (t[1 - p] === null) return { ...s, h, t, saiu, vez: 1 - p };
    const w = t[0] > t[1] ? 0 : t[1] > t[0] ? 1 : 2, res = s.res.concat([w]), z = resolve(res);
    if (z >= 0) return util(s, z, val);
    const lead = w === 2 ? s.lead : w; return { ...s, h, t: [null, null], saiu, res, lead, vez: lead };
  }
  const leg = (s, p) => { // [c0,c1,c2,coberta,pede]; resposta: [aceita,corre,-,-,aumenta]
    if (s.pend >= 0) return [1, 1, 0, 0, s.v + 1 < 4 ? 1 : 0];
    const h = s.h[p], tb = s.t[1 - p], l = [1, 0, 0, 0, 0]; for (let i = 1; i < h.length; i++) l[i] = h[i] !== h[i - 1] ? 1 : 0;
    if (tb !== null) for (let i = 1; i < h.length; i++) if (h[i] < tb) l[i] = 0;
    if (s.res.length && tb !== null && h[0] < tb) l[3] = 1;
    if (!s.kind && s.lr !== p && s.v < 4) l[4] = 1; return l;
  };
  const CC = {}; for (let r = 0; r < 10; r++) CC[r] = { r, s: 0 }; for (let k = 0; k < 4; k++) CC[10 + k] = { r: 99, s: k };
  function pessoa(s, p, tipo) { // lance da rede de pessoas
    const mr = 99, pl = x => x === null ? null : x === -1 ? { c: null, cov: true } : { c: CC[x], cov: false }, resp = s.pend >= 0, val = s.kind === 1 ? 3 : PTS[s.v], legal = [];
    if (resp) { legal.push({ type: 'accept' }, { type: 'run' }); if (s.v + 1 < 4) legal.push({ type: 'raise' }); }
    else { legal.push({ type: 'play' }); if (!s.kind && s.lr !== p && s.v < 4) legal.push({ type: 'raise' }); if (s.kind !== 2) legal.push({ type: 'fold' }); }
    const v = { me: p, manilha: mr, roundIdx: s.res.length, rounds: [], results: s.res.map(x => x === 2 ? 't' : x), value: val, pending: resp ? { by: s.pend, level: PTS[s.v + 1] } : null, lastRaiser: s.lr < 0 ? null : s.lr, phase: resp ? 'response' : 'turn', kind: s.kind === 1 ? 'onze' : s.kind === 2 ? 'ferro' : 'normal', mao: s.mao, score: s.sc, legal, canCover: s.res.length > 0 };
    v.rounds[v.roundIdx] = { plays: [pl(s.t[0]), pl(s.t[1])] };
    const q = H.probs(W, v, s.h[p], tipo); let u = rnd(), a = 0; for (let k = 0; k < 9; k++) if (q[k]) { a = k; u -= q[k]; if (u < 0) break; }
    return a === 6 ? 0 : a === 7 ? 1 : a;
  }
  /* robôs de estilo fixo (grade de ml/perfis.js: do que só pede com mão forte ao que paga ou blefa muito), para a estratégia não se
   * especializar só no jogador médio. Mesma lógica de plataforma/bots.js, em forma rápida. Os estilos exemplos()/reais() ficam para a prova. */
  const ROB = +(process.env.ROBOS || 0), PS = require('./perfis.js').paramSets();
  const forte = a => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return a.splice(b, 1)[0]; };
  const segue = (a, x) => { let g = -1, e = -1, f = 0; for (let i = 0; i < a.length; i++) { if (a[i] < a[f]) f = i; if (a[i] > x && (g < 0 || a[i] < a[g])) g = i; if (a[i] === x) e = i; } return a.splice(g >= 0 ? g : e >= 0 ? e : f, 1)[0]; };
  function estima(s, p) {
    const o = 1 - p, k = s.h[o].length, P = s.resto.concat(s.h[o]), L = P.length; let g = 0; const Q = 24;
    for (let n = 0; n < Q; n++) {
      const op = []; let i1 = -1; for (let i = 0; i < k; i++) { let j; do j = Math.floor(rnd() * L); while (j === i1 || (i === 2 && op.i2 === j)); if (!i) i1 = j; else if (i === 1) op.i2 = j; op.push(P[j]); }
      const my = s.h[p].slice(), res = s.res.map(w => w === 2 ? 2 : w === p ? 0 : 1); let ld = s.lead === p ? 0 : 1, cm = s.t[p], co = s.t[o];
      for (let v = 0; v < 4; v++) {
        if (ld === 0) { if (cm === null) cm = forte(my); if (co === null) co = segue(op, cm); } else { if (co === null) co = forte(op); if (cm === null) cm = segue(my, co); }
        const w = cm > co ? 0 : co > cm ? 1 : 2; res.push(w); const z = resolve(res); if (z >= 0) { if (z === 0) g++; break; } if (w !== 2) ld = w; cm = co = null;
      }
    }
    return g / Q;
  }
  function robo(s, p, P) {
    const h = s.h[p]; let w = estima(s, p) + (rnd() - 0.5) * 2 * P.noise; w = Math.max(0, Math.min(1, w)); const val = PTS[s.v];
    if (s.pend >= 0) { const i = s.v + 1; if (i < 4 && ((w >= P.raiseMin + 0.04 * i && rnd() < P.aggr) || (w < 0.4 && rnd() < P.bluff * 0.25))) return 4; return w >= P.acceptMin + (i - 1) * 0.05 || s.sc[1 - p] + val >= 12 ? 0 : 1; }
    if (!s.kind && s.lr !== p && s.v < 4 && ((w >= P.raiseMin + 0.03 * s.v && rnd() < P.aggr) || (w < 0.42 && rnd() < P.bluff * 0.35) || (s.sc[1 - p] + val >= 12 && rnd() < 0.9))) return 4;
    const os = s.t[1 - p];
    if (os !== null) { for (let k = 0; k < h.length; k++) if (h[k] > os) return k; for (let k = 0; k < h.length; k++) if (h[k] === os) return k; return s.res.length && rnd() < P.cover ? 3 : 0; }
    if (!s.res.length && w >= 0.7 && rnd() < P.trap) return 0; return h.length - 1;
  }
  const sinal = (x, tr) => tr === 0 ? x : 1 - x;
  function cfr(s, tr, tipo) {
    const resp = s.pend >= 0, p = resp ? 1 - s.pend : s.vez;
    if (tipo >= 0 && p !== tr) { const c = passo(s, p, tipo >= 100 ? robo(s, p, PS[tipo - 100]) : pessoa(s, p, tipo)); return typeof c === 'number' ? sinal(c, tr) : cfr(c, tr, tipo); }
    const L = leg(s, p), k = chave(s, p), o = k * NA; let tot = 0, nl = 0;
    for (let a = 0; a < NA; a++) if (L[a]) { nl++; if (R[o + a] > 0) tot += R[o + a]; }
    const g = [0, 0, 0, 0, 0]; for (let a = 0; a < NA; a++) if (L[a]) g[a] = tot > 0 ? Math.max(0, R[o + a]) / tot : 1 / nl;
    if (p === tr) {
      const u = [0, 0, 0, 0, 0]; let no = 0;
      for (let a = 0; a < NA; a++) if (L[a]) { const c = passo(s, p, a); u[a] = typeof c === 'number' ? sinal(c, tr) : cfr(c, tr, tipo); no += g[a] * u[a]; }
      for (let a = 0; a < NA; a++) if (L[a]) R[o + a] = Math.max(R[o + a] + (u[a] - no) * s.esc, -5);      // piso: desaprende rápido (CFR+)
      if (tipo >= 0) { N[k]++; const w = it0; for (let a = 0; a < NA; a++) if (L[a]) S[o + a] += w * g[a]; }
      return no;
    }
    N[k]++; let u = rnd(), a = -1; for (let i = 0; i < NA; i++) if (L[i]) { S[o + i] += it0 * g[i]; if (a < 0 || u >= 0) { a = i; u -= g[i]; } }
    const c = passo(s, p, a); return typeof c === 'number' ? sinal(c, tr) : cfr(c, tr, tipo);
  }
  let it0 = 0; const t0 = Date.now(), deck = new Int8Array(40), asc = (a, b) => a - b;
  // placares: sorteados como nas mesas (espalhados), com 0 a 11 dos dois lados
  while (Date.now() - t0 < ms) {
    it0 = (Date.now() - t0) / ms; if (it0 < 0.1) it0 = 0;                                            // o começo do treino não entra na média
    for (let n = 0; n < 1000; n++) {
      for (let i = 0; i < 40; i++) deck[i] = i; for (let i = 0; i < 7; i++) { const j = i + Math.floor(rnd() * (40 - i)), t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
      const mr = ((deck[0] >> 2) + 1) % 10, st = c => (c >> 2) === mr ? 10 + (c & 3) : c >> 2;
      const sc = [Math.floor(rnd() * 12), Math.floor(rnd() * 12)], kind = sc[0] === 11 && sc[1] === 11 ? 2 : sc[0] === 11 || sc[1] === 11 ? 1 : 0;
      const mao = n & 1, esc = 20; // prêmio em chance de partida, em escala parecida com pontos
      const s = { h: [[1, 2, 3], [4, 5, 6]].map(q => q.map(i => st(deck[i])).sort(asc)), t: [null, null], res: [], lead: mao, vez: mao, mao, v: 0, lr: -1, pend: -1, kind, sc, saiu: [st(deck[0])], mr, esc, resto: null };
      let tipo = -1; const sorte = rnd(); if (sorte < ROB) { tipo = 100 + Math.floor(rnd() * PS.length); s.resto = []; for (let i = 7; i < 40; i++) s.resto.push(st(deck[i])); } else if (sorte < ROB + G) { let u = rnd(); tipo = W.pi.length - 1; for (let k = 0; k < W.pi.length; k++) { u -= W.pi[k]; if (u < 0) { tipo = k; break; } } }
      cfr(s, (n >> 1) & 1, tipo);
    }
    Atomics.add(C, 0, 1);
  }
}
