/* Baixa todas as mesas do banco (só leitura) para um arquivo novo com a data, sem mexer nos anteriores.
 * Uso: node ml/baixar-mesas.js   -> dados/mesas-AAAA-MM-DD.json */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
fs.readFileSync(R + '/plataforma/.env.local', 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
const { neon } = require(R + '/plataforma/node_modules/@neondatabase/serverless');
(async () => {
  const rows = await neon(process.env.DATABASE_URL)`select id, apelido, criada, estado from mesas order by criada`;
  const f = R + '/dados/mesas-' + new Date().toLocaleDateString('sv-SE') + '.json';
  fs.writeFileSync(f, JSON.stringify(rows.map(r => Object.assign({}, r.estado, { criada: r.criada }))));
  console.log(rows.length + ' mesas em ' + f);
})().catch(e => { console.error('falhou: ' + e.message); process.exit(1); });
