/* Conta de administrador da versão hospedada. Nada de senha no código: tudo vem das variáveis do projeto.
 *   ADMIN_EMAILS  e-mails aceitos, separados por vírgula
 *   ADMIN_SENHA   "sal:hash" (scrypt) da senha
 *   ADMIN_SEGREDO chave que assina o passe de entrada (vale 30 dias) */
const crypto = require('crypto');
const DIAS = 30;
const assinar = exp => crypto.createHmac('sha256', process.env.ADMIN_SEGREDO || '').update('admin:' + exp).digest('hex');
function passe() { const exp = Date.now() + DIAS * 864e5; return exp + '.' + assinar(exp); }
function ehAdmin(req) {
  if (!process.env.ADMIN_SEGREDO) return false;
  const m = /^Bearer\s+(\d+)\.([0-9a-f]{64})$/.exec(String((req.headers || {}).authorization || ''));
  if (!m || Number(m[1]) < Date.now()) return false;
  const a = Buffer.from(m[2], 'hex'), b = Buffer.from(assinar(m[1]), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function confere(email, senha) {
  const emails = String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  const [sal, hash] = String(process.env.ADMIN_SENHA || '').split(':');
  if (!emails.length || !sal || !hash || !process.env.ADMIN_SEGREDO) return false;
  const h = crypto.scryptSync(String(senha || ''), sal, 32), alvo = Buffer.from(hash, 'hex');
  const okSenha = h.length === alvo.length && crypto.timingSafeEqual(h, alvo);
  return emails.includes(String(email || '').toLowerCase().trim()) && okSenha;
}
module.exports = { passe, ehAdmin, confere };
