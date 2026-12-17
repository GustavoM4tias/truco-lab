/* Mede o ESTILO de aposta dos adversários do Mestre num arquivo de partidas (.jsonl), para comparar gente real
 * (dados/partidas-mesa.jsonl) com os adversários simulados da prova (dados/treino-1/amostra-mestre.jsonl).
 * Uso: node ml/estilo.js <arquivo.jsonl> [--junto]   (--junto: soma tudo que não é 'Teste' numa linha só)
 * advPede = mãos em que o adversário pediu primeiro; mCorre = o Mestre correu desse pedido; advGanhaPago = das que
 * o Mestre pagou, quantas o adversário ganhou; mPede/advCorre/mGanhaPago = o mesmo com o Mestre pedindo. */
const fs = require('fs');
const arq = process.argv[2], junto = process.argv.includes('--junto');
const S = {};
for (const l of fs.readFileSync(arq, 'utf8').split('\n')) {
  if (!l.trim()) continue;
  const m = JSON.parse(l), ms = m.players.findIndex(p => p.id === 'mestre'); if (ms < 0) continue;
  const adv = 1 - ms, nome = m.names[adv]; if (/^Teste/.test(nome)) continue;
  const s = S[junto ? 'todos' : nome] = S[junto ? 'todos' : nome] || { maos: 0, advPede: 0, mPaga: 0, mCorre: 0, advGanhaPago: 0, advSeis: 0, mPede: 0, advPaga: 0, advCorre: 0, mGanhaPago: 0 };
  for (const hd of m.hands) {
    if (hd.kind && hd.kind !== 'normal') continue;
    s.maos++; let last = null, first = true;
    for (const e of hd.events) {
      if (e.t === 'raise') { if (first) { first = false; if (e.p === adv) s.advPede++; else s.mPede++; } else if (e.p === adv && e.level === 6) s.advSeis++; last = e; }
      else if (e.t === 'accept' && last && last.level === 3) { if (last.p === adv) { s.mPaga++; if (hd.winner === adv) s.advGanhaPago++; } else { s.advPaga++; if (hd.winner === ms) s.mGanhaPago++; } last = null; }
      else if (e.t === 'run' && last && last.level === 3) { if (last.p === ms) s.advCorre++; else s.mCorre++; last = null; }
    }
  }
}
const pc = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
const T = {};
for (const k in S) { const s = S[k]; T[k] = { maos: s.maos, 'adv pede': pc(s.advPede, s.maos), 'M corre': pc(s.mCorre, s.mCorre + s.mPaga), 'adv ganha pago': pc(s.advGanhaPago, s.mPaga), 'M pede': pc(s.mPede, s.maos), 'adv corre': pc(s.advCorre, s.advCorre + s.advPaga + s.advSeis), 'adv devolve': pc(s.advSeis, s.advCorre + s.advPaga + s.advSeis), 'M ganha pago': pc(s.mGanhaPago, s.advPaga) }; }
console.table(T);
