/* 20.1 = estratégia da 20 com o adversário até 8 pontos; com ele em 9 ou mais, a do treino que separa 9 de 10 (e a da 20 onde esse treino viu pouco).
 * Uso: node ml/juntar-201.js <estrategia-20.bin> <nova.bin> <saida.bin> */
const fs = require('fs'), NA = 5, ler = f => { const b = fs.readFileSync(f), n = b.readUInt32LE(0), m = new Map(); for (let i = 0; i < n; i++) m.set(b.readUInt32LE(4 + i * 4), b.subarray(4 + n * 4 + i * NA, 9 + n * 4 + i * NA)); return m; };
const [, , a, b, s] = process.argv, V = ler(a), N = ler(b), o = new Map();
for (const [k, p] of V) { const q = k % 9, base = (k - q) / 9 * 12, eu = Math.floor(q / 3), ele = q % 3; if (ele < 2) o.set(base + eu * 4 + ele, p); else { o.set(base + eu * 4 + 2, p); o.set(base + eu * 4 + 3, p); } }
let t = 0; for (const [k, p] of N) if (k % 4 >= 2) { o.set(k, p); t++; }
const ks = [...o.keys()].sort((x, y) => x - y), n = ks.length, r = Buffer.alloc(4 + n * (4 + NA)); r.writeUInt32LE(n, 0); ks.forEach((k, i) => { r.writeUInt32LE(k, 4 + i * 4); o.get(k).copy(r, 4 + n * 4 + i * NA); });
fs.writeFileSync(s, r); console.log(n, 'situações,', t, 'do treino novo');
