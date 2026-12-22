/* Chance de ganhar a partida em cada placar para um Mestre contra gente (não para dois iguais): resolve de trás para a frente com o resultado das mãos simuladas.
 * Uso: node ml/chance-partida.js <saida.json> <provas do prova3.js...>  (usa o 1º herói) */
const fs = require('fs'), [, , sai, ...f] = process.argv, C = {}, f3 = x => x <= 5 ? 0 : x <= 8 ? 1 : x <= 10 ? 2 : 3;
for (const a of f) { const j = JSON.parse(fs.readFileSync(a)); for (const k in j.sc) { const [x, y] = k.split(',').map(Number), q = f3(x) * 4 + f3(y), o = C[q] = C[q] || {}; for (const d in j.sc[k]) o[d] = (o[d] || 0) + j.sc[k][d]; } }
const W = Array.from({ length: 12 }, () => new Array(12).fill(0.5)), g = (a, b) => a >= 12 ? 1 : b >= 12 ? 0 : W[a][b];
for (let t = 22; t >= 0; t--) for (let a = 0; a < 12; a++) { const b = t - a; if (b < 0 || b > 11) continue; const o = C[f3(a) * 4 + f3(b)]; let s = 0, n = 0; for (const d in o) { const x = +d; if (!x) continue; n += o[d]; s += o[d] * (x > 0 ? g(a + x, b) : g(a, b - x)); } W[a][b] = +(s / n).toFixed(4); }
fs.writeFileSync(sai, JSON.stringify(W)); for (const [a, b] of [[0, 0], [5, 1], [3, 3], [7, 9], [7, 10], [10, 9], [9, 0], [0, 9]]) console.log(a + 'x' + b, W[a][b]);
