/* Métricas por versão do Mestre, das partidas da API gravadas no banco. Só leitura; sem apelidos.
 * Uso: node ml/metricas.js  -> mostra a tabela e grava metricas-versoes.json */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
fs.readFileSync(R + '/plataforma/.env.local', 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
const { neon } = require(R + '/plataforma/node_modules/@neondatabase/serverless');
const faixa = (v, n) => { const z = 1.96, p = v / n, d = 1 + z * z / n, c = (p + z * z / 2 / n) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [c - m, c + m].map(x => Math.round(100 * x)); };
(async () => {
  const r = await neon(process.env.DATABASE_URL)`select coalesce((m.estado->>'mv')::float8, 1) as mv, m.apelido, m.fim, m.criada, p.rec from mesas m left join partidas p on p.id = 'mesa-' || m.id order by m.criada`, T = {};
  for (const x of r) {
    if (/teste/i.test(x.apelido || '')) continue;
    const z = T[x.mv] = T[x.mv] || { versao: x.mv, primeira: x.criada, ultima: x.criada, partidas: 0, vitorias: 0, semFim: 0, maos: 0, pontosPro: 0, pontosContra: 0, pediu: 0, correram: 0, pagaram: 0, ganhouPago: 0, pediramDele: 0, correu: 0, pagou: 0, ganhouPagando: 0, maosDe6ouMais: 0, saldo6ouMais: 0 };
    z.ultima = x.criada; if (!x.fim || !x.rec) { z.semFim++; continue; }
    z.partidas++; if (x.rec.winner === 1) z.vitorias++;
    for (const h of x.rec.hands) {
      if (h.winner == null) continue; z.maos++; z[h.winner === 1 ? 'pontosPro' : 'pontosContra'] += h.points;
      if (h.points >= 6) { z.maosDe6ouMais++; z.saldo6ouMais += (h.winner === 1 ? 1 : -1) * h.points; }
      const i = h.events.findIndex(e => e.t === 'raise'); if (i < 0) continue; const c = (h.events[i + 1] || {}).t === 'run', g = h.winner === 1;
      if (h.events[i].p === 1) { z.pediu++; if (c) z.correram++; else { z.pagaram++; if (g) z.ganhouPago++; } } else { z.pediramDele++; if (c) z.correu++; else { z.pagou++; if (g) z.ganhouPagando++; } }
    }
  }
  const L = Object.values(T).sort((a, b) => a.versao - b.versao); for (const z of L) if (z.partidas) { z.aproveitamento = Math.round(100 * z.vitorias / z.partidas); z.faixaProvavel = faixa(z.vitorias, z.partidas); }
  fs.writeFileSync(R + '/metricas-versoes.json', JSON.stringify({ geradoEm: new Date().toISOString(), versoes: L }, null, 1));
  const p = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
  console.log('| Versão | Partidas | Vitórias | % | Faixa provável | Mãos | Pede truco | Correm dele | Ganha quando pagam | Corre do truco | Ganha quando paga | Saldo em mãos de 6+ |\n|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const z of L) if (z.partidas) console.log(`| ${z.versao} | ${z.partidas} | ${z.vitorias} | ${z.aproveitamento}% | ${z.faixaProvavel.join('–')} | ${z.maos} | ${p(z.pediu, z.maos)} | ${p(z.correram, z.pediu)} | ${p(z.ganhouPago, z.pagaram)} | ${p(z.correu, z.pediramDele)} | ${p(z.ganhouPagando, z.pagou)} | ${z.saldo6ouMais > 0 ? '+' : ''}${z.saldo6ouMais} |`);
  console.log(L.reduce((s, z) => s + z.partidas, 0) + ' partidas terminadas');
})().catch(e => { console.error('falhou: ' + e.message); process.exit(1); });
