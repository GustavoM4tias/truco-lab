/* GET  /api/partidas?jogador=Fulano&limite=200   partidas jogadas no site (sem as do Modo Mesa)
 * GET  /api/partidas?fonte=mesa                  só as do Modo Mesa / API
 * GET  /api/partidas?todos=1&desde=<ms>          tudo, inclusive Modo Mesa (para o estudo)
 * POST /api/partidas  (um registro ou uma lista) grava; a partida é refeita no servidor para conferir */
const E = require('../engine.js');
const { preparar, limpo } = require('./_db.js');
const { ehAdmin } = require('./_auth.js');
const M = require('../mestre.js');
/* memória do Mestre: soma ao perfil do apelido (e ao perfil geral '*') o que ele observou nesta partida */
async function lembrar(q, r, jog) {
  const seat = (r.players || []).findIndex(p => p && p.id === 'mestre');
  if (seat < 0 || r.kind !== 'humano' || r.abandoned) return;
  const delta = M.perfilDoRegistro(r, seat);
  for (const ap of (jog ? [jog.toLowerCase(), '*'] : ['*'])) {
    const cur = await q`select dados from perfis where apelido = ${ap}`;
    const novo = M.juntar(cur.length ? cur[0].dados : null, delta, ap === '*' ? 0.97 : 0.9);
    await q`insert into perfis (apelido, dados) values (${ap}, ${JSON.stringify(novo)}::jsonb)
      on conflict (apelido) do update set dados = excluded.dados, atualizado = now()`;
  }
}
const valido = r => r && typeof r.id === 'string' && r.id.length <= 80 && Array.isArray(r.hands) && r.hands.length <= 80 && Array.isArray(r.names);
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const q = await preparar();
    if (!q) return res.status(503).json({ erro: 'sem banco' });
    if (req.method === 'GET') {
      const p = req.query || {};
      if (p.fonte === 'selfplay') return res.status(200).json([]);
      const lim = Math.max(1, Math.min(5000, Number(p.limite) || (p.todos ? 5000 : 200)));
      const desde = new Date(Number(p.desde) || 0).toISOString(), jog = limpo(p.jogador);
      if (!ehAdmin(req)) return res.status(401).json({ erro: 'só o administrador vê o histórico' });
      const rows = p.todos
        ? await q`select rec from partidas where ts > ${desde} order by ts desc limit ${lim}`
        : p.fonte === 'mesa'
          ? await q`select rec from partidas where tipo = 'mesa' order by ts desc limit ${lim}`
        : jog
          ? await q`select rec from partidas where tipo <> 'mesa' and jogador = ${jog} order by ts desc limit ${lim}`
          : await q`select rec from partidas where tipo <> 'mesa' order by ts desc limit ${lim}`;
      return res.status(200).json(rows.map(r => r.rec).reverse());
    }
    if (req.method === 'POST') {
      const b = req.body, lista = (Array.isArray(b) ? b : [b]).filter(valido).slice(0, 60);
      let gravadas = 0;
      for (const r of lista) {
        if (JSON.stringify(r).length > 400000) continue;
        let ok = false;
        try { ok = E.verifyRecord(r).ok && E.replay(r).ok; } catch (e) { ok = false; }
        const jog = limpo(r.jogador), ts = new Date(Number(r.ts) || Date.now()).toISOString();
        const ins = await q`insert into partidas (id, ts, jogador, tipo, conferida, rec)
          values (${r.id}, ${ts}, ${jog}, 'jogo', ${ok}, ${JSON.stringify(r)}::jsonb) on conflict (id) do nothing returning id`;
        gravadas += ins.length;
        if (ins.length && ok) { try { await lembrar(q, r, jog); } catch (e) { /* a partida já está gravada; o perfil se refaz com ml/perfis.js */ } }
      }
      return res.status(200).json({ ok: true, gravadas });
    }
    res.status(405).json({ erro: 'método não aceito' });
  } catch (e) { res.status(500).json({ erro: String(e.message || e) }); }
};
