/* Quem entra na briga de 6+ tem jogo? Só mãos jogadas até o fim com 6+ valendo, e só as cartas que ele MOSTROU na mesa (vale igual para real e simulado).
 * Uso: node ml/escalada-cartas.js real <mesas> <saida> | sim <gente> <2|1|mNN> <semente> <segundos> <saida> */
const fs = require('fs'), R = '../plataforma/'; require(R + 'mestre-tabela.js'); const M = require(R + 'mestre.js'), E = require(R + 'engine.js'), T = {};
function mao(g, h) { if (h.kind !== 'normal' || !h.how) return; const mr = (E.cardFromId(h.vira).r + 1) % 10, rs = h.events.filter(e => e.t === 'raise'), add = (k, w) => { const z = (T[g] = T[g] || {})[k] = T[g][k] || [0, 0]; z[0]++; if (w) z[1]++; };
  const on = h.events.findIndex(e => e.t === 'raise' && e.level >= 6); if (on < 0) return; const dele = rs.filter(e => e.p === 0 && e.level >= 6), aceitou = h.events.slice(on).some(e => e.p === 0 && e.t === 'accept');
  const c = h.events.filter(e => e.t === 'play' && e.p === 0 && e.c).map(e => E.cardFromId(e.c)); if (h.how !== 'cards') return;
  const man = c.some(x => x.r === mr), q = man ? 'manilha' : c.some(x => x.r >= 8) ? '2/3' : 'nada';
  const minhas = h.events.filter(e => e.t === 'play' && e.p === 1 && e.c).some(e => E.cardFromId(e.c).r === mr);
  const quem = dele.length ? (dele.some(e => e.level >= 9) ? 'ele pediu 9/12' : 'ele pediu 6') : aceitou ? 'ele so aceitou 6+' : '?';
  add(quem + ': mostrou manilha', man); add(quem + ': mostrou manilha ou 2/3', q !== 'nada'); if (!minhas) add('Mestre sem manilha numa mao de 6+: Mestre ganhou', h.winner === 1); }
const [, , modo, arq, ...a] = process.argv;
if (modo === 'real') { const Mesa = require(R + 'mesa.js'); for (const s of JSON.parse(fs.readFileSync(arq))) { if (/teste/i.test(s.apelido || '') || s.mv >= 15 && s.mv <= 17) continue; let m; try { m = Mesa.montar(s); } catch (e) { continue; } for (const h of m.g.record.hands) mao(s.mv >= 20 ? 'real 20 e 20.1' : 'real antigas', h); } fs.writeFileSync(a[0], JSON.stringify(T)); }
else { const H = require('./humano.js'), w = JSON.parse(fs.readFileSync(arq)), [v, sem, seg, sai] = a, T0 = Date.now(); if (v[0] === 'm') Object.assign(M.TILT, M.ANTES[+v.slice(1)] || {}); else M.TILT.v2 = +v;
  for (let n = 0; Date.now() - T0 < seg * 1000; n++) { const k = sem + '-' + n, g = new E.Game({ seed: k, firstMao: n & 1 }).start(), r = E.rngFrom(E.sha256('a' + k)), o = H.criar(w, E.rngFrom(E.sha256('b' + k))), mem = M.newMem(null);
    while (!g.over) { if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; } const p = g.h.turn, u = g.viewFor(p); let c = p ? M.decide(u, r, mem) : o.decide(u); if (!g.isLegal(p, c)) c = g.legal(p)[0]; g.act(p, c); } g.record.hands.forEach(h => mao('sim ' + v, h)); }
  fs.writeFileSync(sai, JSON.stringify(T)); }
