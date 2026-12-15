/* Do bruto ao derivado: lê dados/, limpa, monta a tabela de decisões e escreve o relatório.
 * Uso: node ml/relatorio.js [max_partidas_de_selfplay=3000] [--antigas]
 * Saída (pode apagar e gerar de novo quando quiser; o bruto nunca é alterado):
 *   dados/derivados/decisoes.csv     uma linha por decisão
 *   dados/derivados/RELATORIO.md     limpeza, perfis, confrontos, sorteio, outliers
 */
const fs = require('fs');
const path = require('path');
const A = require('../plataforma/analise.js');

const root = path.join(__dirname, '..');
const DADOS = path.join(root, 'dados'), SELF = path.join(DADOS, 'selfplay'), OUT = path.join(DADOS, 'derivados');
const MAX = Number(process.argv.find(a => /^\d+$/.test(a))) || 3000;
const antigas = process.argv.includes('--antigas');

let quebradas = 0;
function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (e) { quebradas++; }
  }
  return out;
}
let recs = readJsonl(path.join(DADOS, 'partidas.jsonl'));
const jogadas = recs.length;
if (fs.existsSync(SELF)) {
  let sp = [];
  for (const f of fs.readdirSync(SELF).filter(f => f.endsWith('.jsonl')).sort().reverse()) { sp = sp.concat(readJsonl(path.join(SELF, f))); if (sp.length >= MAX) break; }
  recs = recs.concat(sp.slice(0, MAX));
}
const t0 = Date.now();
const an = A.analyze(recs, { incluirAntigas: antigas });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'decisoes.csv'), '﻿' + A.toCSV(an.rows));

const pct = (x, d = 0) => x == null ? '—' : (x * 100).toFixed(d) + '%';
const ic = w => w.n ? `${pct(w.p)} (${pct(w.lo)}–${pct(w.hi)})` : '—';
const q = an.quality, d = an.deck;
const md = [];
md.push('# Relatório de dados do Truco Lab', '', `Gerado em ${new Date().toLocaleString('pt-BR')} por \`ml/relatorio.js\`. Arquivo derivado: pode ser apagado e gerado de novo.`, '');
md.push('## 1. Limpeza', '',
  `- Partidas lidas: **${q.total}** (${jogadas} jogadas/assistidas, ${q.total - jogadas} simuladas)`,
  `- Usadas: **${q.usadas}** · decisões: **${an.rows.length}**`,
  `- Fora: ${q.duplicadas} repetidas, ${q.corrompidas} corrompidas, ${antigas ? 0 : q.regrasAntigas} das regras antigas, ${quebradas} linhas ilegíveis`,
  `- Abandonadas: ${q.abandonadas} (contam nas decisões, não nas vitórias)`,
  `- Semente conferida em ${d.seedOk}; não confere em ${d.seedBad}; sem semente em ${d.noSeed}`, '');
if (q.erros.length) md.push('Corrompidas:', ...q.erros.slice(0, 20).map(e => `- ${e.partida}: ${e.erro}`), '');
md.push('## 2. Perfis', '',
  '| Jogador | Partidas | Vitórias (IC 95%) | Mãos | Pede truco | Blefe | Pede c/ mão forte | Aceita | Corre | Aumenta | Abre com a maior | Armadilha | Coberta | Joga a mão de onze |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...an.profiles.map(p => `| ${p.quem} | ${p.partidas} | ${ic(p.vitoria)} | ${p.maos} | ${pct(p.truco)} (${p.trucoPed}/${p.trucoOp}) | ${pct(p.blefe)} | ${pct(p.trucoForte)} | ${pct(p.aceita)} | ${pct(p.corre)} | ${pct(p.aumenta)} | ${pct(p.abreAlta)} | ${pct(p.armadilha)} | ${pct(p.coberta)} | ${pct(p.onzeJoga)} |`), '',
  `Blefe = pedido com menos de ${pct(A.BLEFE_MAX)} de chance de ganhar a mão. Mão forte = ${pct(A.FORTE_MIN)} ou mais.`, '');
md.push('## 3. Confrontos', '', '| A | B | Partidas | Vitórias de A (IC 95%) | Leitura |', '|---|---|---|---|---|',
  ...an.matches.map(t => `| ${t.a} | ${t.b} | ${t.n} | ${ic(t.ic)} | ${t.ic.lo > 0.5 ? t.a + ' é melhor' : t.ic.hi < 0.5 ? t.b + ' é melhor' : 'não dá para dizer'} |`), '');
md.push('## 4. Sorteio', '', `Qui-quadrado dos valores das cartas em ${d.hands} mãos: **${d.chi2.toFixed(1)}** (suspeito acima de ${d.limite5}). ${d.suspeito ? '**Fora do esperado.**' : 'Dentro do esperado.'}`, '',
  '| Jogador | Mãos | Manilhas por mão | Esperado | z |', '|---|---|---|---|---|',
  ...d.manilhas.map(s => `| ${s.quem} | ${s.maos} | ${s.media.toFixed(3)} | ${s.esperado.toFixed(3)} | ${s.z.toFixed(2)} |`), '');
md.push('## 5. Decisões atípicas (últimas)', '', '| Jogador | Partida | Mão | Ação | Chance de ganhar | Motivo |', '|---|---|---|---|---|---|',
  ...an.atypical.map(o => `| ${o.quem} | ${o.partida} | ${o.mao_no} | ${o.acao} | ${o.p_ganhar === '' ? '—' : pct(o.p_ganhar)} | ${o.motivo} |`), '');
fs.writeFileSync(path.join(OUT, 'RELATORIO.md'), md.join('\n'));
console.log(`${q.usadas} partidas, ${an.rows.length} decisões em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('gravado: dados/derivados/decisoes.csv e dados/derivados/RELATORIO.md');
