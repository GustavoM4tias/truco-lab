/* Mestre 2.0 (candidato) — estratégia aprendida jogando contra pessoas (rede feita das mesas reais) e contra si mesmo.
 * Cada situação: cartas na mão (força), carta na mesa, vazas, valor, quem pediu, fase e faixa de placar -> chance de cada lance.
 * O prêmio do treino é a chance de ganhar a partida. Certezas e mão de onze são conta. Navegador: window.TrucoMestre2. */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const E = NODE ? require('./engine.js') : root.TrucoEngine, M = NODE ? require('./mestre.js') : root.TrucoMestre;
  const NA = 5, NB = 12, CHAVES = 680 * 16 * 7 * 30 * NB, wq = M.wq;
  /* faixa de placar (meu, dele): onde a conta de risco muda. A versão 20 juntava 9, 10 e 11 do adversário; a 20.1 separa o 9:
   * correr com ele em 9 ainda deixa a partida viva (vai a 10), correr com ele em 10 já o põe na mão de onze. */
  const f3 = x => x <= 5 ? 0 : x <= 8 ? 1 : 2, f4 = x => x <= 5 ? 0 : x <= 8 ? 1 : x === 9 ? 2 : 3, bucket = (a, b) => f3(a) * 4 + f4(b);
  /* uma estratégia por versão, para mesas antigas serem refeitas iguais. TILT.v2: 1 = versão 20, 2 = versão 20.1, 3 = versão 21 (treino completo; usada nas simulações do mestre3.js) */
  const TABS = { 1: { nb: 9, faixa: (a, b) => f3(a) * 3 + f3(b), nome: 'TrucoMestre2Tabela', env: 'MESTRE2_BIN20' }, 2: { nb: NB, faixa: bucket, nome: 'TrucoMestre2Tabela201', env: 'MESTRE2_BIN' }, 3: { nb: NB, faixa: bucket, nome: 'TrucoMestre2Tabela21', env: 'MESTRE2_BIN21' } };
  const idxHand = M.handIdx;
  /* chave a partir do estado do treino; p = quem decide */
  function chave(s, p) {
    const h = s.h[p], resp = s.pend >= 0, tb = resp ? s.t[p] : s.t[1 - p], hist = M.histCode(s.res.map(w => w === 2 ? 2 : w === p ? 0 : 1));
    const base = M.infoIdx(idxHand(h), tb === null ? 15 : tb === -1 ? 14 : tb, hist, s.kind ? 0 : s.v, s.kind ? 1 : s.lr < 0 ? 0 : s.lr === p ? 1 : 2, resp ? 1 : 0);
    return base * NB + bucket(s.sc[p], s.sc[1 - p]);
  }
  function ler(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset), n = dv.getUint32(0, true), K = new Uint32Array(n);
    for (let i = 0; i < n; i++) K[i] = dv.getUint32(4 + i * 4, true); return { K, P: bytes.subarray(4 + n * 4, 4 + n * 4 + n * NA) };
  }
  const atual = () => TABS[M.TILT.v2 || 2] || TABS[2];
  function carregar(bytes, v) { const t = TABS[v || 2]; t.d = ler(bytes); }
  function busca(d, k) { let lo = 0, hi = d.K.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (d.K[m] === k) return d.P.subarray(m * NA, m * NA + NA); if (d.K[m] < k) lo = m + 1; else hi = m - 1; } return null; }
  const st = { tabela: 0, antigo: 0, certeza: 0 }, CORTE = 0.25;   // jogada com menos de 25% do peso não entra no sorteio
  function garantir() {
    const t = atual(); if (t.d) return true;
    if (NODE && process.env[t.env]) { t.d = ler(new Uint8Array(require('fs').readFileSync(process.env[t.env]))); return true; } // só para testes
    try { const f = NODE ? (t === TABS[1] ? require('./mestre2-tabela.js') : t === TABS[2] ? require('./mestre2-tabela-201.js') : require('./mestre2-tabela-21.js')) : root[t.nome]; if (!f) return false;
      let b; if (NODE) b = new Uint8Array(Buffer.from(f.b64, 'base64')); else { const s = atob(f.b64); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); }
      t.d = ler(b); return true; } catch (e) { return false; }
  }
  /* chance de cada lance nesta situação: [carta menor, meio, maior, menor coberta, pedir] ou, respondendo, [aceitar, correr, -, -, aumentar].
   * null = situação que o treino viu pouco, ou resolvida por conta (certeza, correr que já perde a partida, mão de onze): decide o Mestre 19. */
  /* Leitura do adversário nesta partida (mem = o que já se viu dele), puxada para a média das pessoas enquanto há pouco:
   * corre pouco dos meus pedidos -> peço menos com mão que não é boa. lk = força da leitura (0 = não lê).
   * Testado e deixado de fora: pagar mais ou menos conforme o quanto ele pede (piorou contra gente: 66,8% -> 64,3%). */
  const CORRE = 0.65;
  function leitura(v, w, mem) {
    const lk = M.TILT.lk || 0;
    if (!lk || !mem || v.phase !== 'turn' || !w[4] || !(w[0] + w[1] + w[2] + w[3]) || mem.R + mem.A < 1) return;
    const f = ((mem.R + CORRE * 3) / (mem.R + mem.A + 3)) / CORRE;
    if (f < 1 && M.conta(v).p < 0.65) w[4] *= Math.pow(f, lk);
  }
  function politica(v, corte, mem) {
    if (v.phase !== 'turn' && v.phase !== 'response' || v.target !== 12) return null;
    const me = v.me, op = 1 - me, c = M.certainty(v), tem = t => v.legal.some(x => x.type === t);
    if (c.win || (c.lose && v.phase === 'response') || v.score[op] + v.value >= v.target && (v.phase === 'response' || v.canRaise)) { st.certeza++; return null; }
    const T = atual(), en = M.encode(v), p = busca(T.d, en.idx * T.nb + T.faixa(v.score[me], v.score[op]));
    if (!p) { st.antigo++; return null; }
    const l = v.phase === 'response' ? [1, 1, 0, 0, tem('raise') ? 1 : 0] : [0, 0, 0, 0, v.canRaise ? 1 : 0];
    if (v.phase !== 'response') {
      const t = v.rounds[v.roundIdx].plays[op], os = !t ? null : t.cov ? -1 : M.s14(t.c, v.manilha);
      en.hand.forEach((x, k) => { if ((!k || x.s !== en.hand[k - 1].s) && !(k && os !== null && x.s < os)) l[k] = 1; });
      if (v.canCover && os !== null && en.hand[0].s < os) l[3] = 1;
    }
    let t = 0; const w = l.map((z, i) => z ? p[i] : 0); leitura(v, w, mem); for (const z of w) t += z; if (!(t > 0)) { st.antigo++; return null; }
    const mx = Math.max.apply(null, w), q = w.map(z => z / t < corte && z < mx ? 0 : z); t = q.reduce((a, b) => a + b, 0);
    st.tabela++; return { q: q.map(z => z / t), hand: en.hand };
  }
  /* pesos crus da estratégia para um estado do treino (usado nas simulações do mestre3.js) */
  function pesos(s, p) { if (!garantir()) return null; const T = atual(); const h = s.h[p], resp = s.pend >= 0, tb = resp ? s.t[p] : s.t[1 - p], hist = M.histCode(s.res.map(w => w === 2 ? 2 : w === p ? 0 : 1));
    return busca(T.d, M.infoIdx(idxHand(h), tb === null ? 15 : tb === -1 ? 14 : tb, hist, s.kind ? 0 : s.v, s.kind ? 1 : s.lr < 0 ? 0 : s.lr === p ? 1 : 2, resp ? 1 : 0) * T.nb + T.faixa(s.sc[p], s.sc[1 - p])); }
  /* escolhe o lance; `antiga` = o que o Mestre 19 faria */
  function escolher(v, rng, antiga, mem, corte) {
    if (!garantir()) return antiga;
    const r = politica(v, corte === undefined ? CORTE : corte, mem); if (!r) return antiga;
    let u = rng(), a = 0; for (let i = 0; i < NA; i++) if (r.q[i] > 0) { a = i; u -= r.q[i]; if (u <= 0) break; }
    if (v.phase === 'response') return { type: a === 0 ? 'accept' : a === 1 ? 'run' : 'raise' };
    return a === 4 ? { type: 'raise' } : a === 3 ? { type: 'play', index: r.hand[0].i, cov: true } : { type: 'play', index: r.hand[a].i };
  }
  /* jogador solto, para a arena (ml/arena.js) */
  function criar(rng, o) {
    if (o.arq) carregar(new Uint8Array(require('fs').readFileSync(o.arq))); const mem = M.newMem(null);
    return { decide: v => { const z = M.TILT.v2; let a; M.TILT.v2 = 0; try { a = M.decide(v, rng, mem); } finally { M.TILT.v2 = z; } return escolher(v, rng, a, null, o.corte); } };
  }
  const api = { NA, NB, CHAVES, bucket, idxHand, chave, wq, carregar, politica, pesos, escolher, criar, st };
  if (NODE) module.exports = api; else root.TrucoMestre2 = api;
})(typeof window !== 'undefined' ? window : globalThis);
