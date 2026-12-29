/* Painel do Histórico via API (só leitura, só administrador). Fica separado de /api/mesa para nunca atrasar uma partida em andamento.
 * GET /api/mesas                       todas as mesas, resumidas: [id, apelido, versão, início, fim?, placar adv, placar mestre, vencedor, mãos, segundos sem lance] e o limite em segundos para a mesa contar como interrompida
 * GET /api/mesas?vivas=1[&ver=<id>]    mesas em andamento agora (e as que acabaram há pouco); `ver` traz também a mesa pedida com todos os lances
 * GET /api/mesas?vivas=1&pulso=<p>    a mesma coisa; se nada mudou desde o `pulso` da resposta anterior, devolve só { igual: true, pulso } (uma consulta leve)
 * GET /api/mesas?partida=<id>          registro completo de uma partida terminada
 * GET /api/mesas?exportar=<versão>     registros completos das partidas terminadas de uma versão do Mestre */
require('../mestre-tabela.js');
const P = require('../mesas-painel.js');
const { preparar } = require('./_db.js');
const { ehAdmin } = require('./_auth.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method !== 'GET') return res.status(405).json({ erro: 'método não aceito' });
    if (!ehAdmin(req)) return res.status(401).json({ erro: 'só o administrador vê o histórico' });
    const q = await preparar();
    if (!q) return res.status(503).json({ erro: 'sem banco' });
    const p = req.query || {}, id = x => String(x || '').slice(0, 20);
    if (p.partida) {
      const r = await q`select rec from partidas where id = ${'mesa-' + id(p.partida)} and tipo = 'mesa'`;
      return r.length ? res.status(200).json(r[0].rec) : res.status(404).json({ erro: 'partida não encontrada' });
    }
    if (p.exportar) {
      const r = await q`select p.rec from mesas m join partidas p on p.id = 'mesa-' || m.id where m.fim and coalesce((m.estado->>'mv')::float8, 1) = ${Number(p.exportar) || 0} order by m.criada`;
      return res.status(200).json(r.map(x => x.rec));
    }
    if (p.vivas) {
      const ver = id(p.ver), jan = P.JANELA / 1000, fim = P.RECENTE / 1000;
      /* pulso: muda a cada lance, mesa nova ou fim de partida. Sai antes de ler e refazer as mesas quando a tela já está em dia */
      const s = await q`select count(*) filter (where fim)::int as n, extract(epoch from max(atualizada))::text as u from mesas`, pulso = `${s[0].n}-${s[0].u}-${ver}`;
      if (p.pulso === pulso) return res.status(200).json({ igual: true, pulso });
      const mesas = await
        q`select estado, criada, atualizada, extract(epoch from now() - atualizada)::float8 as parada from mesas
          where id = ${ver} or (not fim and atualizada > now() - make_interval(secs => ${jan})) or (fim and atualizada > now() - make_interval(secs => ${fim}))
          order by criada limit 24`;
      return res.status(200).json({ pulso, terminadas: s[0].n, mesas: mesas.map(m => P.viva(m.estado, { criada: +new Date(m.criada), atualizada: +new Date(m.atualizada), parada: m.parada, ver })) });
    }
    const r = await q`select m.id, m.apelido, coalesce((m.estado->>'mv')::float8, 1) as mv, m.criada, m.fim, p.rec->'final' as final, (p.rec->>'winner')::int as winner,
      jsonb_array_length(m.estado->'maos') as maos, extract(epoch from now() - m.atualizada)::float8 as parada from mesas m left join partidas p on p.id = 'mesa-' || m.id order by m.criada desc limit 20000`;
    res.status(200).json({ versao: P.VERSAO, noAr: P.NO_AR, limite: P.JANELA / 1000, mesas: r.map(m => [m.id, m.apelido, m.mv, +new Date(m.criada), m.fim ? 1 : 0, m.final ? m.final[0] : null, m.final ? m.final[1] : null, m.winner, m.maos, Math.max(0, Math.round(m.parada))]) });
  } catch (e) { res.status(500).json({ erro: String(e.message || e) }); }
};
