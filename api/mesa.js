/* Modo Mesa pela API — o protocolo está descrito no topo de ../mesa.js.
 * POST /api/mesa  { acao:'nova', apelido, comeca }  -> cria a mesa e devolve { id, ... }
 * POST /api/mesa  { id, acao:'mao'|'carta'|'truco'|'aceito'|'corro'|'desisto'|'vou'|'revelar'|'desfazer', ... }
 * GET  /api/mesa?id=<id>   acompanha uma mesa (mesma resposta, sem mudar nada)
 * GET  /api/mesa           últimas mesas */
require('../mestre-tabela.js');
const Mesa = require('../mesa.js');
const { preparar, limpo } = require('./_db.js');
const { ehAdmin } = require('./_auth.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type, authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const q = await preparar();
    if (!q) return res.status(503).json({ erro: 'sem banco' });
    const ler = async id => { const r = await q`select estado from mesas where id = ${String(id || '').slice(0, 20)}`; return r.length ? r[0].estado : null; };
    if (req.method === 'GET') {
      const id = (req.query || {}).id;
      if (!id && !ehAdmin(req)) return res.status(401).json({ erro: 'só o administrador lista as mesas' });
      if (!id) return res.status(200).json(await q`select id, apelido, fim, criada, atualizada from mesas order by atualizada desc limit 30`);
      const st = await ler(id);
      if (!st) return res.status(404).json({ erro: 'mesa não encontrada' });
      return res.status(200).json(Mesa.foto(st).foto);
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'método não aceito' });
    const b = req.body || {};
    const nova = String(b.acao || '').toLowerCase() === 'nova';
    const st = nova ? null : await ler(b.id);
    if (!nova && !st) return res.status(404).json({ erro: 'mesa não encontrada' });
    let r;
    try { r = Mesa.aplicar(st, b); } catch (e) { return res.status(400).json({ erro: String(e.message || e) }); }
    const e = r.estado, js = JSON.stringify(e);
    await q`insert into mesas (id, apelido, fim, estado) values (${e.id}, ${limpo(e.apelido)}, ${r.foto.fim}, ${js}::jsonb)
      on conflict (id) do update set estado = excluded.estado, fim = excluded.fim, atualizada = now()`;
    if (r.registro) {
      const g = r.registro, ts = new Date(g.ts).toISOString();
      await q`insert into partidas (id, ts, jogador, tipo, conferida, rec) values (${g.id}, ${ts}, ${limpo(g.jogador)}, 'mesa', true, ${JSON.stringify(g)}::jsonb)
        on conflict (id) do update set rec = excluded.rec`;
    } else await q`delete from partidas where id = ${'mesa-' + e.id}`; // desfez o último lance de uma partida encerrada
    res.status(200).json(r.foto);
  } catch (e) { res.status(500).json({ erro: String(e.message || e) }); }
};
