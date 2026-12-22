/* Prepara as mesas reais para ensinar o adversário: cada decisão da pessoa, com as cartas dela quando apareceram e, quando
 * não apareceram, várias mãos possíveis sorteadas (o treino pesa cada uma pelo quanto explica os lances dela).
 * Uso: node ml/humano-extrair.js <maos.json> <pasta de saída> */
const fs = require('fs'), E = require('../plataforma/engine.js'), H = require('./humano.js');
const maos = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = process.argv[3], S = 16;
const rng = E.rngFrom(E.sha256('humano-1')), X = [], M = [], A = [], G = [], seqMesa = [], seqN = []; let seq = 0, ruins = 0, mao = 0;
const maoDe = [];
for (const h of maos) {
  const mr = (E.cardFromId(h.vira).r + 1) % 10, ab = h.ev.filter(e => e.t === 'play' && e.p === 0 && !e.cov && e.c).map(e => e.c);
  const fora = new Set([h.vira, ...h.m, ...ab]), pool = E.makeDeck().filter(c => !fora.has(c.id)), k = 3 - ab.length, n = k ? S : 1;
  // uma passada no motor para pegar as visões
  const cheio = ab.concat(pool.slice(0, k).map(c => c.id)), g = new E.Game({ firstMao: h.mao, dealFn: () => ({ hands: [cheio, h.m], vira: h.vira }) });
  g.score = h.sc.slice(); const D = [];
  try {
    g.start();
    for (const e of h.ev) {
      if (e.t === 'round') continue;
      let a;
      if (e.t === 'play') { let idx = e.c && !(e.p === 0 && e.cov) ? g.h.hands[e.p].findIndex(c => c.id === e.c) : g.h.hands[0].findIndex(c => ab.indexOf(c.id) < 0); if (e.p === 1 && e.cov) idx = g.h.hands[1].findIndex(c => c.id === e.c); a = { type: 'play', index: idx, cov: !!e.cov }; }
      else a = { type: e.t };
      if (e.p === 0) D.push({ v: g.viewFor(0), e });
      g.act(e.p, a);
    }
  } catch (x) { ruins++; continue; }
  if (!D.length) continue;
  for (let s = 0; s < n; s++) {
    const p = pool.slice(); for (let i = 0; i < k; i++) { const j = i + Math.floor(rng() * (p.length - i)); [p[i], p[j]] = [p[j], p[i]]; }
    let hand = ab.map(E.cardFromId).concat(p.slice(0, k)).map(c => ({ id: c.id, s: H.s14(c, mr) })).sort((a, b) => a.s - b.s), ok = true; const tmp = [];
    for (const { v, e } of D) {
      const hs = hand.map(c => c.s), m = H.mask(v, hs); let a;
      if (e.t === 'play' && !e.cov) { const st = hand.find(c => c.id === e.c); a = hs.indexOf(st.s); hand = hand.filter(c => c !== st); }
      else if (e.t === 'play') { a = 3; if (e.c && hand.some(c => c.id === e.c)) hand = hand.filter(c => c.id !== e.c); else { const u = hand.findIndex(c => ab.indexOf(c.id) < 0); hand = hand.filter((_, i) => i !== u); } }
      else a = { raise: 4, fold: 5, accept: 6, run: 7, go: 8 }[e.t];
      if (!m[a]) { ok = false; break; }
      tmp.push([H.feats(v, hs), m, a]);
    }
    if (!ok) continue;
    for (const [x, m, a] of tmp) { for (const z of x) X.push(z); M.push(m.reduce((t, b, i) => t | (b << i), 0)); A.push(a); G.push(seq); }
    seqN.push(mao); seq++;
  }
  maoDe.push(h.mesa); mao++;
}
fs.writeFileSync(out + '/X.f32', Buffer.from(Float32Array.from(X).buffer)); fs.writeFileSync(out + '/M.i32', Buffer.from(Int32Array.from(M).buffer));
fs.writeFileSync(out + '/A.i32', Buffer.from(Int32Array.from(A).buffer)); fs.writeFileSync(out + '/G.i32', Buffer.from(Int32Array.from(G).buffer));
fs.writeFileSync(out + '/S.i32', Buffer.from(Int32Array.from(seqN).buffer)); fs.writeFileSync(out + '/H.i32', Buffer.from(Int32Array.from(maoDe).buffer));
console.log('mãos', mao, 'ruins', ruins, 'sequências', seq, 'linhas', A.length, 'medidas', X.length / A.length);
