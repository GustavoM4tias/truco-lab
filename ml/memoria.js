/* Refaz, no banco, a memória do Mestre (tabela `perfis`) a partir de todas as partidas gravadas, e mostra os perfis.
 * Uso: node ml/memoria.js            (lê a chave do banco em plataforma/.env.local) */
const fs = require('fs'), path = require('path');
const PL = path.join(__dirname, '..', 'plataforma');
fs.readFileSync(path.join(PL, '.env.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z_]+)="?(.*?)"?\s*$/); if (m) process.env[m[1]] = m[2]; });
const { neon } = require(path.join(PL, 'node_modules', '@neondatabase', 'serverless'));
const M = require(path.join(PL, 'mestre.js'));
(async () => {
  const q = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  await q`create table if not exists perfis (apelido text primary key, atualizado timestamptz not null default now(), dados jsonb not null)`;
  const rows = await q`select jogador, rec from partidas where tipo <> 'mesa' and conferida order by ts`;
  const P = {};
  for (const { jogador, rec } of rows) {
    const seat = (rec.players || []).findIndex(p => p && p.id === 'mestre');
    if (seat < 0 || rec.kind !== 'humano' || rec.abandoned) continue;
    let d; try { d = M.perfilDoRegistro(rec, seat); } catch (e) { continue; }
    P['*'] = M.juntar(P['*'], d, 0.97);
    if (jogador) { const ap = jogador.toLowerCase(); P[ap] = M.juntar(P[ap], d, 0.9); }
  }
  await q`delete from perfis`;
  for (const [ap, dados] of Object.entries(P)) await q`insert into perfis (apelido, dados) values (${ap}, ${JSON.stringify(dados)}::jsonb)`;
  const pc = (a, b) => a + b > 0 ? Math.round(100 * a / (a + b)) + '%' : '—';
  for (const [ap, p] of Object.entries(P)) console.log(`${(ap === '*' ? 'todos' : ap).padEnd(12)} ${String(p.n).padStart(3)} partidas · corre dos pedidos do Mestre ${pc(p.R, p.A)} (com o Mestre na frente ${pc(p.Rf, p.Af)}) · pede em ${Math.round(100 * p.oppRaises / Math.max(1, p.hands))}% das mãos · blefes pegos ${pc(p.pubW, p.pubL)} · corre do blefe de mão perdida ${pc(p.bF, p.bC)}`);
})();
