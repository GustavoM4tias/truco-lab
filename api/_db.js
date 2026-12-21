/* Banco (Neon/Postgres) das funções hospedadas. Sem DATABASE_URL, as funções respondem 503
 * e a página volta a guardar as partidas só no navegador. */
const { neon } = require('@neondatabase/serverless');
let sql = null, pronto = null;
function db() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return null;
  if (!sql) sql = neon(url);
  return sql;
}
async function preparar() {
  const q = db();
  if (!q) return null;
  if (!pronto) pronto = (async () => {
    await q`create table if not exists partidas (
      id text primary key, ts timestamptz not null default now(), jogador text, tipo text not null default 'jogo',
      conferida boolean not null default false, rec jsonb not null)`;
    await q`create index if not exists partidas_jogador on partidas (jogador, ts desc)`;
    await q`create table if not exists mesas (
      id text primary key, criada timestamptz not null default now(), atualizada timestamptz not null default now(),
      apelido text, fim boolean not null default false, estado jsonb not null)`;
    await q`create table if not exists perfis (
      apelido text primary key, atualizado timestamptz not null default now(), dados jsonb not null)`;
    await q`create table if not exists mesa_log (
      n bigserial primary key, ts timestamptz not null default now(), mesa text, acao text, status int, ms int, erro text, corpo jsonb)`;
    await q`create index if not exists mesa_log_ts on mesa_log (ts desc)`;
  })().catch(e => { pronto = null; throw e; });
  await pronto;
  return q;
}
const limpo = (s, n = 24) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) || null;
module.exports = { preparar, limpo };
