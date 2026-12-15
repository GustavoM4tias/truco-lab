/* Mestre — bot treinado por self-play (CFR). Navegador: window.TrucoMestre. Node: module.exports.
 *
 * Três camadas, nesta ordem:
 *  1. CERTEZAS  — quando o resultado da mão pode ser provado com o que o bot vê, a jogada é calculada.
 *  2. PLACAR    — situações em que a conta da partida manda (correr já perde a partida, mão de onze...).
 *  3. TABELA    — estratégia aprendida em milhões de mãos contra si mesmo (ml/cfr.js): para cada
 *                 situação, com que frequência jogar cada carta, pedir, aceitar ou correr.
 * O bot decide só com o `view` do seu lado: nunca vê a mão do adversário.
 *
 * A "situação" (infoset) resume o que o bot sabe:
 *   cartas na mão (força exata 0..13) · carta na mesa · resultado das vazas · valor da mão ·
 *   quem pediu por último · se está respondendo a um pedido.
 */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const E = NODE ? require('./engine.js') : root.TrucoEngine;
  const B = NODE ? require('./bots.js') : root.TrucoBots;
  const { resolveResults, LEVELS, makeDeck } = E;

  /* ---------- abstração (compartilhada com o treino) ---------- */
  const NA = 5;                         // ações: 0,1,2 = carta (da menor p/ a maior) · 3 = menor coberta · 4 = pedir
  const NINFO = 680 * 16 * 7 * 30;      //        resposta: 0 = aceitar · 1 = correr · 4 = aumentar
  const HIDX = new Int16Array(3375).fill(-1);
  (function () {
    let n = 0;
    HIDX[14 * 225 + 14 * 15 + 14] = n++;
    for (let a = 0; a < 14; a++) HIDX[a * 225 + 14 * 15 + 14] = n++;
    for (let a = 0; a < 14; a++) for (let b = a; b < 14; b++) HIDX[a * 225 + b * 15 + 14] = n++;
    for (let a = 0; a < 14; a++) for (let b = a; b < 14; b++) for (let c = b; c < 14; c++) HIDX[a * 225 + b * 15 + c] = n++;
  })();
  function handIdx(h) { // h: forças em ordem crescente
    const n = h.length;
    return HIDX[(n > 0 ? h[0] : 14) * 225 + (n > 1 ? h[1] : 14) * 15 + (n > 2 ? h[2] : 14)];
  }
  function infoIdx(hi, table, hist, vIdx, lr, phase) { return (((hi * 16 + table) * 7 + hist) * 15 + vIdx * 3 + lr) * 2 + phase; }
  /* histórico das vazas, relativo a quem decide: 0=ganhei 1=perdi 2=empate */
  function histCode(r) {
    if (r.length === 0) return 0;
    if (r.length === 1) return 1 + r[0];
    if (r[0] === 0 && r[1] === 1) return 4;
    if (r[0] === 1 && r[1] === 0) return 5;
    return 6;
  }
  const s14 = (c, mr) => c.r === mr ? 10 + c.s : c.r; // força 0..13 (manilhas 10..13)

  /* ---------- tabela ---------- */
  let KEYS = null, PROBS = null, tableTried = false;
  function loadTable(b64) {
    let bytes;
    if (b64 instanceof Uint8Array) bytes = b64;
    else if (NODE) bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    else { const s = atob(b64); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); }
    const n = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    KEYS = new Uint32Array(n);
    const dv = new DataView(bytes.buffer, bytes.byteOffset + 4, n * 4);
    for (let i = 0; i < n; i++) KEYS[i] = dv.getUint32(i * 4, true);
    PROBS = bytes.subarray(4 + n * 4, 4 + n * 4 + n * NA);
    return n;
  }
  function ensureTable() {
    if (KEYS || tableTried) return;
    tableTried = true;
    try {
      const t = NODE ? require(process.env.MESTRE_TABELA || './mestre-tabela.js') : root.TrucoMestreTabela;
      if (t) loadTable(t.b64 || t);
    } catch (e) { /* sem tabela: o bot usa a regra de reserva */ }
  }
  function lookup(idx) {
    if (!KEYS) return null;
    let lo = 0, hi = KEYS.length - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1, k = KEYS[m];
      if (k === idx) return PROBS.subarray(m * NA, m * NA + NA);
      if (k < idx) lo = m + 1; else hi = m - 1;
    }
    return null;
  }

  /* ---------- camada 1: o que dá para provar ---------- */
  function certainty(v) {
    const me = v.me, mr = v.manilha, out = { win: false, lose: false, card: -1 };
    if (v.phase !== 'turn' && v.phase !== 'response') return out;
    const cur = v.rounds[v.roundIdx], op = cur.plays[1 - me], mine = cur.plays[me];
    const after = w => resolveResults(v.results.concat([w]));
    const aw = after(me), at = after('t'), al = after(1 - me);
    const winEnds = aw.done && aw.winner === me, tieEnds = at.done && at.winner === me;
    const loseEnds = al.done && al.winner === 1 - me, tieLoses = at.done && at.winner === 1 - me;
    const unseenMax = () => {
      const known = new Set([v.vira.id]);
      v.hand.forEach(c => known.add(c.id));
      v.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
      let m = -1;
      for (const c of makeDeck()) if (!known.has(c.id)) { const s = s14(c, mr); if (s > m) m = s; }
      return m;
    };
    if (mine) { // já joguei nesta vaza (só acontece respondendo a um pedido)
      if (!mine.cov && winEnds && s14(mine.c, mr) > unseenMax()) out.win = true;
      return out;
    }
    if (!v.hand.length) return out;
    const hs = v.hand.map(c => s14(c, mr));
    const best = Math.max(...hs);
    if (op) {
      const os = op.cov ? -1 : s14(op.c, mr);
      let need = null;
      if (winEnds && best > os) need = s => s > os;
      else if (tieEnds && best >= os) need = s => s >= os;
      if (need) { // a menor carta que resolve
        out.win = true;
        let bi = -1;
        hs.forEach((s, i) => { if (need(s) && (bi < 0 || s < hs[bi])) bi = i; });
        out.card = bi;
      }
      if ((loseEnds && best < os) || (loseEnds && tieLoses && best <= os)) out.lose = true;
    } else if (winEnds && best > unseenMax()) {
      out.win = true; out.card = hs.indexOf(best);
    }
    return out;
  }

  /* ---------- situação a partir do view ---------- */
  function encode(v) {
    const me = v.me, mr = v.manilha;
    const hand = v.hand.map((c, i) => ({ i, s: s14(c, mr) })).sort((a, b) => a.s - b.s);
    const cur = v.rounds[v.roundIdx];
    const phase = v.phase === 'response' ? 1 : 0;
    const tp = phase ? cur.plays[me] : cur.plays[1 - me];
    const table = !tp ? 15 : tp.cov ? 14 : s14(tp.c, mr);
    const hist = histCode(v.results.map(w => w === 't' ? 2 : w === me ? 0 : 1));
    const nobet = v.kind !== 'normal';
    const vIdx = nobet ? 0 : LEVELS.indexOf(v.value);
    const lr = nobet ? 1 : v.lastRaiser == null ? 0 : v.lastRaiser === me ? 1 : 2;
    return { hand, idx: infoIdx(handIdx(hand.map(x => x.s)), table, hist, vIdx, lr, phase) };
  }

  const RESERVA = { acceptMin: 0.36, raiseMin: 0.72, bluff: 0.08, trap: 0.10, noise: 0, aggr: 0.9, showRate: 0, cover: 0.5, onzeAdj: 0, samples: 200 };
  const stats = { tabela: 0, reserva: 0, certeza: 0 };

  function pick(probs, legal, rng) { // corta ruído (<5%) e sorteia
    let tot = 0;
    const w = new Array(NA).fill(0);
    for (let a = 0; a < NA; a++) if (legal[a] && probs[a] >= 13) { w[a] = probs[a]; tot += w[a]; }
    if (tot <= 0) return -1;
    let x = rng() * tot;
    for (let a = 0; a < NA; a++) { if (w[a] <= 0) continue; x -= w[a]; if (x <= 0) return a; }
    for (let a = NA - 1; a >= 0; a--) if (w[a] > 0) return a;
    return -1;
  }

  /* ---------- leitura do adversário (dentro da partida) ----------
   * mem guarda o que o bot OBSERVOU nesta partida: quantas vezes o adversário correu ou aceitou
   * os meus pedidos, e quantas vezes ele pediu. Com isso a estratégia da tabela é inclinada:
   *  - corre muito dos meus pedidos  -> peço mais (blefe rende);
   *  - aceita quase tudo             -> blefo menos e peço mais com mão forte;
   *  - quase nunca pede              -> quando pede, respeito mais (corro mais);
   *  - pede toda hora                -> pago mais. */
  const TILT = { on: 1, pf: 0.5, w: 3, fHi: 0.65, k1: 0, k2: 2, k3: 0.6, rho0: 0.48, w2: 6, k4: 2, k5: 1.6, qLo: 0.8, qHi: 1.25, pT: 0.55 };
  try { if (NODE && process.env.MESTRE_TILT) Object.assign(TILT, JSON.parse(process.env.MESTRE_TILT)); } catch (e) { }
  const newMem = () => ({ R: 0, A: 0, hands: 0, oppRaises: 0, hand: -1, seenRaise: 0, myRaise: null });
  function observe(view, mem) {
    if (mem.myRaise != null) {
      if (view.handNo !== mem.myRaise || view.phase === 'reveal') mem.R++; else mem.A++;
      mem.myRaise = null;
    }
    if (view.handNo !== mem.hand) { mem.hand = view.handNo; mem.seenRaise = 0; if (view.kind === 'normal') mem.hands++; }
    if (view.phase === 'response' && view.pending && view.pending.level !== mem.seenRaise) { mem.seenRaise = view.pending.level; mem.oppRaises++; }
  }
  function decide(view, rng, mem) {
    if (!mem || !TILT.on) return decideCore(view, rng, null);
    observe(view, mem);
    const a = decideCore(view, rng, mem);
    if (a.type === 'raise' && view.phase === 'turn') mem.myRaise = view.handNo;
    return a;
  }
  function decideCore(view, rng, mem) {
    ensureTable();
    const has = t => view.legal.some(x => x.type === t);
    const me = view.me, opp = 1 - me;
    if (view.phase === 'reveal') return { type: 'hide' };          // não dá informação de graça
    if (view.phase === 'onze') {
      // Jogar: ganhando fecha a partida; perdendo dá 3. Correr dá 1. Limiares pela conta da partida.
      const p = B.estimate(view, rng, 400).win, s = view.score[opp];
      return { type: p >= (s >= 10 ? 0.50 : s === 9 ? 0.62 : 0.45) ? 'go' : 'fold' };
    }
    const cert = certainty(view);
    const fallback = () => {
      stats.reserva++;
      const a = B.decideWith(view, RESERVA, rng);
      return a.type === 'fold' ? view.legal[0] : a;
    };
    if (view.phase === 'response') {
      const canR = has('raise');
      const runLosesMatch = view.score[opp] + view.value >= view.target;
      if (cert.win) { stats.certeza++; return { type: canR ? 'raise' : 'accept' }; }
      if (cert.lose) { stats.certeza++; return { type: runLosesMatch ? 'accept' : 'run' }; }
      const pr = lookup(encode(view).idx);
      if (!pr) { const a = fallback(); return (a.type === 'run' && runLosesMatch) ? { type: 'accept' } : a; }
      stats.tabela++;
      let prr = pr;
      if (mem && mem.hands >= 3) { // ele pede pouco ou muito?
        const q = ((mem.oppRaises + TILT.rho0 * TILT.w2) / (mem.hands + TILT.w2)) / TILT.rho0;
        if (q < TILT.qLo || q > TILT.qHi) {
          const p = B.estimate(view, rng, 120).win;
          prr = [pr[0], pr[1], pr[2], pr[3], pr[4]];
          if (q < TILT.qLo && p < TILT.pT) { const m = Math.min(1, (TILT.qLo - q) / TILT.qLo * TILT.k4) * prr[0]; prr[0] -= m; prr[1] += m; }
          else if (q > TILT.qHi && p > 0.30) { const m = Math.min(1, (q - TILT.qHi) * TILT.k5) * prr[1]; prr[1] -= m; prr[0] += m; }
        }
      }
      let a = pick(prr, [1, 1, 0, 0, canR ? 1 : 0], rng);
      if (a < 0) a = 0;
      if (a === 1 && runLosesMatch) a = 0;
      return { type: a === 0 ? 'accept' : a === 1 ? 'run' : 'raise' };
    }
    // minha vez de jogar
    const canR = view.canRaise;
    if (cert.win) {
      stats.certeza++;
      if (canR) return { type: 'raise' };
      if (cert.card >= 0) return { type: 'play', index: cert.card };
    }
    // se perder esta mão já entrega a partida, pedir não custa nada
    if (canR && view.score[opp] + view.value >= view.target) return { type: 'raise' };
    const en = encode(view), pr = lookup(en.idx);
    if (!pr) return fallback();
    stats.tabela++;
    const legal = [0, 0, 0, view.canCover ? 1 : 0, canR ? 1 : 0];
    en.hand.forEach((x, k) => { if (k === 0 || x.s !== en.hand[k - 1].s) legal[k] = 1; });
    let prt = pr;
    if (mem && canR && view.value === 1 && (mem.R + mem.A) >= 1) { // ele corre ou paga os meus pedidos?
      const f = (mem.R + TILT.pf * TILT.w) / (mem.R + mem.A + TILT.w);
      let tot = 0; for (let i = 0; i < NA; i++) if (legal[i]) tot += pr[i];
      if (tot > 0) {
        const r = pr[4] / tot;
        let r2 = r;
        if (f > TILT.fHi) r2 = r + (1 - r) * Math.min(1, TILT.k1 * (f - TILT.fHi) * 4);
        else if (f < 0.4) {
          const p = B.estimate(view, rng, 120).win;
          if (p < 0.45) r2 = r * Math.pow(f / 0.4, TILT.k2);
          else if (p >= 0.6) r2 = r + (1 - r) * TILT.k3 * (0.4 - f) / 0.4;
        }
        if (r2 !== r) {
          prt = [0, 0, 0, 0, 0];
          const rest = tot - pr[4];
          for (let i = 0; i < 4; i++) if (legal[i]) prt[i] = rest > 0 ? pr[i] / rest * (1 - r2) * 255 : 0;
          prt[4] = r2 * 255;
        }
      }
    }
    const a = pick(prt, legal, rng);
    if (a < 0) return fallback();
    if (a === 4) return { type: 'raise' };
    if (a === 3) return { type: 'play', index: en.hand[0].i, cov: true };
    return { type: 'play', index: en.hand[a].i };
  }

  const PROFILE = {
    id: 'mestre', name: 'Mestre', emoji: '👑',
    desc: 'Treinado em milhões de mãos contra si mesmo. Não erra conta, paga blefe e blefa na medida.',
    tags: { agressividade: 4, blefe: 3 }, P: null, make: rng => { const mem = newMem(); return view => decide(view, rng, mem); }
  };
  if (B.register) B.register(PROFILE);

  const api = { TILT, newMem, NA, NINFO, handIdx, infoIdx, histCode, s14, certainty, encode, decide, loadTable, lookup, stats, PROFILE,
    tableSize: () => { ensureTable(); return KEYS ? KEYS.length : 0; } };
  if (NODE) module.exports = api; else root.TrucoMestre = api;
})(typeof window !== 'undefined' ? window : globalThis);
