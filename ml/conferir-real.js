/* Confere uma estratégia da 2.0 nas mesas REAIS que ela não viu: em cada decisão que o Mestre tomou de verdade, o quanto a 2.0 concordaria,
 * e quantos pontos a mão rendeu a mais ou a menos do que as cartas valiam. Uso: node ml/conferir-real.js <mesas.json> <maos.json> <tabela.bin> <0|1 metade a conferir> */
const fs = require('fs'), R = '../plataforma/'; require(R + 'mestre-tabela.js');
const M = require(R + 'mestre.js'), V = require(R + 'mestre2.js'), Mesa = require(R + 'mesa.js'), [, , fm, fh, ft, par] = process.argv;
V.carregar(new Uint8Array(fs.readFileSync(ft)));
const maos = JSON.parse(fs.readFileSync(fh)), nums = [...new Set(maos.map(h => h.mesa))].sort((a, b) => a - b), fora = new Set(nums.filter(n => Math.floor(n / 4) % 2 === +par));
const mesas = JSON.parse(fs.readFileSync(fm)), orig = M.decide; let cur;
M.decide = (v, r, m) => { const a = orig(v, r, m); if (v.kind === 'normal' && v.phase !== 'reveal') cur.push([JSON.parse(JSON.stringify(v)), a]); return a; };
const g = {}; let n = 0, muda = 0;
mesas.forEach((s, i) => { if (!fora.has(i + 1)) return; cur = []; let m; try { m = Mesa.montar(s); } catch (e) { return; }
  const mv = s.mv || 1; if (mv >= 15 && mv <= 17) return;
  for (const [v, a] of cur) { const h = m.g.record.hands.find(z => z.no === v.handNo); if (!h || !h.how) continue; const r = V.politica(v, 0.25); if (!r) continue;
    let k, t; if (v.phase === 'response') { k = a.type === 'accept' ? 0 : a.type === 'run' ? 1 : 4; t = 'responder: ' + (k === 0 ? 'pagou' : k === 1 ? 'correu' : 'aumentou'); }
    else if (a.type === 'raise') { k = 4; t = 'pediu'; } else if (a.type === 'play') { k = a.cov ? 3 : r.hand.findIndex(x => x.s === M.s14(v.hand[a.index], v.manilha)); t = 'carta'; } else continue;
    const q = r.q[k] || 0, x = h.winner == null ? 0 : (h.winner === 1 ? 1 : -1) * h.points / v.value, c = q >= 0.5 ? 'concorda' : 'discorda', o = g[t + ' | ' + c] = g[t + ' | ' + c] || [0, 0, 0, 0]; n++; if (q < 0.5) muda++;
    o[0]++; o[1] += x; o[2] += x * x; o[3] += M.conta(v).p; } });
console.log('decisões', n, '· a 2.0 faria diferente em', (100 * muda / n).toFixed(0) + '%');
for (const k of Object.keys(g).sort()) { const [c, s, s2, p] = g[k]; const m = s / c; console.log(k.padEnd(34), String(c).padStart(5), 'rendeu', m.toFixed(2), '±' + (1.96 * Math.sqrt((s2 / c - m * m) / c)).toFixed(2), 'apostas · chance nas cartas', (100 * p / c).toFixed(0) + '%'); }
