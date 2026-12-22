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
  let CT = null; try { CT = NODE ? require('./mestre-conta.js') : root.TrucoConta; } catch (e) { CT = null; } // motor por conta (versão 15)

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
    const out = { hand, idx: infoIdx(handIdx(hand.map(x => x.s)), table, hist, vIdx, lr, phase), idx2: -1 };
    // Memória das cartas: a tabela não sabe o que já saiu. Se as cartas mais fortes que a minha já estão à
    // vista (na mesa, na vira ou na minha mão), a minha vale mais do que o número dela diz. "Promovo" cada
    // carta para a força que, num baralho cheio, teria o mesmo tanto de cartas acima dela, e consulto a tabela
    // com essa força. Só vale se a ordem entre as minhas cartas e a carta da mesa continuar a mesma.
    if (TILT.mc) {
      const visto = new Set([v.vira.id]);
      v.hand.forEach(c => visto.add(c.id));
      v.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && visto.add(pl.c.id)));
      const acima = new Array(14).fill(0), cheio = new Array(14).fill(0), existe = new Array(14).fill(false);
      for (const c of makeDeck()) {
        if (c.id === v.vira.id) continue;
        const x = s14(c, mr); existe[x] = true;
        for (let k = 0; k < x; k++) { cheio[k]++; if (!visto.has(c.id)) acima[k]++; }
      }
      const prom = s0 => { let b = s0; for (let k = 13; k > s0; k--) if (existe[k] && cheio[k] >= acima[s0]) { b = k; break; } return b; };
      const h2 = hand.map(x => prom(x.s)), t2 = table >= 14 ? table : prom(table);
      let mudou = t2 !== table, ok = true;
      hand.forEach((x, k) => { if (h2[k] !== x.s) mudou = true; if (table < 14 && Math.sign(x.s - table) !== Math.sign(h2[k] - t2)) ok = false; });
      for (let k = 1; k < hand.length; k++) if ((hand[k].s === hand[k - 1].s) !== (h2[k] === h2[k - 1])) ok = false;
      if (mudou && ok) out.idx2 = infoIdx(handIdx(h2), t2, hist, vIdx, lr, phase);
    }
    return out;
  }
  const consulta = en => (en.idx2 >= 0 && lookup(en.idx2)) || lookup(en.idx);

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
  const TILT = { eq: 1, lam: 6, kap: 1.5, beta0: 0.25, on: 1, pf: 0.5, w: 3, fHi: 0.65, k1: 0, k2: 2, k3: 0.6, rho0: 0.48, w2: 3, k4: 2, k5: 4, qLo: 0.8, qHi: 1.4, pT: 0.55, bc: 1, bk: 2, fv: 4, dv: 1, bf: 1, br: 0, pm: 1, pl: 0.3, pg: 2, bmax: 0.9, bl: 1, bs: 0.5, mc: 1, mp: 16, ma: 3, fa: 1, sf: 0.5, xb: 0.25, qd: 0, sp: 1.8, v1: 0.02, v0: 1, fB: 0.7, om: 0.02, d2: 1, wb: 0.5, e2: 1, g2: 1, oe: 1, pe: 0, wt: 0.30, l1: 0.08, g1: 0, pk: 0.65, pq: 1.8, c1: 0, dc: 1, r6: 0, rb: 0, rl: 0.35, pu: 0, p6: 0.8, ct: 0, cg: 1, cp: 1, ap: 0.1, v2: 0, v3: 1, lk: 4 };
  /* 19/12/2026, versão 12 (laudo das 58 partidas da v11): oe (mão de onze pela conta de cartas; o estimador antigo errava ~8 pontos conforme quem abre) com om 0,02;
   * pk (truco com 65%+ na conta de cartas não se corre); l1 (abrindo a 1ª vaza, fica de fora a carta 8+ pontos abaixo da melhor na conta). */
  /* 20/12/2026, versão 13 (laudo das 206 partidas da v12): r6 (só aumenta para 6+ com 80% na conta de cartas: em 32 aumentos sem isso, 1 corrida);
   * rb/rl (truco com mão fraca só respondendo a 1ª vaza ou com a mão perdida na última carta); pu 0 (última carta na mesa: volta a regra mista de pagar);
   * dc (carta coberta se ganha com a menor carta). */
  /* 21/12/2026, versão 14: a 13 fez 60 de 117 (51%) contra 128 de 206 (62%) da 12. Volta a base da 12 (r6 0, rb 0: aumentos e trucos fracos como antes),
   * ficam dc e pu 0, entra p6 (aumento para 6+ com 80% na conta de cartas não se corre). */
  /* 21/12/2026, versão 15: ct 1 = motor por conta (mestre-conta.js). A tabela do treino e o sorteio saem das decisões de carta, pedir, pagar e correr;
   * ficam a mão de onze (já era conta) e as certezas. Com ct 0 (versões 1 a 14) nada muda.
   * Versão 16 (mesmo dia): cg 1 = com chance igual entre ganhar e entregar a vaza, ganha com a menor carta que ganha (quem faz a 1ª leva o empate). */
  /* 17/12/2026, das mesas da API: k5 1,6→4 e w2 6→3 (paga mais cedo quem pede truco toda hora), sf (não paga sem chance),
   * xb (não aumenta em cima do pedido dele com a mão morta).
   * 17/12/2026, 2ª rodada, de 393 mãos reais: sp (truco de quem pede pouco é de verdade: só paga com chance >= 1,8x a mínima) e qHi 1,25→1,4.
   * 17/12/2026, 3ª rodada: v1 (1ª vaza respondendo: conta exata das cartas tira a jogada que piora a mão em mais de 2 pontos;
   * caso real: 11x11, guardou a manilha e entregou a 1ª vaza, 75,8% contra 80,7%).
   * 17/12/2026, 4ª rodada (566 mãos reais): fB 0,7 (pedido com mão fraca, mas não perdida: de 45, o adversário pagou 21 e o Mestre ganhou 1).
   * 17/12/2026, 5ª rodada: om 0,06 (mão de onze: só joga com 6 pontos de chance acima do mínimo da conta).
   * ANTES[n] = valores da versão n do Mestre, para refazer mesas criadas com ela (mesa.js, campo mv). */
  const ANTES = { 1: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0, fB: 0.4, k5: 1.6, w2: 6, sf: 0, xb: 1, sp: 0, qHi: 1.25, v1: 0, v0: 0 }, 2: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0, fB: 0.4, sp: 0, qHi: 1.25, v1: 0, v0: 0 }, 3: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0, fB: 0.4, v1: 0, v0: 0 }, 4: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0, fB: 0.4, v0: 0 }, 5: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0, fB: 0.4 }, 6: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0 }, 7: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, d2: 0, om: 0.06 }, 8: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, g2: 0, e2: 0, wb: 1, om: 0.06 }, 9: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, om: 0.10, g2: 0, e2: 0 }, 10: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, om: 0.10, g2: 0 } , 11: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, oe: 0, pk: 0, l1: 0, om: 0.10 }, 12: { v2: 0, ap: 0, ct: 0, p6: 0, dc: 0, r6: 0, rb: 0, pu: 1 }, 13: { v2: 0, ap: 0, ct: 0, p6: 0, r6: 0.8, rb: 0.5 }, 14: { v2: 0, ap: 0, ct: 0 }, 15: { v2: 0, ap: 0, ct: 1, cg: 0, cp: 0 }, 16: { v2: 0, ap: 0, ct: 1, cp: 0 }, 17: { v2: 0, ap: 0, ct: 1 }, 18: { v2: 0, ap: 0 }, 19: { v2: 0 }, 20: { v2: 1 }, 20.1: { v2: 2 } }, VERSAO = 21.3; for (const k in ANTES) ANTES[k].v3 = 0;
  try { if (NODE && process.env.MESTRE_TILT) Object.assign(TILT, JSON.parse(process.env.MESTRE_TILT)); } catch (e) { }
  /* ---------- risco pelo placar ----------
   * WM[a][b] = chance de ganhar a PARTIDA com o placar a (meu) x b (dele), entre jogadores iguais
   * (calculada por ml/equidade.js). Um truco no 0x0 e um truco no 9x9 custam o mesmo em pontos, mas
   * não em chance de partida: no 9x9, pagar e perder é perder o jogo. Toda aposta é pesada por WM. */
  const WM = [[0.5,0.452,0.402,0.352,0.301,0.25,0.201,0.155,0.111,0.075,0.044,0.014],[0.548,0.5,0.449,0.397,0.344,0.289,0.236,0.185,0.135,0.092,0.056,0.02],[0.598,0.551,0.5,0.447,0.392,0.334,0.277,0.221,0.164,0.114,0.072,0.027],[0.648,0.603,0.553,0.5,0.444,0.383,0.323,0.262,0.199,0.142,0.093,0.038],[0.699,0.656,0.608,0.556,0.5,0.438,0.374,0.309,0.239,0.173,0.118,0.052],[0.75,0.711,0.666,0.617,0.562,0.5,0.435,0.367,0.29,0.215,0.153,0.074],[0.799,0.764,0.723,0.677,0.626,0.565,0.5,0.432,0.35,0.267,0.198,0.102],[0.845,0.815,0.779,0.738,0.691,0.633,0.568,0.5,0.414,0.321,0.247,0.14],[0.889,0.865,0.836,0.801,0.761,0.71,0.65,0.586,0.5,0.4,0.322,0.199],[0.925,0.908,0.886,0.858,0.827,0.785,0.733,0.679,0.6,0.5,0.426,0.288],[0.956,0.944,0.928,0.907,0.882,0.847,0.802,0.753,0.678,0.574,0.5,0.363],[0.986,0.98,0.973,0.962,0.948,0.926,0.898,0.86,0.801,0.712,0.637,0.5]];
  const wq = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : WM[a][b];
  /* chance mínima de ganhar a mão para valer a pena PAGAR um pedido (V = valor atual, L = valor pedido) */
  function payNeed(view, V, L) {
    const lin = (L - V) / (2 * L);
    if (!TILT.eq || view.target !== 12) return { need: lin, lin };
    const a = view.score[view.me], b = view.score[1 - view.me];
    const den = wq(a + L, b) - wq(a, b + L);
    return { need: den > 1e-6 ? (wq(a, b + V) - wq(a, b + L)) / den : 0, lin };
  }
  /* Blefe com a mão perdida e a carta DELE à mostra. q = fração das cartas que eu poderia ter e que ganhariam
   * da carta dele. Para ele ficar indiferente entre pagar e correr, blefo na proporção q/(1-q) * need/(1-need),
   * onde need é a chance mínima que ELE precisa para pagar (pela conta do placar). Carta baixa dele na mesa
   * (4, 5...) => q alto => blefo quase sempre; carta alta => quase nunca. */
  function alvoBlefe(view, os, V, L) {
    const me = view.me, opp = 1 - me, known = new Set([view.vira.id]);
    view.hand.forEach(c => known.add(c.id));
    view.rounds.forEach(rd => rd.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    let w = 0, n = 0;
    for (const c of makeDeck()) {
      if (known.has(c.id)) continue;
      const x = s14(c, view.manilha), z = resolveResults(view.results.concat([x > os ? me : os > x ? opp : 't']));
      n++; if (z.winner === me) w++;
    }
    const q = n ? w / n : 0;
    if (q >= 1) return 1;
    let need = (L - V) / (2 * L);
    if (TILT.eq && view.target === 12) {
      const a = view.score[opp], b = view.score[me], den = wq(a + L, b) - wq(a, b + L); // do ponto de vista dele
      if (den > 1e-6) need = Math.max(0, Math.min(0.95, (wq(a, b + V) - wq(a, b + L)) / den));
    }
    return Math.min(1, q / (1 - q) * need / (1 - need));
  }
  /* ---------- memória entre partidas ----------
   * O que o Mestre OBSERVOU de um jogador (nunca cartas que ele não viu) vira um perfil de 10 contadores, guardado
   * por apelido. Na partida seguinte ele já começa com essa leitura, em vez de recomeçar do zero. O perfil entra
   * com peso limitado (TILT.mp observações), para que a partida atual continue mandando se o jogador mudar de estilo. */
  const CONT = ['R', 'A', 'Rf', 'Af', 'hands', 'oppRaises', 'pubW', 'pubL', 'bF', 'bC'];
  let PRIOR = null, ULT = null;
  function newMem(prior) {
    const m = { pubW: 0, pubL: 0, pubCall: null, R: 0, A: 0, Rf: 0, Af: 0, hands: 0, oppRaises: 0, hand: -1, seenRaise: 0, myRaise: null, myBluff: false, myAhead: false, bF: 0, bC: 0, base: null };
    const p = prior === undefined ? PRIOR : prior;
    if (p && TILT.mp) {
      const par = (a, b, cap) => { const x = +p[a] || 0, y = +p[b] || 0, t = x + y, k = t > cap ? cap / t : 1; m[a] = x * k; m[b] = y * k; };
      par('R', 'A', TILT.mp); par('Rf', 'Af', TILT.mp * 0.6); par('pubW', 'pubL', TILT.mp * 0.6); par('bF', 'bC', TILT.mp * 0.6);
      const h = +p.hands || 0, k = h > TILT.mp * 2.4 ? TILT.mp * 2.4 / h : 1; m.hands = h * k; m.oppRaises = (+p.oppRaises || 0) * k;
      m.base = {}; for (const c of CONT) m.base[c] = m[c];
    }
    return m;
  }
  const contadores = mem => { const o = {}; for (const c of CONT) o[c] = Math.max(0, mem[c] - (mem.base ? mem.base[c] : 0)); return o; }; // só o que foi visto NESTA partida
  function juntar(perfil, delta, guarda) { // partidas antigas pesam um pouco menos a cada partida nova
    const o = { n: ((perfil && perfil.n) || 0) + 1 }, g = guarda == null ? 0.9 : guarda;
    for (const c of CONT) o[c] = +(((perfil && +perfil[c]) || 0) * g + (+delta[c] || 0)).toFixed(3);
    return o;
  }
  /* chance de ele correr de um pedido meu; quando estou 3+ pontos na frente uso o que vi nessa situação (quem
   * está atrás costuma pagar mais), puxado para a taxa geral enquanto há poucos casos */
  function fCorre(mem, view) {
    const f = (mem.R + TILT.pf * TILT.w) / (mem.R + mem.A + TILT.w);
    if (TILT.ma && view.score[view.me] - view.score[1 - view.me] >= 3 && mem.Rf + mem.Af >= 2) return (mem.Rf + f * TILT.ma) / (mem.Rf + mem.Af + TILT.ma);
    return f;
  }
  function observe(view, mem) {
    if (mem.pubCall) { // paguei um pedido com a minha carta já na mesa: ele estava blefando?
      if (view.handNo !== mem.pubCall.hand) { if (view.score[view.me] > mem.pubCall.score) mem.pubW++; else mem.pubL++; }
      mem.pubCall = null;
    }
    if (mem.myRaise != null) {
      const correu = view.handNo !== mem.myRaise || view.phase === 'reveal';
      if (correu) mem.R++; else mem.A++;
      if (mem.myAhead) { if (correu) mem.Rf++; else mem.Af++; }
      if (mem.myBluff) { if (correu) mem.bF++; else mem.bC++; mem.myBluff = false; } // blefe de mão perdida: colou?
      mem.myRaise = null;
    }
    if (view.handNo !== mem.hand) { mem.hand = view.handNo; mem.seenRaise = 0; if (view.kind === 'normal') mem.hands++; }
    if (view.phase === 'response' && view.pending && view.pending.level !== mem.seenRaise) { mem.seenRaise = view.pending.level; mem.oppRaises++; }
  }
  function decide(view, rng, mem) {
    if (!mem || !TILT.on) return decideCore(view, rng, null);
    observe(view, mem);
    if (TILT.v3) {                                                 // versão 21: calcula na hora com as cartas prováveis dele (mestre3.js)
      const V3 = NODE ? require('./mestre3.js') : root.TrucoMestre3, a3 = V3 && V3.decide(view, rng, mem);
      if (a3) { if (a3.type === 'raise' && view.phase === 'turn') { mem.myRaise = view.handNo; mem.myBluff = false; mem.myAhead = false; } return a3; }
    }
    let a = decideCore(view, rng, mem);
    if (TILT.v2) {                                                 // versões 20 (v2 = 1) e 20.1 (v2 = 2): estratégia treinada contra pessoas (mestre2.js); onde ela não sabe, vale o lance acima
      const V2 = NODE ? require('./mestre2.js') : root.TrucoMestre2;
      if (V2) { const b = V2.escolher(view, rng, a, mem); if (b !== a) { a = b; if (a.type === 'raise' && view.phase === 'turn' && certainty(view).lose) a.blefe = true; } }
    }
    if (a.type === 'raise' && view.phase === 'turn') { mem.myRaise = view.handNo; mem.myBluff = !!a.blefe; mem.myAhead = view.score[view.me] - view.score[1 - view.me] >= 3; }
    return a;
  }
  /* Refaz uma partida gravada e devolve o que o Mestre (no assento `seat`) observou do adversário nela. */
  function perfilDoRegistro(rec, seat) {
    const mem = newMem(null), opp = 1 - seat;
    E.replay(rec, (g, p, a) => {
      if (p !== seat) return;
      const v = g.viewFor(p);
      if (v.phase !== 'turn' && v.phase !== 'response') return;
      observe(v, mem);
      const c = certainty(v), cur = v.rounds[v.roundIdx];
      if (v.phase === 'turn' && a.type === 'raise') {
        const o = cur.plays[opp];
        mem.myRaise = v.handNo; mem.myBluff = !!(c.lose && o && !o.cov); mem.myAhead = v.score[seat] - v.score[opp] >= 3;
      } else if (v.phase === 'response' && a.type === 'accept' && !c.win && !c.lose) {
        const m = cur.plays[seat];
        if (m && !m.cov && (!v.hand.length || (resolveResults(v.results.concat([seat])).done && resolveResults(v.results.concat([opp])).done))) mem.pubCall = { hand: v.handNo, score: v.score[seat] };
      }
    });
    return contadores(mem);
  }
  /* 1ª vaza com a carta dele na mesa: chance de ganhar a MÃO (só cartas, sem aposta) para cada carta minha, contando
   * todas as duplas de cartas que ele ainda pode ter. Quem abre a 2ª vaza escolhe sem ver a mão do outro (eu: a melhor
   * carta na média; ele: a melhor contra a minha mão, que é o pior caso para mim). Ganhar a 1ª vale o desempate. */
  function vaza1(view, en, os) {
    const me = view.me, opp = 1 - me, known = new Set([view.vira.id]);
    view.hand.forEach(c => known.add(c.id));
    view.rounds.forEach(rd => rd.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    const cnt = {}; for (const c of makeDeck()) if (!known.has(c.id)) { const z = s14(c, view.manilha); cnt[z] = (cnt[z] || 0) + 1; }
    const U = Object.keys(cnt).map(Number);                        // forças possíveis, com quantas cartas de cada
    const fim = res => { const z = resolveResults(res); return !z.done ? -1 : z.winner === me ? 1 : z.winner === opp ? 0 : 0.5; };
    const w = (a, b) => a > b ? me : b > a ? opp : 't';
    // 3ª vaza: uma carta de cada
    const v3 = (res, m, o) => fim(res.concat([w(m, o)]));
    // 2ª vaza comigo respondendo à carta o1 dele (resta o2): escolho a melhor
    const resp = (res, my, o1, o2) => { let b = 0; for (let i = 0; i < 2; i++) { const r2 = res.concat([w(my[i], o1)]), f = fim(r2), x = f >= 0 ? f : v3(r2, my[1 - i], o2); if (x > b) b = x; } return b; };
    // 2ª vaza comigo abrindo com my[i]: ele responde com a que for pior para mim
    const abre = (res, my, i, o) => { let b = 1; for (let j = 0; j < 2; j++) { const r2 = res.concat([w(my[i], o[j])]), f = fim(r2), x = f >= 0 ? f : v3(r2, my[1 - i], o[1 - j]); if (x < b) b = x; } return b; };
    return en.hand.map((h, k) => {
      const my = en.hand.filter((_, j) => j !== k).map(x => x.s), r1 = w(h.s, os), res = [r1];
      let n = 0, a0 = 0, a1 = 0, t = 0;
      for (let x = 0; x < U.length; x++) for (let y = x; y < U.length; y++) {
        const q = x === y ? cnt[U[x]] * (cnt[U[x]] - 1) / 2 : cnt[U[x]] * cnt[U[y]]; if (!q) continue;
        const o = [U[x], U[y]]; n += q;
        if (r1 === me) { a0 += q * abre(res, my, 0, o); a1 += q * abre(res, my, 1, o); }
        else t += q * Math.min(resp(res, my, o[0], o[1]), resp(res, my, o[1], o[0]));
      }
      return n ? (r1 === me ? Math.max(a0, a1) : t) / n : 0;
    });
  }

  /* ---------- conta de cartas (candidato, 18/12/2026) ----------
   * Chance de ganhar a mão só nas cartas: todas as mãos que o adversário ainda pode ter, os dois lados jogando o melhor
   * de cartas abertas. Medida em 3.000 mãos de onze simuladas: acerta dos dois lados da mesa; o estimador antigo
   * (quem abre joga a maior) dá ~8 pontos a menos quando o Mestre abre e ~7 a mais quando o adversário abre. */
  const BIN = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]];
  function conta(view) {
    const me = view.me, mr = view.manilha, known = new Set([view.vira.id]);
    view.hand.forEach(c => known.add(c.id));
    view.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    const cnt = {}; for (const c of makeDeck()) if (!known.has(c.id)) { const z = s14(c, mr); cnt[z] = (cnt[z] || 0) + 1; }
    const U = Object.keys(cnt).map(Number).sort((a, b) => a - b);
    const cur = view.rounds[view.roundIdx], ps = pl => !pl ? null : pl.cov ? -1 : s14(pl.c, mr);
    const res0 = view.results.map(x => x === 't' ? 't' : x === me ? 0 : 1), lead0 = cur.leader === me ? 0 : 1, cm0 = ps(cur.plays[me]), co0 = ps(cur.plays[1 - me]);
    const ord = view.hand.map((c, i) => ({ x: s14(c, mr), i })).sort((a, b) => a.x - b.x), my0 = ord.map(o => o.x), k = view.oppCount;
    const fim = res => { const z = resolveResults(res); return !z.done ? -1 : z.winner === 0 ? 1 : z.winner === 1 ? 0 : 0.5; };
    const w = (a, b) => a > b ? 0 : b > a ? 1 : 't';
    const mm = (my, op, res, lead, cm, co) => {
      if (cm !== null && co !== null) {
        const r = w(cm, co), res2 = res.concat([r]), f = fim(res2);
        if (f >= 0) return f;
        if (!my.length || !op.length) return 0.5;
        return mm(my, op, res2, r === 't' ? lead : r, null, null);
      }
      if ((lead === 0 && cm === null) || (lead === 1 && co !== null)) { let b = -1; for (let i = 0; i < my.length; i++) { if (i && my[i] === my[i - 1]) continue; const v = mm(my.filter((_, j) => j !== i), op, res, lead, my[i], co); if (v > b) b = v; } return b; }
      let b = 2; for (let i = 0; i < op.length; i++) { if (i && op[i] === op[i - 1]) continue; const v = mm(my, op.filter((_, j) => j !== i), res, lead, cm, op[i]); if (v < b) b = v; } return b;
    };
    const minhaVez = cm0 === null && (lead0 === 0 || co0 !== null) && my0.length > 0;
    let n = 0, tot = 0; const por = my0.map(() => 0), c = [];
    const rec = (ui, d, q) => {
      if (d === k) { const op = c.slice(0, k); n += q;
        if (minhaVez) { let b = -1; for (let i = 0; i < my0.length; i++) { const v = mm(my0.filter((_, j) => j !== i), op, res0, lead0, my0[i], co0); por[i] += q * v; if (v > b) b = v; } tot += q * b; }
        else tot += q * mm(my0, op, res0, lead0, cm0, co0);
        return; }
      if (ui >= U.length) return;
      for (let m = Math.min(cnt[U[ui]], k - d); m >= 0; m--) { for (let j = 0; j < m; j++) c[d + j] = U[ui]; rec(ui + 1, d + m, q * BIN[cnt[U[ui]]][m]); }
    };
    rec(0, 0, 1);
    return { p: n ? tot / n : 0, porCarta: minhaVez ? ord.map((o, i) => ({ i: o.i, p: por[i] / n })) : null };
  }
  const estW = (view, rng) => TILT.pe ? (view._ct !== undefined ? view._ct : (view._ct = conta(view).p)) : B.estimate(view, rng, 120).win;
  /* Versão 19: situação completa da decisão, em números, para os modelos aprendidos nas mesas reais (ml/aprender-pedidos.js).
   * Treino e jogo usam esta mesma função. ms = o que já vi do adversário NESTA partida, antes da decisão. */
  const NOMES_SIT = ['base', 'chance', 'vaza2', 'vaza3', 'minhaNaMesa', 'deleNaMesa', 'forcaDele', 'forcaMinha', 'ganhei1', 'perdi1', 'meuPlacar', 'placarDele', 'elePede', 'eleCorre', 'chance*minha', 'chance*vaza3', 'minha*vaza3', 'chance*elePede', 'forcaDele*chance', 'cartasNaMao', 'frente', 'aposta', 'chance*aposta'];
  function situacao(view, ms) {
    let p; try { p = conta(view).p; } catch (e) { return null; }
    if (!(p >= 0)) return null;
    const me = view.me, opp = 1 - me, ri = view.roundIdx, pl = (view.rounds[ri] && view.rounds[ri].plays) || [], m = ms || {};
    const mine = pl[me] && !pl[me].cov ? 1 : 0, his = pl[opp] && !pl[opp].cov && !pl[me] ? 1 : 0;
    const hs = his ? s14(pl[opp].c, view.manilha) / 13 : 0, mi = mine ? s14(pl[me].c, view.manilha) / 13 : 0;
    const r0 = view.results[0], v3 = ri === 2 ? 1 : 0;
    const q = Math.min(1.5, ((m.oppRaises || 0) + 0.48 * 3) / ((m.hands || 0) + 3)), fr = ((m.R || 0) + 1) / ((m.R || 0) + (m.A || 0) + 2);
    const a = view.score[me] / 12, b = view.score[opp] / 12, ap = (view.phase === 'response' && view.pending ? view.pending.level : view.value) / 12;
    return [1, p, ri === 1 ? 1 : 0, v3, mine, his, hs, mi, r0 === me ? 1 : 0, r0 === opp ? 1 : 0, a, b, q, fr, p * mine, p * v3, mine * v3, p * q, hs * p, view.hand.length / 3, Math.max(-1, Math.min(1, (a - b) * 2)), ap, p * ap];
  }
  let ULTS = null;
  /* Números aprendidos nas mesas reais por ml/aprender-pedidos.js (um peso por item de NOMES_SIT). Só valem com ap 1 (versão 19). */
  const PED = /*PEDIDOS*/{"PAGAR":[-1.0043,0.9537,0.0747,0.0579,-0.4486,0.0823,0.0701,0.1536,-0.4138,-0.0014,0.1146,-0.0053,0.2085,-0.062,-0.1976,0.1618,-0.4256,0.7921,0.1872,0.0858,0.4769,0.1789,0.6199],"PEDE6":[-1.4098,2.6455,0.2867,-0.0975,0,-0.2728,0.1834,0,0.0655,-0.1922,0.3947,-0.2642,-0.7889,-0.0632,0,0.4269,0,0.7741,0.7864,-0.0444,0.6216,0.0215,-0.0262],"SEM6":[-0.861,1.256,0.0352,0.1355,0,0.1184,-0.2443,0,-0.0167,0.1058,-0.1318,0.0375,0.0519,-0.1618,0,-0.2606,0,0.6281,-0.0569,-0.1089,0.1833,-0.1758,0.1],"_mesas":684}/*FIM-PEDIDOS*/;
  const somaP = (w, x) => { let t = 0; for (let i = 0; i < w.length; i++) t += w[i] * x[i]; return t; };
  const logi = (w, x) => 1 / (1 + Math.exp(-somaP(w, x)));
  const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - q : q; };
  /* Pagar um aumento para 6 ou mais: chance aprendida de ganhar a mão pagando, nesta situação inteira, contra a chance
   * mínima que o placar pede. Devolve por quanto multiplicar a vontade de pagar da tabela (1 = não mexe; vai a 0 quando
   * o histórico diz, com folga, que pagar perde). No truco (3) o histórico não mostrou ganho em mexer: fica a tabela. */
  function pesoPagar(view) {
    if (!TILT.ap || !PED || view.pending.level < 6 || view.kind !== 'normal' || view.target !== 12) return 1;
    const x = situacao(view, ULTS && ULTS.ms); if (!x) return 1;
    const a = view.score[view.me], b = view.score[1 - view.me], L = view.pending.level, ganha = wq(a + L, b), perde = wq(a, b + L);
    if (ganha - perde < 1e-6) return 1;
    const precisa = (wq(a, b + view.value) - perde) / (ganha - perde);
    return Math.min(1, 2 * phi((logi(PED.PAGAR, x) - precisa) / TILT.ap));
  }
  /* Aumentar para 6 ou mais na minha vez: resultado médio aprendido, em apostas, aumentando agora (PEDE6) contra não
   * aumentando (SEM6), nesta mesma situação. Devolve o multiplicador da vontade de aumentar da tabela: 1 no empate,
   * perto de 0 onde o histórico diz que aumentar perde (quem pediu truco quase nunca corre do 6), até 2 onde rende.
   * No truco (vale 1) o histórico não separou blefe que rende de blefe que não rende: fica a tabela. */
  function pesoBlefe(view) {
    if (!TILT.ap || !PED || view.value < 3 || view.kind !== 'normal' || view.target !== 12) return 1;
    const x = situacao(view, ULTS && ULTS.ms); if (!x) return 1;
    return 2 * phi((somaP(PED.PEDE6, x) - somaP(PED.SEM6, x)) / (TILT.ap * 5));
  }
  const fotoMem = mem => mem ? { hands: mem.hands, oppRaises: mem.oppRaises, R: mem.R, A: mem.A } : null;
  function decideCore(view, rng, mem) {
    ensureTable();
    ULTS = { view, ms: fotoMem(mem) };
    const has = t => view.legal.some(x => x.type === t);
    const me = view.me, opp = 1 - me;
    if (view.phase === 'reveal') return { type: 'hide' };          // não dá informação de graça
    if (view.phase === 'onze') {
      // Jogar: ganhando fecha a partida; perdendo dá 3. Correr dá 1. Limiares pela conta da partida.
      const p = TILT.oe ? conta(view).p : B.estimate(view, rng, 400).win, s = view.score[opp];
      const lose = wq(11, s + 3), th = (TILT.eq && view.target === 12) ? (wq(11, s + 1) - lose) / (1 - lose) : (s >= 10 ? 0.50 : s === 9 ? 0.62 : 0.45);
      return { type: p >= th + TILT.om ? 'go' : 'fold' };             // om: folga pedida além da conta (mãos reais jogadas com 50-70% ganharam metade)
    }
    if (TILT.ct && CT) {                                           // versão 15: decide por conta, sem tabela e sem sorteio
      stats.conta = (stats.conta || 0) + 1;
      const c = certainty(view), canR = has('raise');             // o que dá para provar vem antes de qualquer conta
      if (view.phase === 'response') { if (c.win) return { type: canR ? 'raise' : 'accept' }; if (c.lose) return { type: view.score[opp] + view.value >= view.target ? 'accept' : 'run' }; }
      else if (c.win) { if (canR) return { type: 'raise' }; if (c.card >= 0) return { type: 'play', index: c.card }; }
      return CT.decide(view, mem, { wq, nextLevel: E.nextLevel, cg: TILT.cg, cp: TILT.cp });
    }
    const cert = certainty(view);
    const fallback = () => {
      stats.reserva++;
      const a = B.decideWith(view, RESERVA, rng);
      return a.type === 'fold' ? view.legal[0] : a;
    };
    const fallbackCard = () => { const a = B.decideWith(Object.assign({}, view, { canRaise: false, legal: view.legal.filter(x => x.type === 'play') }), RESERVA, rng); return a.type === 'play' ? a : view.legal[0]; };
    if (view.phase === 'response') {
      const canR = has('raise');
      const runLosesMatch = view.score[opp] + view.value >= view.target;
      if (cert.win) { stats.certeza++; return { type: canR ? 'raise' : 'accept' }; }
      if (cert.lose) {
        stats.certeza++;
        const oT = view.rounds[view.roundIdx].plays[opp];
        if (TILT.br && canR && !runLosesMatch && oT && !oT.cov && view.pending.level < 12) {
          const L1 = view.pending.level, alvo = alvoBlefe(view, s14(oT.c, view.manilha), L1, E.nextLevel(L1)) * TILT.br;
          if (rng() < alvo) return { type: 'raise' };
        }
        return { type: runLosesMatch ? 'accept' : 'run' };
      }
      // Minha última carta já está na mesa: o adversário SABE se ganha. Ele pede com todas as cartas que
      // ganham e blefa com parte das que perdem (taxa beta, ajustada pelo que já vi dele nesta partida).
      const mineT = view.rounds[view.roundIdx].plays[me];
      const decisiva = () => resolveResults(view.results.concat([me])).done && resolveResults(view.results.concat([opp])).done;
      if (mineT && !mineT.cov && (!view.hand.length || (TILT.dv && decisiva()))) { // minha carta na mesa decide a mão
        const mr = view.manilha, ms = s14(mineT.c, mr), known = new Set([view.vira.id]);
        view.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
        let w = 0, n = 0;
        for (const c of makeDeck()) {
          if (known.has(c.id)) continue;
          const x = s14(c, mr), z = resolveResults(view.results.concat([ms > x ? me : x > ms ? opp : 't']));
          n++; if (z.winner === me) w++; else if (!z.done) w += 0.5;
        }
        const pw = n ? w / n : 0;
        const beta = Math.max(0.05, Math.min(1, TILT.beta0 + (mem ? 0.2 * mem.pubW - 0.1 * mem.pubL : 0)));
        const post = pw * beta / (pw * beta + (1 - pw) || 1);        // chance de ser blefe, dado que ele pediu
        const need = payNeed(view, view.value, view.pending.level).need; // conta da aposta, pelo placar
        stats.certeza++;
        const pagar = () => { if (mem) mem.pubCall = { hand: view.handNo, score: view.score[me] }; return { type: 'accept' }; };
        if (runLosesMatch) return pagar();
        if (TILT.pk && TILT.pu && view.pending.level === 3 && pw >= Math.max(TILT.pk, need * TILT.pq)) return pagar(); // pk com a minha carta na mesa: só na v12 (pu). Nas 206 partidas da v12 só 18% desses pedidos eram blefe
        if (!TILT.pm) return post > need ? pagar() : { type: 'run' };
        // Regra mista: correr sempre que a conta não fecha deixa qualquer blefe dar lucro. Pago numa frequência
        // em torno da que tira o lucro do blefe (2V/(L+V)), mais com carta forte na mesa, menos com fraca,
        // e corrigida pelo que já vi dele nesta partida (quantos dos pedidos que paguei eram blefe).
        const V = view.value, L = view.pending.level, q = 1 - pw;
        const bEq = q >= 1 ? 1 : Math.min(1, q / (1 - q) * need / (1 - need));     // blefe "de equilíbrio" dele
        const visto = mem ? ((mem.pubW + 1) / (mem.pubW + mem.pubL + 3)) * 3 : 1;   // 1 = blefa o esperado
        const qf = (TILT.qd && mem && mem.hands >= 3) ? Math.pow(Math.max(1, ((mem.oppRaises + TILT.rho0 * TILT.w2) / (mem.hands + TILT.w2)) / TILT.rho0), TILT.qd) : 1; // pede toda hora = mais blefe no meio
        const b2 = Math.max(0.02, Math.min(1, (TILT.pl * bEq + (1 - TILT.pl) * TILT.beta0) * visto * qf));
        const post2 = pw * b2 / (pw * b2 + (1 - pw) || 1);
        const pa = Math.max(0, Math.min(1, 2 * V / (L + V) * Math.pow(post2 / Math.max(need, 0.05), TILT.pg)));
        return rng() < pa * pesoPagar(view) ? pagar() : { type: 'run' };
      }
      const pr = consulta(encode(view));
      if (!pr) { const a = fallback(); return (a.type === 'run' && runLosesMatch) ? { type: 'accept' } : a; }
      stats.tabela++;
      let prr = pr;
      if (mem && mem.hands >= 3) { // ele pede pouco ou muito?
        const q = ((mem.oppRaises + TILT.rho0 * TILT.w2) / (mem.hands + TILT.w2)) / TILT.rho0;
        if (q < TILT.qLo || q > TILT.qHi) {
          const p = estW(view, rng);
          prr = [pr[0], pr[1], pr[2], pr[3], pr[4]];
          if (q < TILT.qLo && p < TILT.pT) { const m = Math.min(1, (TILT.qLo - q) / TILT.qLo * TILT.k4) * prr[0]; prr[0] -= m; prr[1] += m; }
          else if (q > TILT.qHi && p > 0.30) { const m = Math.min(1, (q - TILT.qHi) * TILT.k5) * prr[1]; prr[1] -= m; prr[0] += m; }
        }
      }
      // placar: pagar fica mais caro (ou mais barato) do que a conta de pontos diz?
      const pn = payNeed(view, view.value, view.pending.level), dq = pn.need - pn.lin;
      if (Math.abs(dq) > 0.03) {
        const p = estW(view, rng);
        prr = [prr[0], prr[1], prr[2], prr[3], prr[4]];
        if (dq > 0 && p < pn.need + 0.15) { const acc = prr[0] + prr[4], k = Math.min(1, TILT.lam * dq); prr[1] += acc * k; prr[0] *= 1 - k; prr[4] *= 1 - k; }
        else if (dq < 0 && p > pn.need) { const mv = Math.min(1, TILT.lam * -dq) * prr[1]; prr[1] -= mv; prr[0] += mv; }
      }
      // piso de bom senso: sem chance nem contra cartas ao acaso, pagar é só dar pontos (a tabela erra em situações raras)
      if (TILT.sf && !runLosesMatch && prr[0] > 0) {
        const p = estW(view, rng);
        if (p < pn.need * TILT.sf) { prr = [0, prr[1] + prr[0], prr[2], prr[3], prr[4]]; }
      }
      // truco de quem NÃO pede toda hora costuma ser de verdade (mesas até 17/12/2026: 14 pagamentos com menos de 50% de chance, 13 perdidos)
      if (TILT.sp && !runLosesMatch && prr[0] > 0) {
        const qv = mem && mem.hands >= 3 ? ((mem.oppRaises + TILT.rho0 * TILT.w2) / (mem.hands + TILT.w2)) / TILT.rho0 : 1;
        if (qv <= TILT.qHi && estW(view, rng) < pn.need * TILT.sp) { prr = [0, prr[1] + prr[0], prr[2], prr[3], prr[4]]; }
      }
      // candidato pk: truco com a conta de cartas boa não se corre (mesas reais: pagando com 65%+ o Mestre ganhou 59%; com 50-65%, 38%)
      if (TILT.pk && view.pending.level === 3 && !runLosesMatch && prr[1] > 0) {
        const c = conta(view).p;
        if (c >= Math.max(TILT.pk, pn.need * TILT.pq)) prr = [prr[0] + prr[1], 0, prr[2], prr[3], prr[4]];
      }
      // p6: aumento para 6 ou mais com a conta de cartas em 80%+ não se corre (mesas reais v12+v13: pagando assim ganhou 33 de 48; caso do copas corrido em 21/12/2026)
      if (TILT.p6 && view.pending.level >= 6 && !runLosesMatch && prr[1] > 0 && conta(view).p >= TILT.p6) prr = [prr[0] + prr[1], 0, prr[2], prr[3], prr[4]];
      if (TILT.ap && !runLosesMatch && prr[0] + prr[4] > 0) { const k = pesoPagar(view); if (k < 1) prr = [prr[0] * k, prr[1] + (prr[0] + prr[4]) * (1 - k), prr[2], prr[3], prr[4] * k]; }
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
    const en = encode(view); let pr = consulta(en);
    if (!pr) return fallback();
    stats.tabela++;
    const legal = [0, 0, 0, view.canCover ? 1 : 0, canR ? 1 : 0];
    en.hand.forEach((x, k) => { if (k === 0 || x.s !== en.hand[k - 1].s) legal[k] = 1; });
    // jogadas dominadas ficam de fora: perdendo a vaza, só a menor carta; coberta só para descartar o que já perde
    const opl = view.rounds[view.roundIdx].plays[opp];
    const os = !opl ? -2 : opl.cov ? -1 : s14(opl.c, view.manilha);
    if (os !== -2) for (let k = 1; k < en.hand.length; k++) if (en.hand[k].s < os) legal[k] = 0;
    if (os === -2 || en.hand[0].s >= os) legal[3] = 0;
    // 1ª vaza: se dá para ganhar e o resto da mão é fraco, entregar a primeira nunca compensa
    if (TILT.fv && !TILT.c1 && os >= 0 && view.roundIdx === 0 && en.hand.length === 3 && en.hand[2].s > os && en.hand[1].s < TILT.fv)
      for (let k = 0; k < 3; k++) if (en.hand[k].s <= os) legal[k] = 0;
    // candidato g1: 1ª vaza respondendo, podendo ganhar: não entrega a primeira (o peso vai para a menor carta que ganha)
    if (TILT.g1 && os >= 0 && view.roundIdx === 0 && en.hand.length === 3 && en.hand[2].s > os) {
      const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; let mov = 0, kw = -1;
      for (let k = 0; k < 3; k++) { if (en.hand[k].s <= os) { if (legal[k]) { mov += p2[k]; p2[k] = 0; legal[k] = 0; } } else if (kw < 0) kw = k; }
      for (let k = kw + 1; k < 3; k++) if (!legal[k] && en.hand[k].s > os && (k === 0 || en.hand[k].s !== en.hand[k - 1].s)) legal[k] = 1;
      legal[kw] = 1; p2[kw] += mov; pr = p2;
    }
    // candidato l1: abrindo a 1ª vaza em mão normal, fica de fora a carta que a conta de cartas põe l1 abaixo da melhor
    if (TILT.l1 && os === -2 && view.roundIdx === 0 && en.hand.length === 3 && view.kind === 'normal') {
      const pc = conta(view).porCarta, val = k => { const c = pc.find(x => x.i === en.hand[k].i); return c ? c.p : 0; };
      let bk = -1; for (let k = 0; k < 3; k++) if (legal[k] && (bk < 0 || val(k) > val(bk))) bk = k;
      if (bk >= 0) { const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; let mov = 0;
        for (let k = 0; k < 3; k++) if (legal[k] && val(k) < val(bk) - TILT.l1) { legal[k] = 0; mov += p2[k]; p2[k] = 0; }
        p2[bk] += mov; pr = p2; }
    }
    // 1ª vaza, respondendo: fica de fora a carta que deixa a mão claramente pior na conta exata das cartas
    // candidato c1: 1ª vaza respondendo em mão normal: vale a conta de cartas (no lugar de fv e v1). Fica de fora a carta c1 abaixo da melhor.
    if (TILT.c1 && os >= 0 && view.roundIdx === 0 && en.hand.length === 3 && view.kind === 'normal') {
      const pc = conta(view).porCarta, val = k => { const c = pc.find(x => x.i === en.hand[k].i); return c ? c.p : 0; };
      let bk = 0; for (let k = 1; k < 3; k++) if (val(k) > val(bk)) bk = k;
      const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; let mov = 0;
      for (let k = 0; k < 3; k++) if (k !== bk && legal[k] && val(k) < val(bk) - TILT.c1) { legal[k] = 0; mov += p2[k]; p2[k] = 0; }
      if (!legal[bk]) { let j = bk; while (j > 0 && en.hand[j - 1].s === en.hand[bk].s) j--; bk = j; legal[bk] = 1; }
      p2[bk] += mov; pr = p2;
    }
    if (TILT.v1 && !(TILT.c1 && view.kind === 'normal') && os >= 0 && view.roundIdx === 0 && en.hand.length === 3) {
      const pv = vaza1(view, en, os), best = Math.max(pv[0], pv[1], pv[2]);
      const mg = TILT.v0 && view.kind !== 'normal' ? 1e-9 : TILT.v1;   // mão sem aposta (onze, ferro): não existe armadilha, só a melhor carta
      let mov = 0, bk = -1; const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]];
      for (let k = 0; k < 3; k++) { if (legal[k] && pv[k] < best - mg) { legal[k] = 0; mov += p2[k]; p2[k] = 0; } if (legal[k] && (bk < 0 || pv[k] > pv[bk])) bk = k; }
      if (bk >= 0 && mov > 0) { p2[bk] += mov; pr = p2; }                 // o peso da carta retirada vai para a melhor que ficou
    }
    // 2ª vaza, respondendo, com as duas cartas ganhando da dele: ganha com a menor e guarda a maior para a 3ª (17/12/2026)
    // dc: vale também quando a carta dele está coberta (qualquer carta ganha de coberta) (19/12/2026)
    if (TILT.d2 && (os >= 0 || (TILT.dc && os === -1)) && en.hand.length === 2 && en.hand[0].s > os && en.hand[1].s > en.hand[0].s && legal[1]) {
      const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; p2[0] += p2[1]; p2[1] = 0; legal[1] = 0; pr = p2;
    }
    // 1ª vaza empatou e eu abro a 2ª: quem fizer a maior leva a mão, então só a carta mais forte (18/12/2026)
    if (TILT.e2 && os === -2 && view.roundIdx === 1 && view.results[0] === 't' && en.hand.length === 2 && en.hand[1].s > en.hand[0].s && legal[1]) {
      const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; p2[1] += p2[0] + p2[3]; p2[0] = 0; p2[3] = 0; legal[0] = 0; legal[3] = 0; pr = p2;
    }
    // respondendo: se uma carta ainda deixa a mão viva, fica de fora a que perde a mão na hora (18/12/2026)
    if (TILT.g2 && os >= 0 && en.hand.length >= 2) {
      const morre = k => { const x = en.hand[k].s, z = resolveResults(view.results.concat([x > os ? me : os > x ? opp : 't'])); return z.done && z.winner === opp; };
      let vivo = -1; for (let k = 0; k < en.hand.length; k++) if (legal[k] && !morre(k) && (vivo < 0 || en.hand[k].s < en.hand[vivo].s)) vivo = k;
      if (vivo >= 0) {
        const p2 = [pr[0], pr[1], pr[2], pr[3], pr[4]]; let mov = 0;
        for (let k = 0; k < en.hand.length; k++) if (legal[k] && morre(k)) { legal[k] = 0; mov += p2[k]; p2[k] = 0; }
        if (morre(0)) { mov += p2[3]; p2[3] = 0; legal[3] = 0; }
        p2[vivo] += mov; pr = p2;
      }
    }
    let prt = pr, blefePerdido = false;
    if (canR) {
      let tot = 0; for (let i = 0; i < NA; i++) if (legal[i]) tot += pr[i];
      const r = tot > 0 ? pr[4] / tot : 0;
      let r2 = r, pe = -1;
      const est = () => pe >= 0 ? pe : (pe = estW(view, rng));
      // leitura do adversário: ele paga quase tudo? então menos blefe e mais pedido com mão forte
      if (mem && view.value === 1 && (mem.R + mem.A) >= 1) {
        const f = fCorre(mem, view);
        if (TILT.fB > 0.4 && f < TILT.fB && !cert.lose && est() < 0.45) r2 = r2 * Math.pow(f / TILT.fB, TILT.k2); // paga bastante: menos pedido com mão fraca que ainda pode ganhar
        else if (f < 0.4) { if (est() < 0.45) r2 = r2 * Math.pow(f / 0.4, TILT.k2); else if (est() >= 0.6) r2 = r2 + (1 - r2) * TILT.k3 * (0.4 - f) / 0.4; }
      }
      // pedido com mão fraca que ainda pode ganhar: contra gente rendeu -1 ponto por pedido (66 pedidos até 18/12/2026, correram de 34)
      if (TILT.wb < 1 && r2 > 0 && !cert.lose && est() < TILT.wt) r2 *= TILT.wb;
      // placar: quanto ganho a mais se pedir e ganhar, contra quanto perco a mais se pedir e perder
      if (TILT.eq && view.target === 12 && r2 > 0) {
        const a = view.score[me], b = view.score[opp], V = view.value, L = E.nextLevel(V);
        const cost = wq(a, b + V) - wq(a, b + L);                    // perda extra se ele pagar e eu perder
        if (cost > 1e-6) {
          const rho = (wq(a + L, b) - wq(a + V, b)) / cost;            // 1 = igual à conta de pontos
          const fold = ((wq(a + V, b) - wq(a, b + V)) / cost) / (2 * V / (L - V)); // valor do blefe, 1 = igual
          if (rho < 0.8 || fold < 0.8 || fold > 1.25) {
            if (est() >= 0.5) { if (rho < 0.8) r2 *= Math.pow(rho, TILT.kap); }
            else if (est() < 0.4) r2 = Math.min(1, r2 * Math.pow(fold, TILT.kap));
          }
        }
      }
      // na frente por 3+ com mão fraca: o blefe arrisca o que já está garantido, e quem está atrás paga mais
      if (TILT.fa < 1 && r2 > 0 && view.score[me] - view.score[opp] >= 3 && !(cert.lose && os >= 0) && est() < 0.35) r2 *= TILT.fa;
      // blefe com a mão já perdida e a carta dele à mostra: ele sabe o que tem na mesa. O blefe só se paga
      // na proporção das cartas que realmente ganhariam dele (q) e do tamanho da aposta; carta alta na mesa
      // = quase nenhum blefe. E menos ainda contra quem vem pagando os meus pedidos.
      if (TILT.bc && cert.lose && os >= 0) {
        const V = view.value, L = E.nextLevel(V);
        let alvo = alvoBlefe(view, os, V, L) * TILT.bc;
        if (mem && (mem.R + mem.A) >= 1) { const f = fCorre(mem, view); if (f < 0.5) alvo *= Math.pow(f / 0.5, TILT.bk); }
        // tudo pesa junto: carta dele (alvo), leitura geral (acima), este blefe já colou ou foi pago nesta partida,
        // e o placar (quanto a partida piora se ele pagar, contra quanto melhora se ele correr)
        if (TILT.bl && mem && (mem.bF + mem.bC) >= 1) alvo *= Math.max(0.25, Math.min(1.3, ((mem.bF + 1) / (mem.bF + mem.bC + 2)) / 0.5));
        if (TILT.bs && TILT.eq && view.target === 12) {
          const a = view.score[me], b = view.score[opp], custo = wq(a, b + V) - wq(a, b + L), ganho = wq(a + V, b) - wq(a, b + V);
          if (custo > 1e-6) alvo *= Math.max(0.2, Math.min(1, Math.pow((ganho / custo) / (2 * V / (L - V)), TILT.bs)));
        }
        alvo = Math.min(alvo, TILT.bmax);                             // nunca vira regra fixa: sempre há dúvida
        blefePerdido = true;
        if (r2 > alvo) r2 = alvo;                                   // teto: carta alta dele na mesa
        else if (TILT.bf && r2 < alvo * TILT.bf) r2 = alvo * TILT.bf; // piso: carta baixa dele na mesa
      }
      // (vale também depois do piso de blefe acima) aumentar em cima do pedido DELE com a mão morta: quem pediu quase nunca corre do próprio pedido
      if (TILT.xb < 1 && r2 > 0 && view.lastRaiser === opp && est() < 0.15) r2 *= TILT.xb;
      // v13 (206 partidas reais da v12, conferido nas 407): gente que já pagou ou pediu não corre do aumento (0 corridas em 28 aumentos sem mão forte),
      // e corre pouco do truco pedido tarde com mão fraca (2ª vaza respondendo 36%, abrindo a 3ª 45%). Ficam os blefes que rendem:
      // respondendo a 1ª vaza (correm de 69%) e com a mão já perdida na última carta (62%).
      if (r2 > 0 && !cert.win) {
        const ctp = () => view._cp !== undefined ? view._cp : (view._cp = conta(view).p);
        if (TILT.r6 && view.value >= 3) { if (ctp() < TILT.r6) r2 = 0; }
        else if (TILT.rb && view.value === 1 && !cert.lose && view.roundIdx >= 1) {
          const c = ctp();
          if (view.roundIdx === 2 ? c < TILT.rb : os !== -2 ? c < TILT.rb : c < TILT.rl) r2 = 0;
        }
      }
      if (TILT.ap && r2 > 0 && !cert.win) r2 = Math.min(1, r2 * pesoBlefe(view));
      if (r2 !== r && tot > 0) {
        prt = [0, 0, 0, 0, 0];
        const rest = tot - pr[4];
        for (let i = 0; i < 4; i++) if (legal[i]) prt[i] = rest > 0 ? pr[i] / rest * (1 - r2) * 255 : 0;
        prt[4] = r2 * 255;
        if (rest <= 0 && r2 < 1) { if (rng() < r2) return blefePerdido ? { type: 'raise', blefe: true } : { type: 'raise' }; return fallbackCard(); }
      }
    }
    const a = pick(prt, legal, rng);
    if (a < 0) return fallback();
    if (a === 4) return blefePerdido ? { type: 'raise', blefe: true } : { type: 'raise' };
    if (a === 3) return { type: 'play', index: en.hand[0].i, cov: true };
    return { type: 'play', index: en.hand[a].i };
  }

  const PROFILE = {
    id: 'mestre', name: 'Mestre', emoji: '👑',
    desc: 'Treinado em milhões de mãos contra si mesmo. Não erra conta, paga blefe e blefa na medida.',
    tags: { agressividade: 4, blefe: 3 }, P: null, make: rng => { const mem = newMem(); ULT = mem; return view => decide(view, rng, mem); }
  };
  if (B.register) B.register(PROFILE);

  const api = { situacao, NOMES_SIT, pesoPagar, pesoBlefe, ultimaSituacao: () => ULTS && situacao(ULTS.view, ULTS.ms), conta, TILT, ANTES, VERSAO, vaza1, wq, newMem, CONT, contadores, juntar, perfilDoRegistro, setPrior: p => { PRIOR = p || null; }, ultimaMem: () => ULT, NA, NINFO, handIdx, infoIdx, histCode, s14, certainty, encode, decide, loadTable, lookup, stats, PROFILE,
    tableSize: () => { ensureTable(); return KEYS ? KEYS.length : 0; } };
  if (NODE) module.exports = api; else root.TrucoMestre = api;
})(typeof window !== 'undefined' ? window : globalThis);
