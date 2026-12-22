/* Mesas reais, mão fraca do Mestre (maior carta até o K, sem manilha), 1º lance dele com a mão valendo 1: pedir truco x não pedir.
 * Mede pontos e chance de partida. Uso: node ml/blefe-real.js <mesas.json> [limite de força da maior carta, padrão 7] */
const fs = require('fs'), R = '../plataforma/'; require(R + 'mestre-tabela.js'); const Mesa = require(R + 'mesa.js'), M = require(R + 'mestre.js'), E = require(R + 'engine.js');
const C = JSON.parse(fs.readFileSync(__dirname + '/../dados/v2/chance-partida-meio.json')), W = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : C[a][b], lim = +(process.argv[3] || 7), T = {};
const add = (k, p, w, corr) => { const z = T[k] = T[k] || { n: 0, p: 0, w: 0, w2: 0, c: 0 }; z.n++; z.p += p; z.w += w; z.w2 += w * w; z.c += corr; };
for (const s of JSON.parse(fs.readFileSync(process.argv[2]))) { if (/teste/i.test(s.apelido || '')) continue; let g; try { g = Mesa.montar(s).g; } catch (e) { continue; }
  for (const h of g.record.hands) { if (h.kind !== 'normal' || !h.how) continue; const mr = (E.cardFromId(h.vira).r + 1) % 10, st = c => M.s14(E.cardFromId(c), mr); if (Math.max(...h.start[1].map(st)) >= lim) continue;
    const ev = h.events.filter(e => e.t !== 'deal'), i = ev.findIndex(e => e.p === 1), pre = ev.slice(0, i); if (i < 0 || pre.some(e => e.t !== 'play') || !['raise', 'play', 'fold'].includes(ev[i].t)) continue;
    const pede = ev[i].t === 'raise', x = h.winner === 1 ? h.points : h.winner === 0 ? -h.points : 0, [b, a] = h.scoreBefore, w = W(a + Math.max(x, 0), b + Math.max(-x, 0)) - W(a, b), q = pre.length ? 'depois da carta dele' : 'abrindo a mao', cor = pede && ev[i + 1].t === 'run' ? 1 : 0, v = s.mv >= 20 ? s.mv === 21 ? '21' : '20 e 20.1' : 'ate 19';
    for (const k of [q + ' | todas', q + ' | ' + v]) add(k + (pede ? ' | PEDE' : ' | nao pede'), x, w, cor); } }
for (const k of Object.keys(T).sort()) { const z = T[k], m = z.w / z.n; console.log(k.padEnd(48), String(z.n).padStart(5), 'pontos', (z.p / z.n).toFixed(2).padStart(6), '| chance de partida', (100 * m).toFixed(1).padStart(5), '±' + (196 * Math.sqrt((z.w2 / z.n - m * m) / z.n)).toFixed(1), k.endsWith('PEDE') ? '| correram ' + (100 * z.c / z.n).toFixed(0) + '%' : ''); }
