/* Diário da API da mesa (tabela mesa_log): o que chegou ao servidor, quando, quanto levou e o que respondeu.
 *   node ml/diario.js            erros e chamadas lentas das últimas 24 h + resumo por mesa
 *   node ml/diario.js <id>       todas as chamadas de uma mesa, em ordem
 *   node ml/diario.js --horas 3  muda a janela
 * Buraco grande entre duas chamadas da mesma mesa = o pedido não chegou ao servidor (queda do lado de quem chama). */
const fs = require('fs'), path = require('path');
fs.readFileSync(path.join(__dirname, '..', 'plataforma', '.env.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
const { neon } = require('../plataforma/node_modules/@neondatabase/serverless');
const hora = d => new Date(d).toLocaleTimeString('pt-BR');
(async () => {
  const sql = neon(process.env.DATABASE_URL), a = process.argv.slice(2), ih = a.indexOf('--horas'), horas = ih >= 0 ? +a[ih + 1] : 24, id = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--horas');
  if (id) {
    const r = await sql`select * from mesa_log where mesa = ${id} order by n`; let ant = null;
    for (const x of r) { const gap = ant ? Math.round((new Date(x.ts) - ant) / 1000) : 0; ant = new Date(x.ts); console.log(hora(x.ts), String(x.acao).padEnd(9), x.status, String(x.ms).padStart(5) + 'ms', gap > 60 ? `(parado ${gap}s antes)` : '', x.erro || ''); }
    return;
  }
  const r = await sql`select * from mesa_log where ts > now() - (${horas} || ' hours')::interval order by n`;
  const ruins = r.filter(x => x.status >= 400 || x.ms > 3000);
  console.log(`últimas ${horas} h: ${r.length} chamadas registradas, ${ruins.length} com erro ou lentas (mais de 3 s)`);
  for (const x of ruins) console.log(hora(x.ts), x.mesa || '-', String(x.acao).padEnd(9), x.status, x.ms + 'ms', x.erro || '', x.corpo ? JSON.stringify(x.corpo).slice(0, 260) : '');
  const g = {}; for (const x of r) if (x.mesa) (g[x.mesa] = g[x.mesa] || []).push(x);
  console.log('\npor mesa:');
  for (const k of Object.keys(g)) { const v = g[k]; let buraco = 0; for (let i = 1; i < v.length; i++) buraco = Math.max(buraco, (new Date(v[i].ts) - new Date(v[i - 1].ts)) / 1000); console.log(k, hora(v[0].ts), 'a', hora(v[v.length - 1].ts), 'chamadas', v.length, 'erros', v.filter(x => x.status >= 400).length, 'pior', Math.max(...v.map(x => x.ms)) + 'ms', 'maior pausa', Math.round(buraco) + 's'); }
})().catch(e => console.log('ERRO', e.message));
