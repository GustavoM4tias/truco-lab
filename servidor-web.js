/* Truco Lab hospedado como um processo só (Railway). Serve a página e as mesmas funções de api/ que rodavam na Vercel.
 * Sem tarefa de fundo e sem conexão aberta com o banco: parado, não gasta nada e o serviço pode dormir. */
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const ARQUIVOS = ['index.html', 'style.css', 'engine.js', 'bots.js', 'mestre-tabela.js', 'mestre.js', 'analise.js', 'voz.js', 'app.js', 'historico-api.js'];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const ROTAS = ['login', 'mesa', 'mesas', 'partidas', 'perfil', 'ping'];
const LIMITE = 4.5 * 1024 * 1024; // o mesmo teto de corpo da Vercel
const prontos = new Map(), funcoes = new Map();

function arquivo(nome) { // lido e compactado uma vez só
  if (!prontos.has(nome)) {
    const b = fs.readFileSync(path.join(__dirname, nome));
    prontos.set(nome, { b, gz: zlib.gzipSync(b, { level: 9 }), etag: '"' + crypto.createHash('sha1').update(b).digest('hex').slice(0, 16) + '"' });
  }
  return prontos.get(nome);
}
function lerCorpo(req) {
  return new Promise((ok, nao) => {
    const partes = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > LIMITE) { nao(Object.assign(new Error('corpo grande demais'), { status: 413 })); req.resume(); } else partes.push(c); });
    req.on('end', () => {
      const t = Buffer.concat(partes).toString('utf8'); if (!t) return ok(undefined);
      if (!/json/i.test(req.headers['content-type'] || '')) return ok(t);
      try { ok(JSON.parse(t)); } catch (e) { nao(Object.assign(new Error('JSON inválido'), { status: 400 })); }
    });
    req.on('error', nao);
  });
}
const servidor = http.createServer(async (req, res) => {
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { if (!res.getHeader('content-type')) res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res; };
  try {
    const url = new URL(req.url, 'http://x'), rota = url.pathname;
    if (rota === '/saude') return res.status(200).json({ ok: true });
    if (rota.startsWith('/api/')) {
      const nome = rota.slice(5).replace(/\/$/, '');
      if (!ROTAS.includes(nome)) return res.status(404).json({ erro: 'não existe' });
      req.query = Object.fromEntries(url.searchParams);
      req.body = await lerCorpo(req);
      if (!funcoes.has(nome)) funcoes.set(nome, require('./api/' + nome + '.js'));
      return await funcoes.get(nome)(req, res);
    }
    const nome = rota === '/' ? 'index.html' : rota.slice(1);
    if (!ARQUIVOS.includes(nome) || !['GET', 'HEAD'].includes(req.method)) return res.status(404).json({ erro: 'não existe' });
    const a = arquivo(nome), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.setHeader('content-type', TIPOS[path.extname(nome)]); res.setHeader('cache-control', 'public, max-age=0, must-revalidate');
    res.setHeader('etag', a.etag); res.setHeader('vary', 'accept-encoding');
    if (req.headers['if-none-match'] === a.etag) return res.status(304).end();
    if (gz) res.setHeader('content-encoding', 'gzip');
    const corpo = gz ? a.gz : a.b; res.setHeader('content-length', corpo.length);
    res.end(req.method === 'HEAD' ? undefined : corpo);
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) res.status(e.status || 500).json({ erro: e.status ? e.message : 'erro interno' }); else res.end();
  }
});
servidor.listen(process.env.PORT || 3000, () => console.log('Truco Lab no ar na porta ' + servidor.address().port));
process.on('SIGTERM', () => { servidor.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
