/* Modo Mesa pela API — o protocolo está descrito no topo de ../mesa.js.
 * POST /api/mesa  { acao:'nova', apelido, comeca }  -> cria a mesa e devolve { id, ... }
 * POST /api/mesa  { id, acao:'mao'|'carta'|'truco'|'aceito'|'corro'|'desisto'|'vou', ... }
 * GET  /api/mesa?id=<id>   acompanha uma mesa (mesma resposta, sem mudar nada)
 * GET  /api/mesa           últimas mesas */
require('../mestre-tabela.js');
const Mesa = require('../mesa.js');
const { VERSAO } = require('../mestre.js');
const ANTIGA = 'mesa de uma versão do Mestre que saiu do ar; comece uma nova'; // versões 13 a 21.3: o motor delas não está mais no site
const { preparar, limpo } = require('./_db.js');
const { ehAdmin } = require('./_auth.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type, authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  /* Diário da API (tabela mesa_log): toda chamada que muda a mesa e toda chamada que deu erro ou demorou. Serve para achar
   * quedas: o que chegou, quando, quanto levou e o que respondeu. O diário nunca derruba a resposta. */
  const t0 = Date.now(); let q = null, mesaId = null;
  const fim = async (status, corpo) => {
    const ms = Date.now() - t0, b = req.body || {}, post = req.method === 'POST';
    if (q && (post || status >= 400 || ms > 3000)) {
      try {
        const id = String(mesaId || b.id || (req.query || {}).id || '').slice(0, 20) || null, ruim = status >= 400 || ms > 3000;
        const guarda = ruim ? JSON.stringify({ metodo: req.method, corpo: JSON.stringify(b).slice(0, 600), agente: String((req.headers || {})['user-agent'] || '').slice(0, 120) }) : null;
        await q`insert into mesa_log (mesa, acao, status, ms, erro, corpo) values (${id}, ${limpo(post ? b.acao : 'consulta', 16)}, ${status}, ${ms}, ${status >= 400 ? String(corpo.erro || '').slice(0, 300) : null}, ${guarda}::jsonb)`;
      } catch (e) { /* o diário falhar não pode atrapalhar a partida */ }
    }
    return res.status(status).json(corpo);
  };
  try {
    q = await preparar();
    if (!q) return fim(503, { erro: 'sem banco' });
    const ler = async id => { const r = await q`select estado from mesas where id = ${String(id || '').slice(0, 20)}`; return r.length ? r[0].estado : null; };
    if (req.method === 'GET') {
      const id = (req.query || {}).id;
      if (!id && !ehAdmin(req)) return fim(401, { erro: 'só o administrador lista as mesas' });
      if (!id) return fim(200, await q`select id, apelido, fim, criada, atualizada from mesas order by atualizada desc limit 30`);
      const st = await ler(id);
      if (!st) return fim(404, { erro: 'mesa não encontrada' });
      if (st.mv > VERSAO) return fim(400, { erro: ANTIGA });
      return fim(200, Mesa.foto(st).foto);
    }
    if (req.method !== 'POST') return fim(405, { erro: 'método não aceito' });
    const b = req.body || {};
    const nova = String(b.acao || '').toLowerCase() === 'nova';
    const st = nova ? null : await ler(b.id);
    if (!nova && !st) return fim(404, { erro: 'mesa não encontrada' });
    if (st && st.mv > VERSAO) return fim(400, { erro: ANTIGA });
    let r;
    try { r = Mesa.aplicar(st, b); } catch (e) { return fim(400, { erro: String(e.message || e) }); }
    const e = r.estado, js = JSON.stringify(e);
    await q`insert into mesas (id, apelido, fim, estado) values (${e.id}, ${limpo(e.apelido)}, ${r.foto.fim}, ${js}::jsonb)
      on conflict (id) do update set estado = excluded.estado, fim = excluded.fim, atualizada = now()`;
    if (r.registro) {
      const g = r.registro, ts = new Date(g.ts).toISOString();
      await q`insert into partidas (id, ts, jogador, tipo, conferida, rec) values (${g.id}, ${ts}, ${limpo(g.jogador)}, 'mesa', true, ${JSON.stringify(g)}::jsonb)
        on conflict (id) do update set rec = excluded.rec`;
    }
    mesaId = e.id;
    return fim(200, r.foto);
  } catch (e) { return fim(500, { erro: String(e.message || e) }); }
};
