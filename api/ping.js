const { preparar } = require('./_db.js');
const { ehAdmin } = require('./_auth.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const q = await preparar();
    if (!q) return res.status(503).json({ ok: false, erro: 'sem banco' });
    const r = await q`select count(*)::int as n from partidas`;
    const admin = ehAdmin(req);
    res.status(200).json(admin ? { ok: true, hospedado: true, admin, partidas: r[0].n } : { ok: true, hospedado: true, admin });
  } catch (e) { res.status(503).json({ ok: false, erro: String(e.message || e) }); }
};
