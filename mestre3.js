/* Mestre 3 (versão 21.4: a 21.3 com dois acertos medidos nas mesas reais) — decide calculando na hora, sem tabela de situação para o lance em si.
 * 1. Cartas prováveis dele: toda mão possível entra com o peso de quanto explica TUDO que ele fez nesta mão (carta, pedido, aceite) e do estilo mostrado na partida.
 * 2. Cada lance meu é jogado até o fim da mão centenas de vezes contra essas cartas; ele responde como gente (gente.js), eu sigo a estratégia da 2.0.
 * 3. O valor de cada fim é a chance de ganhar a partida para um Mestre que joga melhor que o adversário (não para dois iguais): por isso arrisca menos.
 * Usa só o que a mesa mostra. Navegador: window.TrucoMestre3. */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const E = NODE ? require('./engine.js') : root.TrucoEngine, M = NODE ? require('./mestre.js') : root.TrucoMestre, V = NODE ? null : root.TrucoMestre2 || null, /* a 2.0 só servia de reserva da rede "eu", que vem nos dados */ H = NODE ? require('./gente.js') : root.TrucoGente;
  const PTS = [1, 3, 6, 9, 12], s14 = M.s14, asc = (a, b) => a - b, EPS = 0.03;
  const CC = {}; for (let r = 0; r < 10; r++) CC[r] = { r, s: 0 }; for (let k = 0; k < 4; k++) CC[10 + k] = { r: 99, s: k };
  const resolve = r => { const z = E.resolveResults(r.map(x => x === 2 ? 't' : x)); return !z.done ? -1 : z.winner === null ? 2 : z.winner; };
  let G = null, WT = null; // pessoas e chance de partida
  /* além dos estilos da rede, as mesmas pessoas em duas versões extremas: a que paga quase tudo e a firme (paga e pede só com jogo).
   * [parcela, a mais para pagar, a mais para pedir ou aumentar]. O que ele faz na partida diz qual é. */
  const VAR = [[0.7, 0, 0], [0.15, 1.6, -0.6], [0.15, -0.7, -0.9]];
  function usar(gente, w, vari) { if (gente) { const X = vari || VAR; G = Object.assign({}, gente, { n0: gente.pi.length, X, pi: X.flatMap(x => gente.pi.map(p => p * x[0])) }); PR = null; } if (w) WT = w; }
  function garantir() { if (G) return true; try { const d = NODE ? require('./mestre3-dados.js') : root.TrucoMestre3Dados; usar(d.gente, d.chance, d.vari); if (d.eu) usarEu(d.eu); return true; } catch (e) { return false; } }
  let F11 = 1; /* 21.6: com ele em 11 a tabela era otimista (449 partidas reais: 31% contra 36% previstos), e perder 3 com ele em 8 parecia mais barato do que é. Ligado e desligado a cada conta, como o EMPATE */
  const W = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : (WT ? WT[a][b] : M.wq(a, b)) * (b === 11 ? F11 : 1);

  /* rede de pessoas, todos os estilos de uma vez */
  let PR = null; const IDX = new Int32Array(80), B0 = new Float64Array(64), HD = new Float64Array(64);
  function pronta() {
    const w = G, Hn = w.b1.length, D = w.W1[0].length, W1 = new Float64Array(D * Hn), W2 = new Float64Array(9 * Hn), Dk = new Float64Array(9 * D);
    for (let i = 0; i < D; i++) for (let j = 0; j < Hn; j++) W1[i * Hn + j] = w.W1[j][i];
    for (let k = 0; k < 9; k++) { for (let j = 0; j < Hn; j++) W2[k * Hn + j] = w.W2[k][j]; for (let i = 0; i < D; i++) Dk[k * D + i] = w.D[k][i]; }
    PR = { H: Hn, D, K: w.pi.length, n0: w.n0, X: w.X, W1, W2, Dk, b1: w.t.map(t => Float64Array.from(w.b1, (b, j) => b + t[j])), b2: w.to.map(t => Float64Array.from(w.b2, (b, k) => b + t[k])), T: w.temp || 1, TR: w.tempR || w.temp || 1, bp: w.bPaga || 0, bf: w.bFora || 0 };
  }
  function base(v, hs) { // devolve função estilo -> chance de cada lance
    if (!PR) pronta(); const q = PR, x = H.feats(v, hs), m = H.mask(v, hs); let n = 0; for (let i = 0; i < q.D; i++) if (x[i] !== 0) IDX[n++] = i;
    B0.fill(0); for (let y = 0; y < n; y++) { const i = IDX[y], z = x[i], o = i * q.H; for (let j = 0; j < q.H; j++) B0[j] += q.W1[o + j] * z; }
    const dir = new Float64Array(9); for (let k = 0; k < 9; k++) if (m[k]) { let s = 0; const d = k * q.D; for (let y = 0; y < n; y++) s += q.Dk[d + IDX[y]] * x[IDX[y]]; dir[k] = s; }
    return { m, dir, d: H.tolos(v, hs) };
  }
  function chances(b, kk, out) {
    const q = PR, k = kk % q.n0, xv = q.X[(kk - k) / q.n0], b1 = q.b1[k], b2 = q.b2[k]; for (let j = 0; j < q.H; j++) HD[j] = Math.tanh(B0[j] + b1[j]);
    const resp = b.m[6], T = resp ? q.TR : q.T; let mx = -1e9, t = 0, nl = 0;
    for (let a = 0; a < 9; a++) if (b.m[a]) { let s = b2[a] + b.dir[a]; const o = a * q.H; for (let j = 0; j < q.H; j++) s += q.W2[o + j] * HD[j]; if (a === 6) s += q.bp + (HV ? 0 : q.bf) + xv[1]; else if (a === 4) s += xv[2]; out[a] = s; if (s > mx) mx = s; nl++; }
    for (let a = 0; a < 9; a++) { if (b.m[a]) { out[a] = Math.exp((out[a] - mx) / T); t += out[a]; } else out[a] = 0; }
    for (let a = 0; a < 9; a++) if (b.m[a]) out[a] = out[a] / t * (1 - EPS) + EPS / nl;
    if (b.d) { t = 0; for (let a = 0; a < 9; a++) { if (b.d[a]) out[a] *= H.TOLO; t += out[a]; } for (let a = 0; a < 9; a++) out[a] /= t; } return out;
  }
  let HV = 1; const P9 = new Float64Array(9);

  /* estado leve da mão, igual ao do treino: h[p] forças crescentes, t[p] carta na mesa (null nada, -1 coberta) */
  function passo(s, p, a) { // cartas 0-2 (da menor), 3 menor coberta, 4 pede, 5 desiste; resposta: 0 aceita, 1 corre, 4 aumenta
    const val = s.kind === 1 ? 3 : PTS[s.v], fim = (w, x) => { s.fim = w; s.pts = x; return s; };
    if (s.pend >= 0) { if (a === 1) return fim(s.pend, val); if (a === 0) { s.v++; s.lr = s.pend; s.pend = -1; return s; } s.v++; s.pend = p; return s; }
    if (a === 4) { s.pend = p; return s; }
    if (a === 5) return fim(1 - p, val);
    const k = a === 3 ? 0 : a, st = a === 3 ? -1 : s.h[p][k]; s.h[p] = s.h[p].filter((_, i) => i !== k); s.t[p] = st;
    if (s.t[1 - p] === null) { s.vez = 1 - p; return s; }
    const w = s.t[0] > s.t[1] ? 0 : s.t[1] > s.t[0] ? 1 : 2; s.res = s.res.concat([w]); const z = resolve(s.res); if (z >= 0) return fim(z, val);
    if (w !== 2) s.lead = w; s.t = [null, null]; s.vez = s.lead; return s;
  }
  const copia = s => ({ h: [s.h[0], s.h[1]], t: [s.t[0], s.t[1]], res: s.res, lead: s.lead, vez: s.vez, mao: s.mao, v: s.v, lr: s.lr, pend: s.pend, kind: s.kind, sc: s.sc, fim: -1, pts: 0 });
  function visao(s, p) { // o que a rede de pessoas precisa ver
    const resp = s.pend >= 0, val = s.kind === 1 ? 3 : PTS[s.v], legal = [], pl = x => x === null ? null : x === -1 ? { c: null, cov: true } : { c: CC[x], cov: false };
    if (resp) { legal.push({ type: 'accept' }, { type: 'run' }); if (s.v + 1 < 4) legal.push({ type: 'raise' }); }
    else { legal.push({ type: 'play' }); if (!s.kind && s.lr !== p && s.v < 4) legal.push({ type: 'raise' }); if (s.kind !== 2) legal.push({ type: 'fold' }); }
    const v = { me: p, manilha: 99, roundIdx: s.res.length, rounds: [], results: s.res.map(x => x === 2 ? 't' : x), value: val, pending: resp ? { by: s.pend, level: PTS[s.v + 1] } : null, lastRaiser: s.lr < 0 ? null : s.lr, phase: resp ? 'response' : 'turn', kind: s.kind === 1 ? 'onze' : s.kind === 2 ? 'ferro' : 'normal', mao: s.mao, score: s.sc, legal, canCover: s.res.length > 0 };
    v.rounds[v.roundIdx] = { plays: [pl(s.t[0]), pl(s.t[1])] }; return v;
  }
  const legais = (s, p) => { // meus lances
    if (s.pend >= 0) return s.v + 1 < 4 ? [0, 1, 4] : [0, 1];
    const h = s.h[p], tb = s.t[1 - p], l = []; for (let i = 0; i < h.length; i++) if ((!i || h[i] !== h[i - 1]) && !(i && tb !== null && h[i] < tb)) l.push(i);
    if (s.res.length && tb !== null && h[0] < tb) l.push(3); if (!s.kind && s.lr !== p && s.v < 4) l.push(4); return l;
  };
  /* minha continuação aprendida com o próprio motor (ml/eu-gerar.js + ml/eu-treinar.py): situação -> chance de cada lance. Sem ela, vale a estratégia da 2.0. */
  let CORTE = 0.1, EU = null; /* CORTE: na simulação, lance que a rede acha pior que essa fração do melhor não é jogado (1 = joga sempre o melhor, como o motor faz de verdade) */ const HE = new Float64Array(128), QE = new Float64Array(9);
  function usarEu(w) { if (!w) { EU = null; return; } const Hn = w.b1.length, D = w.W1[0].length, W1 = new Float64Array(D * Hn), W2 = new Float64Array(9 * Hn), Dk = new Float64Array(9 * D); for (let i = 0; i < D; i++) for (let j = 0; j < Hn; j++) W1[i * Hn + j] = w.W1[j][i]; for (let k = 0; k < 9; k++) { for (let j = 0; j < Hn; j++) W2[k * Hn + j] = w.W2[k][j]; for (let i = 0; i < D; i++) Dk[k * D + i] = w.D[k][i]; } EU = { H: Hn, D, W1, W2, Dk, b1: Float64Array.from(w.b1), b2: Float64Array.from(w.b2) }; }
  function euRede(s, p, l, rng) {
    const q = EU, x = H.feats(visao(s, p), s.h[p]), resp = s.pend >= 0; let n = 0; for (let i = 0; i < q.D; i++) if (x[i] !== 0) IDX[n++] = i;
    for (let j = 0; j < q.H; j++) HE[j] = q.b1[j]; for (let y = 0; y < n; y++) { const i = IDX[y], z = x[i], o = i * q.H; for (let j = 0; j < q.H; j++) HE[j] += q.W1[o + j] * z; } for (let j = 0; j < q.H; j++) HE[j] = Math.tanh(HE[j]);
    let mx = -1e9, t = 0; for (let i = 0; i < l.length; i++) { const a = resp && l[i] < 2 ? 6 + l[i] : l[i], o = a * q.H, d = a * q.D; let v = q.b2[a]; for (let j = 0; j < q.H; j++) v += q.W2[o + j] * HE[j]; for (let y = 0; y < n; y++) v += q.Dk[d + IDX[y]] * x[IDX[y]]; QE[i] = v; if (v > mx) mx = v; }
    if (!rng) { const o = new Float64Array(l.length); for (let i = 0; i < l.length; i++) t += o[i] = Math.exp(QE[i] - mx); for (let i = 0; i < l.length; i++) o[i] /= t; return o; }
    for (let i = 0; i < l.length; i++) { const e = Math.exp(QE[i] - mx); QE[i] = e < CORTE ? 0 : e; t += QE[i]; } let u = rng() * t; for (let i = 0; i < l.length; i++) { u -= QE[i]; if (QE[i] && u <= 0) return l[i]; } return l[0];
  }
  function euSigo(s, p, rng) { // minha continuação nas simulações: estratégia treinada
    let l = legais(s, p); if (l.length === 1) return l[0]; const d = H.tolos(visao(s, p), s.h[p]); if (d) { const b = l.filter(a => !d[s.pend >= 0 && a < 2 ? 6 + a : a]); if (b.length) l = b; if (l.length === 1) return l[0]; } if (EU) return euRede(s, p, l, rng);
    const q = V && V.pesos(s, p); let t = 0; if (q) for (const a of l) t += q[a];
    if (t > 0) { let mx = 0; for (const a of l) if (q[a] > mx) mx = q[a]; let u = 0; for (const a of l) if (q[a] >= 0.25 * t || q[a] === mx) u += q[a]; u *= rng(); for (const a of l) if (q[a] >= 0.25 * t || q[a] === mx) { u -= q[a]; if (u <= 0) return a; } return l[0]; }
    if (s.pend >= 0) { const h = s.h[p]; return h.length && h[h.length - 1] >= 10 ? 0 : 1; }
    const tb = s.t[1 - p], h = s.h[p]; if (tb === null) return l.filter(a => a < 3).pop(); for (const a of l) if (a < 3 && h[a] > tb) return a; return 0;
  }
  const abre2 = s => s.pend < 0 && s.res.length === 1 && s.res[0] === 2 && s.t[0] === null && s.t[1] === null, maiorDe = h => h[h.length - 1] === h[0] ? 0 : h.length - 1; /* vou abrir a 2ª vaza depois de empate na 1ª: ela decide a mão, então é a maior carta. Guardar a maior perdia: 69 vezes nas partidas reais, 2 mãos ganhas */
  let EMPATE = false; /* 21.6: depois de empate na 1ª vaza, quem abre a 2ª joga a carta maior (a 2ª decide a mão). Sem isto a simulação supunha que às vezes ele guardava a manilha, e o Mestre pagava e pedia demais nesse caso. Ligado e desligado a cada chamada de avaliar */
  function pessoa(s, p, k, rng) { const hs = s.h[p], v = visao(s, p); HV = hs.length; const q = chances(base(v, hs), k, P9); let u = rng(), a = 0; for (let i = 0; i < 9; i++) if (q[i]) { a = i; u -= q[i]; if (u < 0) break; } if (EMPATE && a < 4 && abre2(s)) return hs.length - 1; return a === 6 ? 0 : a === 7 ? 1 : a; }
  function joga(s, me, k, rng) { for (let n = 0; s.fim < 0 && n < 40; n++) { const p = s.pend >= 0 ? 1 - s.pend : s.vez; passo(s, p, p === me ? euSigo(s, p, rng) : pessoa(s, p, k, rng)); } const a = s.sc[me], b = s.sc[1 - me]; return s.fim === me ? W(a + s.pts, b) : s.fim === 1 - me ? W(a, b + s.pts) : W(a, b); }

  /* Plano da mão: em vez de supor como eu seguiria, cada ponto futuro em que eu volto a decidir (identificado só pelo que se vê na mesa) guarda o que cada lance rendeu.
   * Fase 1 (aprende = true): experimenta, começando pelos lances que a rede acha bons. Fase 2: segue o melhor lance achado e mede, com sorteios novos. */
  const CP = 0.15, MINP = 10;
  function noPlano(arv, ch, s, me) { let no = arv.get(ch); if (!no) { const l = legais(s, me); no = { l, n: 0, N: new Float64Array(l.length), Q: new Float64Array(l.length), p: l.length > 1 ? euRede(s, me, l, null) : null }; arv.set(ch, no); } return no; }
  function jogaPlano(s, me, k, rng, arv, ch, aprende) {
    const cam = aprende ? [] : null;
    for (let n = 0; s.fim < 0 && n < 40; n++) { const p = s.pend >= 0 ? 1 - s.pend : s.vez; let a;
      if (p === me) { const no = noPlano(arv, ch, s, me); let b = 0;
        if (no.l.length > 1) { if (aprende) { let mx = -1e9; const sq = CP * Math.sqrt(no.n + 1); let tq = 0; for (let i = 0; i < no.l.length; i++) tq += no.Q[i]; const md = no.n ? tq / no.n : 0; for (let i = 0; i < no.l.length; i++) { const v = (no.N[i] ? no.Q[i] / no.N[i] : md) + sq * (no.p[i] * 0.8 + 0.2 / no.l.length) / (1 + no.N[i]); if (v > mx) { mx = v; b = i; } } cam.push(no, b); }
          else { const z = no.n >= MINP ? no.N : no.p; for (let i = 1; i < no.l.length; i++) if (z[i] > z[b]) b = i; } }
        a = no.l[b]; ch += '/' + a; passo(s, p, a);
      } else { a = pessoa(s, p, k, rng); const c = s.pend < 0 && a < 3 ? s.h[p][a] : -1; ch += '.' + (c >= 0 ? 'c' + c : a); passo(s, p, a); } }
    const a = s.sc[me], b = s.sc[1 - me], x = s.fim === me ? W(a + s.pts, b) : s.fim === 1 - me ? W(a, b + s.pts) : W(a, b);
    if (cam) for (let i = 0; i < cam.length; i += 2) { const no = cam[i], j = cam[i + 1]; no.n++; no.N[j]++; no.Q[j] += x; } return x;
  }

  /* refaz a mão pelos acontecimentos à vista; devolve o estado e o peso de cada (cartas dele, estilo) */
  function crenca(ev, info, prior) { // info: me, mr, vira, minhas (3 cartas iniciais), mao, kind, sc
    const { me, mr } = info, op = 1 - me, K = G.pi.length, st = c => s14(E.cardFromId(c), mr), minhas = info.minhas.map(st);
    const abertas = ev.filter(e => e.t === 'play' && e.p === op && !e.cov && e.c).map(e => st(e.c)), cob = ev.filter(e => e.t === 'play' && e.p === op && (e.cov || !e.c)).length;
    const cnt = new Array(14).fill(4); for (let i = 10; i < 14; i++) cnt[i] = 1; const mrs = 4; cnt[mr] = 0; void mrs;
    cnt[st(info.vira)]--; for (const c of minhas) cnt[c]--; for (const c of abertas) cnt[c]--;
    const n = 3 - abertas.length, maos = [], pes = [], U = []; for (let i = 0; i < 14; i++) if (cnt[i] > 0) U.push(i);
    const cb = (m, r) => r === 1 ? m : r === 2 ? m * (m - 1) / 2 : m * (m - 1) * (m - 2) / 6;
    (function rec(i, falta, a, w) { if (!falta) { maos.push(a); pes.push(w); return; } for (let j = i; j < U.length; j++) for (let r = 1; r <= falta && r <= cnt[U[j]]; r++) rec(j + 1, falta - r, a.concat(new Array(r).fill(U[j])), w * cb(cnt[U[j]], r)); })(0, n, [], 1);
    const N = maos.length, P = new Float64Array(N * K), hop = maos.map(a => a.concat(abertas).sort(asc)), inv = maos.map(a => a.slice());
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) P[i * K + k] = pes[i] * prior[k];
    const s = { h: [null, null], t: [null, null], res: [], lead: info.mao, vez: info.mao, mao: info.mao, v: 0, lr: -1, pend: -1, kind: info.kind, sc: info.sc, fim: -1, pts: 0 }; s.h[me] = minhas.slice().sort(asc); s.h[op] = [];
    const pesa = (v, f) => { for (let i = 0; i < N; i++) { const hs = hop[i]; if (!P[i * K] && !P[i * K + 1]) continue; const a = f(hs, i); if (a < 0) { for (let k = 0; k < K; k++) P[i * K + k] = 0; continue; } HV = hs.length; const b = base(v, hs); for (let k = 0; k < K; k++) P[i * K + k] *= chances(b, k, P9)[a]; } };
    for (const e of ev) {
      if (s.fim >= 0) break;
      const dele = e.p === op;
      if (e.t === 'play') {
        const c = e.cov || !e.c ? -1 : st(e.c);
        if (dele) { const guardou = info.cobriu && c < 0 && s.res.length === 1 && s.res[0] === op && s.t[me] === null; pesa(visao(s, op), hs => c >= 0 ? hs.indexOf(c) : 3); if (guardou) for (let i = 0; i < N; i++) if (hop[i][hop[i].length - 1] === 13) for (let k = 0; k < K; k++) P[i * K + k] *= info.cobriu; /* 21.8: quem ganha a 1ª e entrega a 2ª está guardando carta. Nas partidas reais, com copas na minha mão, ele tinha o zap em 18 de 30; a conta esperava 4,6 */ for (let i = 0; i < N; i++) { const hs = hop[i], x = c >= 0 ? c : inv[i][0]; if (c < 0) inv[i] = inv[i].slice(1); hop[i] = hs.filter((_, j) => j !== hs.indexOf(x)); } }
        const p = e.p; if (!dele) { const x = e.cov ? st(e.c) : c; s.h[me] = s.h[me].filter((_, j) => j !== s.h[me].indexOf(x)); }
        s.t[p] = c; if (s.t[1 - p] === null) s.vez = 1 - p; else { const w = s.t[0] > s.t[1] ? 0 : s.t[1] > s.t[0] ? 1 : 2; s.res = s.res.concat([w]); if (resolve(s.res) >= 0) { s.fim = 9; break; } if (w !== 2) s.lead = w; s.t = [null, null]; s.vez = s.lead; }
      } else if (e.t === 'raise') { if (dele) pesa(visao(s, op), () => 4); passo(s, e.p, 4); }
      else if (e.t === 'accept') { if (dele) pesa(visao(s, op), () => 6); passo(s, e.p, 0); }
      else if (e.t === 'run') { if (dele) pesa(visao(s, op), () => 7); break; }
      else if (e.t === 'go' || e.t === 'fold') { if (dele) { const v = visao(s, op); if (e.t === 'go' || (info.kind === 1 && ev.indexOf(e) <= 1)) { v.phase = 'onze'; v.value = 1; v.legal = [{ type: 'go' }, { type: 'fold' }]; pesa(v, () => e.t === 'go' ? 8 : 5); } else pesa(v, () => 5); } if (e.t === 'fold') break; }
    }
    return { s, hop, P, N, K };
  }
  const estilos = c => { const o = new Array(c.K).fill(0); let t = 0; for (let i = 0; i < c.N; i++) for (let k = 0; k < c.K; k++) { o[k] += c.P[i * c.K + k]; } for (const x of o) t += x; return t > 0 ? o.map(x => x / t) : null; };

  const st = { n: 0, ms: 0 };
  /* view precisa trazer view.ev = acontecimentos desta mão (engine.js). mem guarda o estilo mostrado nas mãos anteriores. */
  function avaliar(view, rng, mem, o) {
    o = o || {}; const N = o.n || 600, me = view.me, op = 1 - me, info = x => x; void info;
    const meu = view.hand.concat(view.rounds.flatMap(r => r.plays[me] ? [r.plays[me].c] : [])).map(c => c.id), kind = view.kind === 'onze' ? 1 : view.kind === 'ferro' ? 2 : 0;
    if (!mem.m3) mem.m3 = { pi: G.pi.slice(), no: 0, ev: null, info: null };
    const m = mem.m3; if (m.no !== view.handNo) { // terminou uma mão: o que ela mostrou do estilo dele
      if (m.ev) {
        if (o.fim && view.antes && view.antes.no === m.no) m.ev = view.antes.ev; // 21.5: a mão anterior inteira. Antes ficava só o que havia até o meu último lance, e o fim da mão (ele correr do meu truco, as cartas jogadas depois) nunca entrava na leitura
        if (o.fim || o.solta) m.ev.forEach((x, i) => { const z = m.ev[i + 1]; if (x.t === 'raise' && x.p === me && z && z.p === op && x.level === 3) z.t === 'run' ? m.cor = (m.cor || 0) + 1 : m.pag = (m.pag || 0) + 1; }); // quantas vezes ele correu e quantas pagou o meu truco nesta partida
        const e = estilos(crenca(m.ev, m.info, m.pi)); if (e) { const r = o.lem === undefined ? 0.9 : o.lem; let t = 0; m.pi = e.map((x, k) => Math.pow(Math.max(x, 1e-6), r) * Math.pow(G.pi[k], 1 - r)); for (const x of m.pi) t += x; m.pi = m.pi.map(x => x / t); } }
      m.no = view.handNo;
    }
    m.ev = view.ev; m.info = { me, mr: view.manilha, vira: view.vira.id, minhas: meu, mao: view.mao, kind, sc: view.score.slice() };
    const c = crenca(view.ev, o.cobriu ? Object.assign({ cobriu: o.cobriu }, m.info) : m.info, m.pi); const ac = new Float64Array(c.N * c.K); let t = 0; for (let i = 0; i < ac.length; i++) { t += c.P[i]; ac[i] = t; } if (!(t > 0)) return null;
    const sorteia = u => { u *= t; let lo = 0, hi = ac.length - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (ac[q] > u) hi = q; else lo = q + 1; } return lo; };
    const onze = view.phase === 'onze', L = onze ? [8] : legais(c.s, me), soma = L.map(() => 0), q2 = L.map(() => 0), vivos = L.map(() => true); let n = 0;
    if (L.length === 1 && !onze) return { L, val: [0], s: c.s, n: 0 };
    if (o.soLer) return null; CORTE = o.corte === undefined ? 1 : o.corte; EMPATE = !!o.emp; F11 = view.phase !== 'onze' && o.f11 || 1; /* na minha mão de onze a conta fica a da 21.4: nas partidas reais, as que passaria a recusar em 11x8 ganharam 10 de 15 */
    let nCor = 0, sCor = 0, nPag = 0, sPag = 0; // pedido meu: quanto vale se ele corre e se ele não corre
    const cx = L.map(() => 0), RODADA = 60, arv = EU && o.plano ? new Map() : null;
    if (arv) { const NP = o.np || N; for (let r = 0; r < NP; r++) { const j = sorteia((r % RODADA + rng()) / RODADA), i = Math.floor(j / c.K), k = j % c.K; for (let a = 0; a < L.length; a++) { const s = copia(c.s); s.h[op] = c.hop[i]; if (!onze) passo(s, me, L[a]); jogaPlano(s, me, k, rng, arv, '' + a, true); } } }
    while (n < N) { for (let r = 0; r < RODADA; r++) { const j = sorteia((r + rng()) / RODADA), i = Math.floor(j / c.K), k = j % c.K; for (let a = 0; a < L.length; a++) if (vivos[a]) { const s = copia(c.s); s.h[op] = c.hop[i]; if (!onze) passo(s, me, L[a]); const vb = PTS[s.v], x = arv ? jogaPlano(s, me, k, rng, arv, '' + a, false) : joga(s, me, k, rng); soma[a] += x; q2[a] += x * x; cx[a]++; if (L[a] === 4) { if (s.fim === me && s.pts === vb) { nCor++; sCor += x; } else { nPag++; sPag += x; } } } } n += RODADA;
      const md = soma.map((x, a) => x / cx[a]), b = md.reduce((z, x, a) => vivos[a] && (z < 0 || x > md[z]) ? a : z, -1); let v = 0; for (let a = 0; a < L.length; a++) if (vivos[a]) { if (a !== b && md[b] - md[a] > 3 * Math.sqrt((q2[a] / cx[a] - md[a] ** 2 + q2[b] / cx[b] - md[b] ** 2) / n + 1e-9)) vivos[a] = false; else v++; } if (v < 2 && !onze) break; }
    return { L, val: soma.map((x, a) => x / cx[a]), vivos, s: c.s, n, c, cego: nCor && nPag ? Math.max(0, sCor / nCor - sPag / nPag) : 0 };
  }
  /* cautela para pedir sem ter lido o adversário. 21.5: quem já correu do meu truco 2 vezes ou mais sem pagar nenhuma corre de novo em 77% (contra 66% no primeiro pedido, 909 partidas reais): aí a cautela sai.
   * Quem correu mais que o dobro do que pagou: metade. O resto segue como na 21.4. */
  const cautela = (o, m) => { if (o.cego !== undefined) return o.cego; if (!o.solta) return 0.6; const c = m.cor || 0, p = m.pag || 0; return p === 0 ? (c >= 2 ? 0 : 0.6) : c >= 2 * p + 1 ? 0.3 : 0.6; };
  /* 21.6: perdi a 1ª, ganhei a 2ª e abri a última carta, Ás, 2 ou 3, à vista: quem pede truco aí costuma ter carta para matar. Nas partidas reais paguei 100 e ganhei 21 (com Q ou J à vista, 53%), e a conta esperava ganhar 48. Então só pago se a chance de ganhar a mão passar do necessário com 25% de sobra. Só com ele até 8: não há caso real com 9 ou 10 */
  const ultimaAlta = (s, me) => s.res.length === 2 && s.res[0] === 1 - me && s.res[1] === me && s.t[me] >= 7 && s.t[me] <= 9 && s.t[1 - me] === null;
  /* 21.7: ganhei ou empatei a 1ª, abri a 2ª com K, Ás, 2 ou 3 à vista e só sobrou K ou menos: a mão depende da carta que ele está vendo, e mesmo assim ele pede. Nas partidas reais, dos trucos com 1 ponto ou mais de folga paguei 22 e ganhei 3. Mesma exigência da última carta alta */
  const abertaAlta = (s, me) => s.res.length === 1 && s.res[0] !== 1 - me && s.t[me] >= 6 && s.t[me] <= 9 && s.t[1 - me] === null && s.h[me].length === 1 && s.h[me][0] <= 6;
  /* 22: ainda na 1ª, sem manilha e com duas cartas entre Ás, 2 e 3 (contando a que joguei). Nas partidas reais paguei truco assim 44 vezes e ganhei 73%, mais do que a conta esperava: aí não exijo folga para pagar */
  const duasAltas = (s, me) => { const c = (s.t[me] === null ? s.h[me] : s.h[me].concat(s.t[me])).slice().sort(asc), n = c.length; return s.res.length === 0 && n >= 2 && c[n - 1] <= 9 && c[n - 2] >= 7; };
  function decide(view, rng, mem, o) {
    o = o || {}; if (view.phase === 'reveal') return { type: 'hide' }; if (!garantir()) return null;
    const me = view.me, op = 1 - me, cert = M.certainty(view), r = avaliar(view, rng, mem, o), tem = t => view.legal.some(x => x.type === t);
    if (!r) return null;
    /* 21.7: em 11x10 com ele jogando primeiro, correr leva a 11x11 comigo jogando primeiro, e aí ganhei 46 de 105 partidas reais (com ele primeiro, 82 de 125). A tabela dá 65% nos dois casos; aqui vale 50% */
    if (view.phase === 'onze') return { type: r.val[0] > (o.onze && view.score[me] === 11 && view.score[op] === 10 && view.mao === op ? o.onze : W(view.score[me], view.score[op] + 1)) ? 'go' : 'fold' };
    if (view.phase === 'response' && view.score[op] + view.value >= 12 && r.L.length) r.val = r.val.map((x, i) => r.L[i] === 1 ? -1 : x); // correr já perde a partida
    if (cert.win && view.phase === 'response') r.val = r.val.map((x, i) => r.L[i] === 1 ? -1 : x);
    /* 21.4: com a carta dele na mesa, não joga a que perde a mão na hora se outra a segura, nem deixa de jogar a que ganha a mão. Na conta dava empate e ele entregava (98 de 2.709 casos reais);
     * matar nunca é pior: depois ainda dá para correr perdendo o mesmo. */
    if (view.phase === 'turn') { const d = H.tolos(view, view.hand.map(c => s14(c, view.manilha)).sort(asc)); if (d) r.val = r.val.map((x, i) => r.L[i] < 4 && d[r.L[i]] ? -1 : x); }
    /* 21.9: ele aumentou para 6 e eu paguei: agora só eu posso aumentar, então jogar quieto trava a mão em 6. Com a carta dele escondida ele nunca correu do meu 9 (17 vezes nas partidas reais, ganhei 3) e a conta esperava ganhar 66% na última carta, o real foi 32%. Só jogo. Continuo pedindo com o zap, com a mão já ganha, com a carta dele na mesa (16 de 16) ou se perder 6 já acaba a partida */
    if (o.teto && view.phase === 'turn' && view.value === 6 && r.s.t[op] === null && !cert.win && view.score[op] + 6 < 12 && Math.max(...r.s.h[me]) < 13) r.val = r.val.map((x, i) => r.L[i] === 4 ? -1 : x);
    /* 22: truco dele na 1ª com K ou menos de melhor carta: corro. Nas partidas reais corri 247 de 248 e na única que paguei perdi a partida */
    if (o.fraca && view.phase === 'response' && view.pending.level === 3 && r.s.res.length === 0 && view.score[op] + view.value < 12 && Math.max(...r.s.h[me], r.s.t[me] === null ? -1 : r.s.t[me]) <= 6) r.val = r.val.map((x, i) => r.L[i] === 1 ? x : -1);
    /* leitura: cada lance dele nesta mão conta. Sem leitura, a previsão de quantas vezes ele corre vale menos; se ser pago é ruim para mim, o pedido precisa compensar esse risco */
    const lidos = view.ev.filter(e => e.p === op && (e.t === 'play' || e.t === 'raise' || e.t === 'accept')).length, risco = cautela(o, mem.m3) / (1 + lidos) * (r.cego || 0);
    let b = 0; const pen = o.livre && view.phase === 'turn' && view.score[op] + view.value >= 12 ? 0 : risco + (o.pen === undefined ? 0.01 : o.pen), /* 22, livre: se perder a mão já acaba a partida, pedir não custa nada e vai sem cautela. Nas partidas reais, com a mão já perdida, deixei de tentar em 19 de 24 */ /* pedir ou aumentar só com vantagem clara na conta */ /* 21.5, resguardo: em cima de um pedido dele, pagar ou aumentar só com folga sobre correr. Nas partidas reais a conta de pagar saiu otimista: os trucos pagos por menos de 1 ponto renderam menos que correr */ folga = view.phase === 'response' ? (view.pending.level > 3 ? o.mg6 || 0 : Math.max(o.duas && duasAltas(r.s, me) ? 0 : o.mg3 || 0, view.score[op] <= 8 && (o.alta && ultimaAlta(r.s, me) || o.vista && abertaAlta(r.s, me)) ? o.alta * (W(view.score[me] + 3, view.score[op]) - W(view.score[me], view.score[op] + 3)) : 0)) : 0,
      vv = r.val.map((x, i) => (o.velho && r.vivos && !r.vivos[i] ? -2 : x < 0 ? x : x - (r.L[i] === 4 ? pen : 0) - (folga && r.L[i] !== 1 ? folga : 0))); /* lance descartado cedo também conta: senão o pedido escapa da vantagem mínima */ for (let i = 1; i < vv.length; i++) if (vv[i] > vv[b]) b = i;
    let a = r.L[b]; if (o.meu && view.phase === 'turn' && a < 4 && abre2(r.s)) a = maiorDe(r.s.h[me]); /* 21.6: se for abrir a 2ª com carta depois do empate, é com a maior; pedir ou não pedir não muda */
    if (o.cob && view.phase === 'turn' && a < 4 && r.s.t[op] === -1) a = 0; /* 21.6: carta coberta perde para qualquer uma, então gasta a menor e guarda a maior (nas partidas reais: gastou a maior 23 vezes, 0 ganhas) */
    if (o.menor && view.phase === 'turn' && a < 3 && r.s.t[op] !== null && r.s.t[op] >= 0) { const h = r.s.h[me], t = r.s.t[op]; if (h[a] > t) for (let i = 0; i < a; i++) if (h[i] > t && h[i] < h[a]) { a = i; break; } } /* 21.6: se a carta mais fraca já mata a dele, guarda a melhor. Gastar a maior de isca não rendeu nada nas partidas reais */
    if (o.mata && view.phase === 'turn' && a < 3 && r.s.res.length === 0 && r.s.t[op] !== null && r.s.t[op] >= 0 && r.s.t[op] <= 6) { const h = r.s.h[me], t = r.s.t[op]; if (h[a] === t && h[h.length - 1] <= 8) { const i = h.findIndex(x => x > t); if (i >= 0) a = i; } } /* 21.6: amarrar a 1ª deixa a mão para uma carta só, contra a melhor dele. Se o que sobra é 2 ou menos e dá para matar, mata: nas partidas reais amarrar assim ganhou 15 de 45, matar ganhou de 49% a 69% */
    if (o.trava && view.phase === 'turn' && a < 3 && r.s.res.length === 0 && r.s.t[op] !== null && r.s.t[op] >= 0) { const h = r.s.h[me], t = r.s.t[op]; if (h[a] === t && h[h.length - 1] >= 10) { const i = h.findIndex(x => x > t && x < 10); if (i >= 0) a = i; } } /* 21.8: ia amarrar a 1ª com manilha guardada e outra carta comum que mata: mata com ela. Amarrando, basta a ele uma manilha maior; matando, precisa passar pela carta igual e ainda ter a manilha maior. Nas partidas reais, com a mesma manilha, matar rendeu 4,3 ±4,4 pontos a mais que amarrar */
    if (o.certa && view.phase === 'turn' && a !== 4 && cert.win && r.s.t[op] !== null && view.score[me] + view.value < 12 && tem('raise')) a = 4; /* 21.6: a carta dele está na mesa e a minha já fecha a mão: pedir não custa nada (se corre, ganho o mesmo; se paga, ganho mais). Nas partidas reais deixei de pedir em 185 de 1.648 */
    if (view.phase === 'response') return { type: a === 0 ? 'accept' : a === 1 ? 'run' : 'raise' };
    if (a === 4 && tem('raise')) return { type: 'raise' };
    const ord = view.hand.map((c, i) => ({ i, s: s14(c, view.manilha) })).sort((x, y) => x.s - y.s); return a === 3 ? { type: 'play', index: ord[0].i, cov: true } : { type: 'play', index: ord[Math.min(a, ord.length - 1)].i };
  }
  /* lance já gravado na mesa: só aprende o estilo dele, sem decidir de novo */
  const observar = (view, mem, o) => { if (garantir() && view.phase !== 'reveal') avaliar(view, null, mem, Object.assign({ soLer: true }, o)); };
  const criar = (rng, o) => { const mem = {}; return { decide: v => decide(v, rng, mem, o) }; };
  /* campo mv das mesas jogadas por este motor. A 21.4 continua aqui inteira: mesa criada com ela segue com ela até o fim, e as mesas novas são sorteadas entre as duas (mesa.js).
   * A 21.5 é a 21.4 com duas peças ligadas, passadas em cada chamada (nada fica guardado entre uma mesa e outra): fim = memória com o fim de cada mão (e a contagem de quantas vezes ele correu e pagou o meu truco);
   * mg3 e mg6 = folga para pagar truco e para pagar seis ou mais. Estudo e medições: ml/21.5/CRITERIOS.md */
  const VERSAO = 22, ANTERIOR = 21.4, VERSOES = [ANTERIOR, 21.5, 21.6, 21.7, 21.8, 21.9, VERSAO], V216 = Object.freeze({ emp: 1, meu: 1, cob: 1, mg3: 0.01, alta: 0.25, f11: 0.9, menor: 1, certa: 1, mata: 1 }), V217 = Object.freeze(Object.assign({ vista: 1, onze: 0.5 }, V216)), V218 = Object.freeze(Object.assign({ trava: 1, cobriu: 5 }, V217)), V219 = Object.freeze(Object.assign({ teto: 1 }, V218)), NOVA = Object.freeze(Object.assign({ fraca: 1, livre: 1, duas: 1 }, V219)), V215 = Object.freeze({ fim: 1, mg3: 0.01, mg6: 0.1 }), IGUAL = Object.freeze({});
  const modo = mv => mv === VERSAO ? NOVA : mv === 21.9 ? V219 : mv === 21.8 ? V218 : mv === 21.7 ? V217 : mv === 21.6 ? V216 : mv === 21.5 ? V215 : IGUAL; /* 22 = 21.9 + fraca (truco na 1ª com K ou menos: corre) + livre (perder já acaba a partida: pede sem cautela) + duas (truco na 1ª com duas cartas entre Ás, 2 e 3: paga sem folga mínima). 21.9 = 21.8 + teto (paguei o 6 dele e não vejo a carta dele: não peço 9). 21.8 = 21.7 + trava (não amarra a 1ª com manilha guardada se outra carta comum mata) + cobriu (ele ganhou a 1ª e abriu a 2ª coberta: o zap guardado pesa 5 vezes mais na leitura). 21.7 = 21.6 + vista (carta alta aberta na 2ª com sobra fraca: paga truco só com a folga da alta) + onze (11x10 com ele jogando primeiro: aceita com 50%). 21.6 = 21.4 + três correções (emp: depois de empate ele abre a 2ª com a maior; meu: eu também; cob: contra carta coberta gasto a menor) + o resguardo da 21.5 para pagar truco (mg3: só com 1 ponto de folga sobre correr; alta: 25% a mais de chance de ganhar a mão quando a minha última carta, Ás, 2 ou 3, já está à vista) + o peso certo de ele chegar a 11 (f11) + matar com a menor que mata (menor) + pedir com a mão já ganha (certa) + não amarrar a 1ª com sobra fraca se dá para matar (mata). Sem a memória nem a folga de seis da 21.5. Estudo: ml/21.6/CRITERIOS.md */
  const api = { VERSAO, ANTERIOR, VERSOES, modo, decide, observar, avaliar, criar, usar, usarEu, crenca, st, W };
  if (NODE) module.exports = api; else root.TrucoMestre3 = api;
})(typeof window !== 'undefined' ? window : globalThis);
