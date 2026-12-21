/* Mestre por conta — decide calculando, sem tabela e sem sorteio. Navegador: window.TrucoConta. Node: module.exports.
 *
 * Em cada decisão:
 *  1. CRENÇA   — todas as mãos que o adversário ainda pode ter, cada uma com um peso. O peso sai do que ele já fez
 *                nesta mão (a carta que abriu, a que respondeu, se pediu, se pagou), medido nas mesas reais.
 *  2. CARTAS   — chance de ganhar a mão para cada carta minha, passando por todas essas mãos. Ele joga como gente
 *                joga (sem ver as minhas cartas); eu escolho o melhor com o que estou vendo.
 *  3. PLACAR   — cada desfecho (ganhar 1, 3, 6..., perder, correr) vira chance de ganhar a PARTIDA no placar atual.
 *  4. ESCOLHA  — a opção de maior chance de partida. Mesma situação, mesma jogada.
 * O bot decide só com o `view` do seu lado: nunca vê a mão do adversário.
 */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const E = NODE ? require('./engine.js') : root.TrucoEngine;
  const { resolveResults, makeDeck } = E;
  const s14 = (c, mr) => c.r === mr ? 10 + c.s : c.r; // força 0..13 (manilhas 10..13)

  /* Números medidos nas mesas reais (21/12/2026: 1.952 mãos com as 3 cartas do adversário à vista, 478 partidas). */
  const P = {
    lead1M: [0.67, 0.18, 0.15],   // abrindo a 1ª vaza COM manilha: menor, meio, maior
    lead1N: [0.32, 0.16, 0.52],   // abrindo a 1ª vaza SEM manilha
    giveUp1: 0.22,                // respondendo a 1ª vaza com carta que ganha: entrega mesmo assim
    lead2Hi: 0.5,                 // ganhou a 1ª e abre a 2ª: sai com a maior
    raro: 0.03,                   // jogada fora do padrão: peso mínimo (gente faz coisa estranha)
    askEps: 0.10, askK: 5,        // ele pede: peso = eps + (1-eps) * força^K   (eps = parte que é blefe)
    askEpsT: 0.15,                // o mesmo, quando a minha carta já está na mesa (ele sabe se ganha a vaza)
    // ajuste final da chance ao pagar, medido em 899 pedidos pagos pelo Mestre nas mesas reais: [[prevista, real], ...]
    calT: [[0.05, 0.30], [0.516, 0.328], [0.666, 0.475], [0.832, 0.509], [0.97, 0.95], [1, 1]],   // truco, minha carta na mesa: ~30% é blefe, pouco importa a carta
    calN: [[0.05, 0.15], [0.195, 0.304], [0.388, 0.478], [0.513, 0.543], [0.719, 0.685], [0.903, 0.854], [1, 1]], // truco, sem carta minha na mesa
    calHi: [[0.03, 0.03], [0.113, 0.071], [0.484, 0.393], [0.728, 0.429], [0.876, 0.714], [0.987, 1]], // aumento para 6 ou mais: quem aumenta blefa menos
    margemPagar: 0.015,           // na dúvida da conta, não paga
    accLo: 0.25, accHi: 0.97, accK: 2.5, // ele paga o meu pedido com chance accLo + (accHi-accLo) * força^K
    foldBase: 0.65, foldW: 4,     // quanto ele corre dos meus pedidos: o que vi nesta partida puxa a conta
    askBase: 0.34, askW: 6,       // ele pede em ~34% das mãos; quem pede muito mais que isso blefa mais
    margem: 0.3,                  // só pede/aumenta se o ganho esperado passar disto (em pontos)
    /* quanto gente correu de fato dos pedidos do Mestre, por situação: [vezes, taxa]. Chave: vaza (0-2) + a(bro)/r(espondo) +
     * força da minha mão (0 = até 30%, 1 = 30-70%, 2 = 70%+). Entra junto com a conta, pesando pelo número de casos. */
    foldObs: { '0r0': [34, 0.65], '0r2': [149, 0.68], '0a2': [8, 1], '1a0': [8, 0.63], '1a1': [16, 0.88], '1a2': [209, 0.70], '1r0': [8, 0.38], '1r1': [16, 0.38], '1r2': [202, 0.54],
      '2a0': [32, 0.34], '2a1': [10, 0.60], '2a2': [61, 0.64], '2r0': [75, 0.69], '2r2': [293, 0.79] },
    blefeCada: 8, blefePago: 2,   // blefe (pedir com menos de 30%): no máximo 1 a cada 8 mãos, e para quando ele pagou 2 a mais do que correu
    empate: 0.015,                // cartas com chance praticamente igual: joga a menor
    foldK: 20, foldAlto: 0.33,    // aumento para 6+: quem já pagou ou pediu quase não corre
    reraise: 0.10                 // depois de pagar um aumento meu, a mão dele é mais forte: desconto na minha chance
  };

  /* Números aprendidos na última reanálise do histórico (ml/aprender.js --aplicar). Só mudam em versão nova do Mestre. */
  const APRENDIDO = /*APRENDIDO*/{"_quando":"2026-12-21","_mesas":619,"_partidas":510,"lead1M":[0.67,0.18,0.15],"lead1N":[0.32,0.16,0.52],"giveUp1":0.29,"askEpsT":0.15,"askEps":0.2,"askK":5,"calT":[[0.05,0.317],[0.278,0.317],[0.656,0.426],[0.823,0.561],[0.97,0.95],[1,1]],"calN":[[0.05,0.15],[0.257,0.304],[0.467,0.478],[0.585,0.587],[0.707,0.652],[0.821,0.696],[0.921,0.829],[1,1]],"calHi":[[0.03,0.03],[0.123,0.071],[0.5,0.321],[0.757,0.571],[0.894,0.643],[0.987,1]],"foldBase":0.66,"foldObs":{"0a2":[15,0.67],"0r0":[63,0.67],"0r1":[9,0.78],"0r2":[244,0.72],"1a0":[33,0.55],"1a1":[29,0.83],"1a2":[343,0.7],"1r0":[29,0.28],"1r1":[25,0.48],"1r2":[328,0.57],"2a0":[71,0.44],"2a1":[19,0.63],"2a2":[98,0.55],"2r0":[119,0.67],"2r2":[450,0.78]},"calP":[[0,0],[0.153,0.051],[0.671,0.519],[0.849,0.696],[0.94,0.886],[1,1]]}/*FIM*/;
  Object.assign(P, APRENDIDO);

  const fim = res => { const z = resolveResults(res); return !z.done ? -1 : z.winner === 0 ? 1 : z.winner === 1 ? 0 : 0.5; };
  const sumW = H => { let t = 0; for (let i = 0; i < H.length; i++) t += H[i].w; return t; };

  /* Como o adversário joga a carta (op em ordem crescente; res do MEU ponto de vista: 0 = ganhei, 1 = ele ganhou).
   * Devolve [[índice, chance], ...]. */
  function pol(op, res, cm) {
    const n = op.length;
    if (n === 1) return [[0, 1]];
    const t = res.length;
    if (cm === null) {                                   // ele abre a vaza
      if (t === 0 && n === 3) { const d = op[2] >= 10 ? P.lead1M : P.lead1N; return [[0, d[0]], [1, d[1]], [2, d[2]]]; }
      if (res[t - 1] === 't' || res[0] === 't') return [[n - 1, 1]];        // depois de empate: a maior
      return [[0, 1 - P.lead2Hi], [n - 1, P.lead2Hi]];
    }
    if (t === 0) {                                       // responde a 1ª vaza
      let lw = -1; for (let i = 0; i < n; i++) if (op[i] > cm) { lw = i; break; }
      if (lw <= 0) return [[0, 1]];
      return [[lw, 1 - P.giveUp1], [0, P.giveUp1]];
    }
    // 2ª e 3ª vaza, vendo a minha carta: o que resolve a mão para ele; senão ganha a vaza com a menor; senão descarta
    let best = 0, bv = 9;
    for (let i = 0; i < n; i++) {
      if (i && op[i] === op[i - 1]) continue;
      const r = op[i] > cm ? 1 : op[i] < cm ? 0 : 't', f = fim(res.concat([r]));
      const v = f >= 0 ? f : r === 1 ? 0.3 : r === 't' ? 0.5 : 0.7;
      if (v < bv - 1e-9) { bv = v; best = i; }
    }
    return [[best, 1]];
  }

  /* Soma (com peso) da minha chance de ganhar a mão. Eu escolho a melhor carta com o que vejo; ele joga por `pol`. */
  function joga(my, H, res, lead, cm, co) {
    if (!H.length) return 0;
    if (cm !== null && co !== null) {
      const r = cm > co ? 0 : co > cm ? 1 : 't', res2 = res.concat([r]), f = fim(res2);
      if (f >= 0) return f * sumW(H);
      if (!my.length) return 0.5 * sumW(H);
      return joga(my, H, res2, r === 't' ? lead : r, null, null);
    }
    if ((lead === 0 && cm === null) || (lead === 1 && co !== null)) {       // minha vez
      let b = -1;
      for (let i = 0; i < my.length; i++) {
        if (i && my[i] === my[i - 1]) continue;
        const v = joga(my.filter((_, j) => j !== i), H, res, lead, my[i], co);
        if (v > b) b = v;
      }
      return b;
    }
    const g = new Map();                                                    // vez dele: separo pelo que eu veria na mesa
    for (let x = 0; x < H.length; x++) {
      const h = H[x], pl = pol(h.op, res, cm);
      for (let y = 0; y < pl.length; y++) {
        const i = pl[y][0], pr = pl[y][1]; if (pr <= 0) continue;
        const c = h.op[i]; let a = g.get(c); if (!a) { a = []; g.set(c, a); }
        a.push({ op: h.op.filter((_, j) => j !== i), w: h.w * pr });
      }
    }
    let tot = 0;
    g.forEach((Hc, c) => { tot += joga(my, Hc, res, lead, cm, c); });
    return tot;
  }

  /* Força da mão DELE do ponto de vista dele (0..1): o quanto as cartas que ainda tem resolvem o que falta. */
  function forca(op, res, cm, pc) {
    let o = op, r = res;
    if (cm !== null) {                                   // minha carta está na mesa: ele sabe se ganha esta vaza
      let i = -1; for (let j = 0; j < o.length; j++) if (o[j] > cm) { i = j; break; }
      const rr = i >= 0 ? 1 : (o[0] === cm ? 't' : 0); if (i < 0) i = 0;
      o = o.filter((_, j) => j !== i); r = r.concat([rr]);
      const f = fim(r); if (f >= 0) return 1 - f;
    }
    if (!o.length) return 0.5;
    let won = 0, lost = 0; for (let j = 0; j < r.length; j++) { if (r[j] === 1) won++; else if (r[j] === 0) lost++; }
    const hi = pc(o[o.length - 1]), lo = pc(o[0]), se = o.length > 1 ? pc(o[o.length - 2]) : hi;
    if (r.length === 0) return 0.35 * hi + 0.65 * se;   // precisa de 2 das 3
    if (won === lost) return r.length === 2 ? hi : (r[0] === 't' ? hi : 0.35 * hi + 0.65 * se); // empate na 1ª: a maior decide
    if (won > lost) return o.length > 1 ? Math.min(1, hi + 0.15 * lo) : hi;   // falta 1
    return o.length > 1 ? lo : hi * 0.5;                // perdeu a 1ª: precisa das duas
  }

  /* Estado de cartas a partir do view (mesmo formato da conta de cartas do Mestre). */
  function estado(view) {
    const me = view.me, mr = view.manilha, known = new Set([view.vira.id]);
    view.hand.forEach(c => known.add(c.id));
    view.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    const cnt = new Array(14).fill(0); let nUn = 0;
    for (const c of makeDeck()) if (!known.has(c.id)) { cnt[s14(c, mr)]++; nUn++; }
    const cur = view.rounds[view.roundIdx], ps = pl => !pl ? null : pl.cov ? -1 : s14(pl.c, mr);
    const res = view.results.map(x => x === 't' ? 't' : x === me ? 0 : 1);
    const ord = view.hand.map((c, i) => ({ x: s14(c, mr), i })).sort((a, b) => a.x - b.x);
    const below = new Array(15).fill(0); for (let s = 1; s <= 14; s++) below[s] = below[s - 1] + cnt[s - 1];
    const pc = x => nUn ? (below[x] + 0.5 * Math.max(0, cnt[x] - 1)) / Math.max(1, nUn - 1) : 0.5;
    return { me, mr, cnt, res, ord, my: ord.map(o => o.x), lead: cur.leader === me ? 0 : 1, cm: ps(cur.plays[me]), co: ps(cur.plays[1 - me]), k: view.oppCount, pc };
  }

  const BIN = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]];
  /* Todas as mãos que ele pode ter, com peso: quantas combinações de cartas dão aquela mão x o quanto o que ele já
   * JOGOU nesta mão combina com ela. */
  function crenca(view, st) {
    const H = [], c = [], cnt = st.cnt, k = st.k;
    const rec = (s, d, q) => {
      if (d === k) { H.push({ op: c.slice(0, k), w: q }); return; }
      if (s > 13) return;
      for (let m = Math.min(cnt[s], k - d); m >= 0; m--) { for (let j = 0; j < m; j++) c[d + j] = s; rec(s + 1, d + m, q * BIN[cnt[s]][m]); }
    };
    rec(0, 0, 1);
    for (let i = 0; i < H.length; i++) H[i].op.sort((a, b) => a - b);
    // cartas que ele já mostrou nesta mão, vaza a vaza
    const me = view.me, opp = 1 - me, seen = [];
    let ok = true;
    for (let j = 0; j <= view.roundIdx && j < view.rounds.length; j++) {
      const rd = view.rounds[j], o = rd.plays[opp], m = rd.plays[me];
      if (!o) continue;
      if (o.cov || !o.c) { ok = false; break; }
      seen.push({ j, c: s14(o.c, st.mr), cm: rd.leader === opp ? null : (m ? (m.cov ? -1 : s14(m.c, st.mr)) : null) });
    }
    if (ok && seen.length) {
      for (let i = 0; i < H.length; i++) {
        const h = H[i]; let w = h.w;
        for (let a = 0; a < seen.length && w > 0; a++) {
          const sj = seen[a], hand = h.op.slice();
          for (let b = a; b < seen.length; b++) hand.push(seen[b].c);
          hand.sort((x, y) => x - y);
          const pl = pol(hand, st.res.slice(0, sj.j), sj.cm); let pr = 0;
          for (let y = 0; y < pl.length; y++) if (hand[pl[y][0]] === sj.c) pr += pl[y][1];
          w *= Math.max(pr, P.raro);
        }
        h.w = w;
      }
    }
    return H;
  }
  const comPeso = (H, f) => { const o = []; for (let i = 0; i < H.length; i++) { const w = H[i].w * f(H[i]); if (w > 0) o.push({ op: H[i].op, w }); } return o; };

  let ULTIMA = null;
  /* ctx: { wq(a, b) = chance de ganhar a partida com a x b, nextLevel(v) } */
  function decide(view, mem, ctx) {
    const st = estado(view), me = st.me, opp = 1 - me;
    const a = view.score[me], b = view.score[opp];
    const val = view.target === 12 ? ctx.wq : (x, y) => x >= view.target ? 1 : y >= view.target ? 0 : 0.5 + (x - y) / (2 * view.target);
    const ev = (p, pts) => p * val(a + pts, b) + (1 - p) * val(a, b + pts);
    const has = t => view.legal.some(x => x.type === t);
    // leitura do adversário nesta partida (e do perfil guardado, se houver)
    const askRate = mem ? (mem.oppRaises + P.askBase * P.askW) / (mem.hands + P.askW) : P.askBase;
    const eps = Math.max(0.02, Math.min(0.6, (st.cm !== null ? P.askEpsT : P.askEps) * Math.max(0.5, Math.min(2.5, askRate / P.askBase))));
    const cal = x => { const c = view.pending && view.pending.level > 3 ? P.calHi : st.cm !== null ? P.calT : P.calN; if (!c) return x; if (x <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (x <= c[i][0]) { const t = (x - c[i - 1][0]) / (c[i][0] - c[i - 1][0] || 1); return c[i - 1][1] + t * (c[i][1] - c[i - 1][1]); } return c[c.length - 1][1]; };
    const foldAdj = mem ? ((mem.R + P.foldW * P.foldBase) / (mem.R + mem.A + P.foldW)) / P.foldBase : 1;
    const q = h => forca(h.op, st.res, st.cm, st.pc);
    const pediu = h => eps + (1 - eps) * Math.pow(q(h), P.askK);
    const paga = h => P.accLo + (P.accHi - P.accLo) * Math.pow(q(h), P.accK);
    const pontoVale = (val(Math.min(view.target - 1, a + 1), b) - val(a, Math.min(view.target - 1, b + 1))) / 2 || 0.02; // 1 ponto em chance de partida
    const corre = (pfModelo, chance, V) => {            // chance de ele correr: conta + o que gente fez de fato nessa situação + o que vi dele hoje
      let pf = pfModelo;
      if (V >= 3) pf *= P.foldAlto;
      else { const o = P.foldObs[view.roundIdx + (st.co !== null ? 'r' : 'a') + (chance < 0.3 ? 0 : chance < 0.7 ? 1 : 2)]; if (o) pf = (o[0] * o[1] + P.foldK * pf) / (o[0] + P.foldK); }
      return Math.max(0, Math.min(0.97, pf * foldAdj));
    };

    let H = crenca(view, st);
    // apostas já feitas nesta mão contam como evidência
    if (view.pending) H = comPeso(H, pediu);
    else if (view.value > 1 && view.kind === 'normal') H = comPeso(H, view.lastRaiser === opp ? pediu : paga);
    const T = sumW(H) || 1;
    const info = { fase: view.phase, valor: view.value };

    if (view.phase === 'response') {
      const V = view.value, L = view.pending.level;
      const H0 = crenca(view, st), p0 = joga(st.my, H0, st.res, st.lead, st.cm, st.co) / (sumW(H0) || 1);   // sem contar o pedido: 0 = não ganho de carta nenhuma dele
      const bruta = joga(st.my, H, st.res, st.lead, st.cm, st.co) / T, p = p0 <= 1e-9 ? 0 : p0 >= 1 - 1e-9 ? 1 : cal(bruta);
      const eRun = val(a, b + V), eAcc = ev(p, L);
      let eRai = -1;
      if (has('raise')) {
        const L2 = ctx.nextLevel(L), Hp = comPeso(H, paga), Tp = sumW(Hp);
        const pf = corre(1 - Tp / T, p, L);
        const p2 = p >= 1 ? 1 : Tp > 0 ? Math.max(0, cal(joga(st.my, Hp, st.res, st.lead, st.cm, st.co) / Tp) - P.reraise) : 0;
        eRai = pf * val(a + L, b) + (1 - pf) * ev(p2, L2);
        info.aumentar = { corre: pf, chance: p2, partida: eRai };
      }
      info.chance = p; info.bruta = bruta; info.correr = eRun; info.pagar = eAcc;
      let t = 'run', bestV = eRun;
      if (eAcc > bestV + P.margemPagar) { t = 'accept'; bestV = eAcc; }
      if (t === 'accept' && (p >= 1 || eRai > bestV + P.margem * pontoVale)) { t = 'raise'; bestV = eRai; } // só aumenta quando pagar já vale: sem blefe em cima do pedido dele
      if (t === 'run' && !has('run')) t = 'accept';
      info.fez = t; ULTIMA = info;
      return { type: t };
    }

    // minha vez de jogar
    const V = view.value, n = st.my.length;
    const vals = [];
    for (let i = 0; i < n; i++) {
      if (i && st.my[i] === st.my[i - 1]) { vals.push(vals[i - 1]); continue; }
      vals.push(joga(st.my.filter((_, j) => j !== i), H, st.res, st.lead, st.my[i], st.co) / T);
    }
    let mx = 0; for (let i = 1; i < n; i++) if (vals[i] > vals[mx]) mx = i;
    let bi = 0; while (vals[bi] < vals[mx] - P.empate) bi++;                       // a menor carta entre as que dão (praticamente) a melhor chance
    if (ctx.cg && st.co !== null && st.my[bi] <= st.co) {                           // chance igual entre ganhar e entregar a vaza: ganha (com a menor que ganha)
      for (let i = bi + 1; i < n; i++) if (st.my[i] > st.co && vals[i] >= vals[mx] - P.empate) { bi = i; break; }
    }
    const pPlay = vals[bi], ePlay = ev(pPlay, V);
    info.cartas = st.ord.map((o, i) => ({ i: o.i, forca: o.x, chance: vals[i] })); info.chance = pPlay; info.jogar = ePlay;
    if (view.canRaise && has('raise')) {
      const L = ctx.nextLevel(V), Hp = comPeso(H, paga), Tp = sumW(Hp);
      const pf = corre(1 - Tp / T, pPlay, V);
      let p2 = 0;
      if (Tp > 0) { let bb = -1; for (let i = 0; i < n; i++) { if (i && st.my[i] === st.my[i - 1]) continue; const v = joga(st.my.filter((_, j) => j !== i), Hp, st.res, st.lead, st.my[i], st.co) / Tp; if (v > bb) bb = v; } p2 = bb; }
      const p2cru = p2;
      if (ctx.cp && P.calP) { const c = P.calP; if (p2 <= c[0][0]) p2 = c[0][1]; else { let k = 1; while (k < c.length - 1 && p2 > c[k][0]) k++; const t = Math.min(1, (p2 - c[k - 1][0]) / (c[k][0] - c[k - 1][0] || 1)); p2 = c[k - 1][1] + t * (c[k][1] - c[k - 1][1]); } }   // o que aconteceu de fato quando pagaram o meu pedido (inclui ele aumentar depois)
      const eRaise = pf * val(a + V, b) + (1 - pf) * ev(p2, L);
      info.pedir = { corre: pf, chance: p2, cru: p2cru, partida: eRaise };
      const blefe = pPlay < 0.3, podeBlefar = !mem || ((mem.bF + mem.bC) < 1 + mem.hands / P.blefeCada && mem.bC < mem.bF + P.blefePago);
      const abre1 = (view.roundIdx === 0 && st.co === null && st.my.length === 3) || (blefe && !podeBlefar);   // abrindo a 1ª vaza não pede: ninguém paga e a mão forte rende mais depois
      if (pPlay >= 1 - 1e-9 || (!abre1 && eRaise > ePlay + P.margem * pontoVale)) { info.fez = 'raise'; ULTIMA = info; return blefe ? { type: 'raise', blefe: true } : { type: 'raise' }; }
    }
    const idx = st.ord[bi].i;
    const cov = view.canCover && st.co !== null && st.co >= 0 && st.my[bi] < st.co && view.legal.some(x => x.type === 'play' && x.index === idx && x.cov);
    info.fez = 'play'; ULTIMA = info;
    return cov ? { type: 'play', index: idx, cov: true } : { type: 'play', index: idx };
  }

  const api = { P, decide, crenca, estado, joga, forca, pol, ultima: () => ULTIMA };
  if (NODE) module.exports = api; else root.TrucoConta = api;
})(typeof window !== 'undefined' ? window : globalThis);
