/* Brigas de aumento (6, 9, 12): quanto cada versão se mete nelas e quanto rende; e se a pessoa que aumenta tem jogo, na mesa real e na simulada.
 * Uso: node ml/escalada.js real <mesas.json> <saida>  |  node ml/escalada.js sim <gente.json> <versão do TILT.v2 | mNN> <semente> <segundos> <saida> */
const fs = require('fs'), R = '../plataforma/'; require(R + 'mestre-tabela.js'); const M = require(R + 'mestre.js'), E = require(R + 'engine.js'), W = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : M.wq(a, b);
const T = {}, add = (g, k, w, d) => { const z = (T[g] = T[g] || {})[k] = T[g][k] || [0, 0, 0, 0]; z[0]++; if (w) z[1]++; z[2] += d || 0; z[3] += (d || 0) ** 2; };
let D; const orig = M.decide; M.decide = (v, r, m) => { const a = orig(v, r, m); if (D && v.me === 1 && v.kind === 'normal' && v.phase !== 'reveal') D.push({ no: v.handNo, t: a.type, p: a.type === 'raise' || v.phase === 'response' ? M.conta(v).p : null, sc: v.score.slice(), val: v.value, pend: v.pending && v.pending.level, man: v.hand.concat(v.rounds.flatMap(x => x.plays[1] && x.plays[1].c ? [x.plays[1].c] : [])).filter(c => c.r === v.manilha).length }); return a; };
function partida(g, rec, venc) {
  add(g, 'partida', venc === 1); let sc = [0, 0], dec = false;
  for (const h of rec.hands) { if (!h.how) continue; const x = h.points || 0, antes = W(sc[1], sc[0]), f = h.winner === 1 ? W(sc[1] + x, sc[0]) : h.winner === 0 ? W(sc[1], sc[0] + x) : antes;
    if (h.kind === 'normal') { add(g, 'mao', h.winner === 1, f - antes); const rs = h.events.filter(e => e.t === 'raise'), mx = rs.length ? rs[rs.length - 1].level : 1;
      if (mx >= 6) { add(g, 'mao com 6 ou mais', h.winner === 1, f - antes); if (rs.some(e => e.p === 1 && e.level >= 9)) add(g, 'mao em que o Mestre pediu 9 ou 12', h.winner === 1, f - antes); if (mx === 12) add(g, 'mao que chegou a 12', h.winner === 1, f - antes); }
      const ev = h.events; ev.forEach((e, i) => { if (e.t !== 'raise' || e.p !== 0) return; const nx = ev.slice(i + 1).find(z => z.p === 1); if (nx && nx.t !== 'run') add(g, 'ele pediu ' + e.level + ' e o Mestre seguiu', h.winner === 1); });
      ev.forEach((e, i) => { if (e.t !== 'raise' || e.p !== 1 || e.level < 6) return; const nx = ev.slice(i + 1).find(z => z.p === 0); if (nx) add(g, 'Mestre pediu ' + e.level + ': ele correu', nx.t === 'run'); });
      let j = 0; for (const d of D.filter(d => d.no === h.no)) if (d.t === 'raise') { const e = rs.filter(z => z.p === 1)[j++]; if (e && e.level >= 6) add(g, 'pedido de 6+ ' + (d.p >= 0.999 ? 'com certeza' : d.man ? 'com manilha' : 'SEM manilha') + ', ganho sobre correr', h.winner === 1, f - W(d.sc[1], d.sc[0] + d.val)); } }
    if (h.winner != null) sc[h.winner] += x; }
}
const [, , modo, arq, ...a] = process.argv;
if (modo === 'real') { const Mesa = require(R + 'mesa.js'); for (const s of JSON.parse(fs.readFileSync(arq))) { if (/teste/i.test(s.apelido || '')) continue; const mv = s.mv || 1, g = mv === 20.1 ? 'v20.1' : mv === 20 ? 'v20' : mv === 12 ? 'v12' : mv >= 8 && mv <= 19 && !(mv >= 15 && mv <= 17) ? 'v8-19 sem 12' : null; if (!g) continue; D = []; let m; try { m = Mesa.montar(s); } catch (e) { continue; } if (m.g.over) partida(g, m.g.record, m.g.matchWinner); } fs.writeFileSync(a[0], JSON.stringify(T)); }
else { const H = require('./humano.js'), w = JSON.parse(fs.readFileSync(arq)), [v, sem, seg, sai] = a, T0 = Date.now(); if (v[0] === 'm') Object.assign(M.TILT, M.ANTES[+v.slice(1)] || {}); else M.TILT.v2 = +v;
  for (let n = 0; Date.now() - T0 < seg * 1000; n++) { const k = sem + '-' + n, g = new E.Game({ seed: k, firstMao: n & 1 }).start(), r = E.rngFrom(E.sha256('a' + k)), o = H.criar(w, E.rngFrom(E.sha256('b' + k))), mem = M.newMem(null); D = [];
    while (!g.over) { if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; } const p = g.h.turn, u = g.viewFor(p); let c = p ? M.decide(u, r, mem) : o.decide(u); if (!g.isLegal(p, c)) c = g.legal(p)[0]; g.act(p, c); } partida('sim ' + (process.env.NOME || v), g.record, g.matchWinner); }
  fs.writeFileSync(sai, JSON.stringify(T)); }
