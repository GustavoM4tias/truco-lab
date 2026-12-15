const { preparar } = require('./_db.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const q = await preparar();
    if (!q) return res.status(503).json({ ok: false, erro: 'sem banco' });
    const r = await q`select count(*)::int as n from partidas`;
    res.status(200).json({ ok: true, hospedado: true, partidas: r[0].n });
  } catch (e) { res.status(503).json({ ok: false, erro: String(e.message || e) }); }
};
