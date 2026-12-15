/* POST /api/login { email, senha } -> { ok, passe }   ·   GET /api/login -> { admin: true|false } */
const { passe, ehAdmin, confere } = require('./_auth.js');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ admin: ehAdmin(req) });
  if (req.method !== 'POST') return res.status(405).json({ erro: 'método não aceito' });
  const b = req.body || {};
  if (confere(b.email, b.senha)) return res.status(200).json({ ok: true, passe: passe() });
  await new Promise(r => setTimeout(r, 1200)); // atrasa tentativas em série
  res.status(401).json({ erro: 'e-mail ou senha incorretos' });
};
