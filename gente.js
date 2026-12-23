/* Adversário com comportamento de gente, aprendido nas mesas reais (ml/humano-extrair.js + ml/humano-treinar.py).
 * Rede pequena: situação do ponto de vista da pessoa -> chance de cada lance. Há K tipos de jogador; cada partida sorteia um.
 * Usa só o que a pessoa vê (viewFor do lado dela). Serve de adversário de treino e de prova, nunca joga no site. */
(function (root) {
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, E = NODE ? require('./engine.js') : root.TrucoEngine;
const s14 = (c, mr) => c.r === mr ? 10 + c.s : c.r;
const ACOES = ['c0', 'c1', 'c2', 'cob', 'pede', 'desiste', 'aceita', 'corre', 'vai'];   // cartas da menor para a maior
const PC = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(s => (s + 0.5) / 10 * 0.9).concat([0.925, 0.95, 0.975, 1]);
const fim = r => E.resolveResults(r);
const hist = r => !r.length ? 0 : r.length === 1 ? 1 + r[0] : r[0] === 0 && r[1] === 1 ? 4 : r[0] === 1 && r[1] === 0 ? 5 : 6;
function feats(v, hs) {                       // hs: forças das cartas que ainda tem, em ordem crescente
  const me = v.me, op = 1 - me, cur = v.rounds[v.roundIdx], f = [];
  const st = pl => !pl ? null : pl.cov ? -1 : s14(pl.c, v.manilha), t = st(cur.plays[op]), mi = st(cur.plays[me]);
  const res = v.results.map(w => w === 't' ? 't' : w === me ? 0 : 1);
  const resolve = (r, q) => { const z = fim(res.concat([r])); return z.done && z.winner === q ? 1 : 0; };
  let ganha = 0, perde = 0;
  if (t !== null && mi === null && hs.length) {
    const m = hs[hs.length - 1], r = m > t ? 0 : m === t ? 't' : 1;
    ganha = resolve(r, 0); perde = resolve(r, 1);
  }
  for (let i = 0; i < 3; i++) {
    const s = hs[i + hs.length - 3];           // alinhado pela maior: posição 2 = maior
    if (s === undefined) f.push(0, 0, 0, 0, 0); else f.push(1, PC[s], s >= 10 ? 1 : 0, t !== null && s > t ? 1 : 0, t !== null && s === t ? 1 : 0);
  }
  f.push(t === null ? 1 : 0, t === -1 ? 1 : 0, t >= 0 && t !== null ? PC[t] : 0, t >= 10 ? 1 : 0, mi === null ? 0 : 1, mi !== null && mi >= 0 ? PC[mi] : 0, mi >= 10 ? 1 : 0);
  for (let i = 0; i < 3; i++) f.push(v.roundIdx === i ? 1 : 0);
  const h = hist(res.map(x => x === 't' ? 2 : x)); for (let i = 0; i < 7; i++) f.push(h === i ? 1 : 0);
  for (const L of E.LEVELS) f.push(v.value === L ? 1 : 0);
  f.push(v.pending ? 1 : 0, v.lastRaiser === null ? 1 : 0, v.lastRaiser === me ? 1 : 0);
  f.push(v.phase === 'onze' ? 1 : 0, v.kind === 'onze' ? 1 : 0, v.kind === 'ferro' ? 1 : 0, v.mao === me ? 1 : 0);
  const a = v.score[me], b = v.score[op];
  f.push(a / 12, b / 12, (a - b) / 12, a >= 9 ? 1 : 0, b >= 9 ? 1 : 0, b + v.value >= 12 ? 1 : 0, a + (v.pending ? v.pending.level : v.value) >= 12 ? 1 : 0);
  const n = hs.length, x1 = n ? PC[hs[n - 1]] : 0, x2 = n > 1 ? PC[hs[n - 2]] : 0;
  f.push(ganha, perde, x1 * x2, Math.max(0, x1 - 0.8) * 5, Math.max(0, x2 - 0.6) * 2.5);
  return f;
}
/* Carta do outro já na mesa: quem tem a carta que ganha a mão não joga outra, não esconde e não corre; e ninguém joga a que perde na hora se outra segura a mão. Devolve os lances sem sentido (ou null). */
function tolos(v, hs) {
  const me = v.me, op = 1 - me, cur = v.rounds[v.roundIdx]; if (v.phase === 'onze' || !cur || !cur.plays[op] || cur.plays[me] || !hs.length) return null;
  const pl = cur.plays[op], t = pl.cov ? -1 : s14(pl.c, v.manilha), fica = s => { const z = fim(v.results.concat([s > t ? me : s === t ? 't' : op])); return !z.done || z.winner === null ? 1 : z.winner === me ? 2 : 0; };
  const r = hs.map(fica), mx = Math.max(...r); if (!mx) return null;
  const o = new Array(9).fill(false); r.forEach((x, i) => { o[i] = mx === 2 ? x < 2 : !x; }); o[3] = fica(-1) < (mx === 2 ? 2 : 1); if (mx === 2) o[5] = o[7] = true; return o;
}
const TOLO = 0.02; // sobra uma chance pequena: gente também se engana
function mask(v, hs) {
  const m = new Array(9).fill(0), tem = t => v.legal.some(x => x.type === t);
  if (tem('play')) { hs.forEach((s, i) => { if (!i || s !== hs[i - 1]) m[i] = 1; }); if (v.canCover) m[3] = 1; }
  if (tem('raise')) m[4] = 1;
  if (v.phase === 'turn' && tem('fold')) m[5] = 1;
  if (tem('accept')) m[6] = 1; if (tem('run')) m[7] = 1;
  if (v.phase === 'onze') { m[8] = 1; m[5] = 1; }
  return m;
}
const PRONTAS = new WeakMap(), IDX = new Int32Array(80), HID = new Float64Array(128);
function pronta(w) {                           // pesos em vetores corridos (rápido no treino)
  let q = PRONTAS.get(w); if (q) return q;
  const H = w.b1.length, D = w.W1[0].length, W1 = new Float64Array(D * H), W2 = new Float64Array(9 * H), Dk = new Float64Array(9 * D);
  for (let i = 0; i < D; i++) for (let j = 0; j < H; j++) W1[i * H + j] = w.W1[j][i];
  for (let k = 0; k < 9; k++) { for (let j = 0; j < H; j++) W2[k * H + j] = w.W2[k][j]; for (let i = 0; i < D; i++) Dk[k * D + i] = w.D[k][i]; }
  q = { H, D, W1, W2, Dk, b1: w.t.map(t => Float64Array.from(w.b1, (b, j) => b + t[j])), b2: w.to.map(t => Float64Array.from(w.b2, (b, k) => b + t[k])), T: w.temp || 1, TR: w.tempR || w.temp || 1, bp: w.bPaga || 0, bf: w.bFora || 0 };
  PRONTAS.set(w, q); return q;
}
function probs(w, v, hs, tipo, x) {
  const m = mask(v, hs), q = pronta(w), { H, D, W1, W2, Dk, T } = q, b1 = q.b1[tipo], b2 = q.b2[tipo]; if (!x) x = feats(v, hs);
  let n = 0; for (let i = 0; i < D; i++) if (x[i] !== 0) IDX[n++] = i;
  for (let j = 0; j < H; j++) HID[j] = b1[j];
  for (let y = 0; y < n; y++) { const i = IDX[y], z = x[i], o = i * H; for (let j = 0; j < H; j++) HID[j] += W1[o + j] * z; }
  for (let j = 0; j < H; j++) HID[j] = Math.tanh(HID[j]);
  let mx = -1e9, t = 0;
  for (let k = 0; k < 9; k++) if (m[k]) { let s = b2[k]; const o = k * H, d = k * D; for (let j = 0; j < H; j++) s += W2[o + j] * HID[j]; for (let y = 0; y < n; y++) s += Dk[d + IDX[y]] * x[IDX[y]]; m[k] = s; if (s > mx) mx = s; } else m[k] = NaN;
  /* resposta a um pedido, ajustada às mesas reais (ml/calibrar-gente.js): TR = firmeza própria; bp = paga mais; bf = paga mais quando a carta dele já ganha a do Mestre na última vaza */
  let TT = T; if (m[6] === m[6]) { TT = q.TR; if (q.bp) { m[6] += q.bp; } if (q.bf && !hs.length) m[6] += q.bf; mx = -1e9; for (let k = 0; k < 9; k++) if (m[k] > mx) mx = m[k]; }
  for (let k = 0; k < 9; k++) { m[k] = m[k] === m[k] ? Math.exp((m[k] - mx) / TT) : 0; t += m[k]; }
  const d = tolos(v, hs); if (d) { t = 0; for (let k = 0; k < 9; k++) { if (d[k]) m[k] *= TOLO; t += m[k]; } }
  for (let k = 0; k < 9; k++) m[k] /= t; return m;
}
function criar(w, rng, tipo) {
  if (tipo === undefined) { let u = rng(); tipo = w.pi.length - 1; for (let k = 0; k < w.pi.length; k++) { u -= w.pi[k]; if (u < 0) { tipo = k; break; } } }
  return { tipo, decide(v) {
    if (v.phase === 'reveal') return { type: 'hide' };
    const ord = v.hand.map((c, i) => ({ i, s: s14(c, v.manilha) })).sort((a, b) => a.s - b.s), p = probs(w, v, ord.map(o => o.s), tipo);
    let u = rng(), a = p.findIndex(z => z > 0); for (let k = 0; k < 9; k++) { if (!p[k]) continue; a = k; u -= p[k]; if (u < 0) break; }
    if (a < 3) return { type: 'play', index: ord[a].i };
    if (a === 3) return { type: 'play', index: ord[0].i, cov: true };
    return { type: ['raise', 'fold', 'accept', 'run', 'go'][a - 4] };
  } };
}
const api = { feats, mask, tolos, TOLO, probs, criar, s14, ACOES, PC };
if (NODE) module.exports = api; else root.TrucoGente = api;
})(typeof window !== 'undefined' ? window : globalThis);
