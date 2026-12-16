/* GET /api/perfil?apelido=Fulano   o que o Mestre já observou desse jogador (10 contadores, sem cartas nem partidas).
 * Sem perfil próprio, devolve o perfil geral de todos os jogadores (de: 'todos'). */
const { preparar, limpo } = require('./_db.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const q = await preparar();
    if (!q) return res.status(503).json({ erro: 'sem banco' });
    const ap = (limpo((req.query || {}).apelido) || '').toLowerCase();
    const rows = await q`select apelido, dados from perfis where apelido = ${ap} or apelido = '*'`;
    const meu = rows.find(r => r.apelido === ap && ap !== '*'), todos = rows.find(r => r.apelido === '*');
    res.status(200).json(meu ? { de: 'apelido', perfil: meu.dados } : todos ? { de: 'todos', perfil: todos.dados } : { de: null, perfil: null });
  } catch (e) { res.status(500).json({ erro: String(e.message || e) }); }
};
