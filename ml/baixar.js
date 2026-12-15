/* Baixa as partidas da versão hospedada (banco) para dados/partidas-online.jsonl.
 * Uso: node ml/baixar.js
 * Traz tudo: partidas jogadas no site e as do Modo Mesa (kind "mesa"). Lê direto do banco. */
const fs = require('fs'), path = require('path');
(async () => {
  // lê direto do banco, com a chave que a Vercel gravou em plataforma/.env.local (fora do git)
  const env = path.join(__dirname, '..', 'plataforma', '.env.local');
  fs.readFileSync(env, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
  const { neon } = require('../plataforma/node_modules/@neondatabase/serverless');
  const q = neon(process.env.DATABASE_URL);
  const novas = (await q`select rec from partidas order by ts`).map(r => r.rec), arq = path.join(__dirname, '..', 'dados', 'partidas-online.jsonl');
  const ja = new Map();
  if (fs.existsSync(arq)) for (const l of fs.readFileSync(arq, 'utf8').split('\n')) if (l.trim()) { const x = JSON.parse(l); ja.set(x.id, x); }
  const antes = ja.size;
  for (const x of novas) ja.set(x.id, x);
  fs.writeFileSync(arq, [...ja.values()].map(x => JSON.stringify(x)).join('\n') + '\n');
  const porJog = {};
  for (const x of ja.values()) { const k = (x.jogador || 'sem apelido') + (x.kind === 'mesa' ? ' (mesa)' : ''); porJog[k] = (porJog[k] || 0) + 1; }
  console.log(`${ja.size} partidas no arquivo (${ja.size - antes} novas)`);
  for (const [k, n] of Object.entries(porJog)) console.log('  ' + k + ': ' + n);
})().catch(e => { console.error('falhou: ' + e.message); process.exit(1); });
