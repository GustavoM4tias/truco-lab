/* Banco (Neon/Postgres) das funções hospedadas. Sem DATABASE_URL, as funções respondem 503
 * e a página volta a guardar as partidas só no navegador. */
const { neon, neonConfig } = require('@neondatabase/serverless');
/* Conexão com o banco que falha é tentada de novo aqui mesmo (até 4 vezes, sem passar de ~5 s), em vez de devolver erro 500 e esperar
 * quem chamou repetir. Só vale para falha de conexão: resposta de erro do banco volta como está. Tudo o que a API grava pode ser
 * repetido sem duplicar partida. Se esgotar, por 3 s ninguém insiste (o diário do erro não pode atrasar a resposta). */
const TENTATIVAS = 4, TETO = 4000, PAUSA = [100, 300, 700];
let esgotou = 0;
async function buscar(url, op) {
  const t0 = Date.now(), n = t0 - esgotou < 3000 ? 1 : TENTATIVAS;
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, op); if (i > 1) console.warn('banco: conectou na tentativa ' + i + ', em ' + (Date.now() - t0) + ' ms'); return r; }
    catch (e) {
      const c = e && e.cause; console.warn('banco: falha de conexão ' + i + ': ' + String((c && (c.code || c.message)) || (e && e.message) || e));
      if (i >= n || Date.now() - t0 > TETO) { if (n > 1) esgotou = Date.now(); throw e; }
      await new Promise(ok => setTimeout(ok, PAUSA[i - 1]));
    }
  }
}
neonConfig.fetchFunction = buscar;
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
