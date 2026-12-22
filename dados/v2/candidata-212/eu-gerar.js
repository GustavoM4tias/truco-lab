/* Partidas do próprio Mestre 3 contra adversários simulados: guarda cada decisão com o valor calculado de cada lance, para ele aprender a própria continuação.
 * Uso: node ml/eu-gerar.js <gente.json> <semente> <segundos> <pasta de saída> [rede eu.json] */
const fs = require('fs'), R = '../plataforma/'; require(R + 'mestre-tabela.js'); const M = require(R + 'mestre.js'), E = require(R + 'engine.js'), H = require('./humano.js'), M3 = require(R + 'mestre3.js'), PF = require('./perfis.js'), B = require(R + 'bots.js');
try { require('os').setPriority(19); } catch (e) { } const [, , fg, sem, seg, out, eu] = process.argv, w = JSON.parse(fs.readFileSync(fg)), T0 = Date.now(), pop = PF.opponents().filter(x => x.P && !/^(ex|real) /.test(x.name)) /* os exemplos ficam para a prova */, X = [], K = [], V = [];
M3.usar(w, JSON.parse(fs.readFileSync('dados/v2/chance-partida-meio.json')), JSON.parse(process.env.VAR3 || '[[0.9,0,0],[0.05,1.6,-0.6],[0.05,-0.7,-0.9]]')); if (eu) M3.usarEu(JSON.parse(fs.readFileSync(eu))); M.TILT.v2 = process.env.MESTRE2_BIN ? 2 : 3; M.TILT.v3 = 0;
let n = 0; for (; Date.now() - T0 < seg * 1000; n++) { const k = sem + '-' + n, g = new E.Game({ seed: k, firstMao: n & 1 }), r = E.rngFrom(E.sha256('a' + k)), ro = E.rngFrom(E.sha256('b' + k)), mem = {};
  if (ro() < 0.6) { g.score = [Math.floor(ro() * 12), Math.floor(ro() * 12)]; } g.start(); const o = ro() < 0.8 ? H.criar(w, ro) : B.createBotFromParams(pop[Math.floor(ro() * pop.length)].P, ro, 'r');
  while (!g.over) { if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; } const p = g.h.turn, u = g.viewFor(p); let a;
    if (p) { a = o.decide(u); } else if (u.phase === 'reveal') a = { type: 'hide' }; else {
      const hs = u.hand.map(c => M.s14(c, u.manilha)).sort((x, y) => x - y);
      if (u.phase !== 'onze') { const q = M3.avaliar(u, r, mem, { n: 240 }); if (q && q.L.length > 1) { const rk = M3.riscoDe(u, q, {}), v = new Array(9).fill(-1); /* o pedido entra já com o risco que o motor cobra dele: a continuação aprendida pede só quando ele pediria */ q.val = q.val.map((x, i) => q.L[i] === 4 ? Math.max(0, x - rk) : x); q.L.forEach((l, i) => { v[u.phase === 'response' && l < 2 ? 6 + l : l] = q.val[i]; }); X.push(...H.feats(u, hs)); V.push(...v); K.push(u.value);
          let b = 0; const s = q.val.map((x, i) => x - (q.L[i] === 4 ? 0.02 : 0)); s.forEach((x, i) => { if (x > s[b]) b = i; }); if (r() < 0.07) b = Math.floor(r() * s.length); const l = q.L[b], ord = u.hand.map((c, i) => ({ i, s: M.s14(c, u.manilha) })).sort((x, y) => x.s - y.s);
          a = u.phase === 'response' ? { type: l === 0 ? 'accept' : l === 1 ? 'run' : 'raise' } : l === 4 ? { type: 'raise' } : l === 3 ? { type: 'play', index: ord[0].i, cov: true } : { type: 'play', index: ord[l].i }; } }
      if (!a) a = M3.decide(u, r, mem, { n: 120 }); }
    if (!a || !g.isLegal(p, a)) a = g.legal(p)[0]; g.act(p, a); } }
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + '/X-' + sem + '.f32', Buffer.from(Float32Array.from(X).buffer)); fs.writeFileSync(out + '/V-' + sem + '.f32', Buffer.from(Float32Array.from(V).buffer)); console.log(sem, 'partidas', n, 'decisoes', K.length);
