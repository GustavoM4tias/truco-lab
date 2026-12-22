/* Truco Lab — servidor local (sem dependências). Rodar: node servidor.js
 * Serve a plataforma em http://127.0.0.1:8777 e grava as partidas em dados/.
 *   dados/partidas.jsonl        partidas jogadas por humano e partidas assistidas (uma por linha)
 *   dados/selfplay/*.jsonl      partidas simuladas bot × bot
 * Só escuta em 127.0.0.1: nada sai do computador.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const B = require('./plataforma/bots.js');
try { require('./plataforma/mestre.js'); } catch (e) { /* sem o Mestre: segue com os perfis básicos */ }

const PORT = Number(process.env.PORT) || 8777;
const WEB = path.join(__dirname, 'plataforma');
const DADOS = path.join(__dirname, 'dados');
const SELF = path.join(DADOS, 'selfplay');
const ARQ = path.join(DADOS, 'partidas.jsonl');
fs.mkdirSync(SELF, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (e) { /* linha quebrada: ignora, o relatório acusa */ }
  }
  return out;
}
const ids = new Set(readJsonl(ARQ).map(r => r.id));

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function body(req) {
  return new Promise((ok, fail) => {
    let s = '', n = 0;
    req.on('data', c => { n += c.length; if (n > 30e6) { fail(new Error('grande demais')); req.destroy(); } else s += c; });
    req.on('end', () => { try { ok(JSON.parse(s || 'null')); } catch (e) { fail(e); } });
    req.on('error', fail);
  });
}
const validRecord = r => r && typeof r.id === 'string' && Array.isArray(r.hands) && Array.isArray(r.names);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/ping') return send(res, 200, { ok: true, dados: DADOS, partidas: ids.size });

    if (url.pathname === '/api/partidas' && req.method === 'GET') {
      const limite = Number(url.searchParams.get('limite')) || 0;
      if (url.searchParams.get('fonte') === 'selfplay') {
        let all = [];
        const files = fs.readdirSync(SELF).filter(f => f.endsWith('.jsonl')).sort().reverse();
        for (const f of files) { all = all.concat(readJsonl(path.join(SELF, f))); if (limite && all.length >= limite) break; }
        return send(res, 200, limite ? all.slice(0, limite) : all);
      }
      const all = readJsonl(url.searchParams.get('fonte') === 'mesa' ? path.join(DADOS, 'partidas-mesa.jsonl') : ARQ);
      return send(res, 200, limite ? all.slice(-limite) : all);
    }

    if (url.pathname === '/api/perfil') { // memória do Mestre: refeita na hora a partir das partidas gravadas em disco
      const M = require('./plataforma/mestre.js'), ap = (url.searchParams.get('apelido') || '').toLowerCase();
      let meu = null, todos = null;
      for (const r of readJsonl(ARQ)) {
        const seat = (r.players || []).findIndex(p => p && p.id === 'mestre');
        if (seat < 0 || r.kind !== 'humano' || r.abandoned) continue;
        let d; try { d = M.perfilDoRegistro(r, seat); } catch (e) { continue; }
        todos = M.juntar(todos, d, 0.97);
        if (ap && (r.jogador || '').toLowerCase() === ap) meu = M.juntar(meu, d, 0.9);
      }
      return send(res, 200, meu ? { de: 'apelido', perfil: meu } : todos ? { de: 'todos', perfil: todos } : { de: null, perfil: null });
    }

    if (url.pathname === '/api/partidas' && req.method === 'POST') {
      const b = await body(req);
      const list = (Array.isArray(b) ? b : [b]).filter(validRecord).filter(r => !ids.has(r.id));
      for (const r of list) { fs.appendFileSync(ARQ, JSON.stringify(r) + '\n'); ids.add(r.id); }
      return send(res, 200, { ok: true, gravadas: list.length });
    }

    if (url.pathname === '/api/mesas' && req.method === 'GET') { // painel do Histórico via API (só leitura; ver plataforma/api/mesas.js)
      const P = require('./plataforma/mesas-painel.js'), arq = path.join(DADOS, 'mesas.json'), p = url.searchParams, agora = Date.now();
      const todas = Object.values(fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {}), regs = new Map(p.get('vivas') ? [] : readJsonl(path.join(DADOS, 'partidas-mesa.jsonl')).map(r => [r.id, r]));
      if (p.get('partida')) { const r = regs.get('mesa-' + p.get('partida')); return r ? send(res, 200, r) : send(res, 404, { erro: 'partida não encontrada' }); }
      if (p.get('exportar')) return send(res, 200, todas.filter(s => (s.mv || 1) === Number(p.get('exportar')) && regs.has('mesa-' + s.id)).map(s => regs.get('mesa-' + s.id)));
      const hora = s => s.atualizada || s.ts || 0;
      if (p.get('vivas')) return send(res, 200, { terminadas: todas.filter(s => s.fim).length,
        mesas: todas.filter(s => s.id === p.get('ver') || agora - hora(s) < (s.fim ? P.RECENTE : P.JANELA)).map(s => P.viva(s, { criada: s.ts, atualizada: hora(s), parada: (agora - hora(s)) / 1000, ver: p.get('ver') })) });
      return send(res, 200, { versao: P.VERSAO, limite: P.JANELA / 1000, mesas: todas.map(s => { const r = regs.get('mesa-' + s.id), f = (r && r.final) || [null, null]; return [s.id, s.apelido, s.mv || 1, s.ts, r ? 1 : 0, f[0], f[1], r ? r.winner : null, s.maos.length, Math.round((agora - hora(s)) / 1000)]; }).sort((a, b) => b[3] - a[3]) });
    }

    if (url.pathname === '/api/mesa') { // Modo Mesa (mesmo protocolo da versão hospedada; ver plataforma/mesa.js)
      const Mesa = require('./plataforma/mesa.js'), arq = path.join(DADOS, 'mesas.json');
      const todas = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {};
      if (req.method === 'GET') {
        const st = todas[url.searchParams.get('id')];
        return st ? send(res, 200, Mesa.foto(st).foto) : send(res, 404, { erro: 'mesa não encontrada' });
      }
      const b = await body(req) || {};
      const nova = String(b.acao || '').toLowerCase() === 'nova';
      if (!nova && !todas[b.id]) return send(res, 404, { erro: 'mesa não encontrada' });
      let r;
      try { r = Mesa.aplicar(nova ? null : todas[b.id], b); } catch (e) { return send(res, 400, { erro: String(e.message || e) }); }
      todas[r.estado.id] = Object.assign(r.estado, { atualizada: Date.now(), fim: r.foto.fim });
      fs.writeFileSync(arq, JSON.stringify(todas));
      if (r.registro) {
        const am = path.join(DADOS, 'partidas-mesa.jsonl');
        const outras = readJsonl(am).filter(x => x.id !== r.registro.id);
        fs.writeFileSync(am, outras.concat([r.registro]).map(x => JSON.stringify(x)).join('\n') + '\n');
      }
      return send(res, 200, r.foto);
    }

    if (url.pathname === '/api/simular' && req.method === 'POST') {
      const { a, b, n } = await body(req);
      const known = new Set(B.PROFILES.map(p => p.id));
      const N = Math.max(1, Math.min(20000, Number(n) || 0));
      if (!known.has(a) || !known.has(b)) return send(res, 400, { erro: 'bot desconhecido' });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const file = path.join(SELF, `${stamp}_${a}_x_${b}_${N}.jsonl`);
      const wins = [0, 0], pts = [0, 0];
      let hands = 0;
      const t0 = Date.now(), out = fs.openSync(file, 'w');
      for (let i = 0; i < N; i++) {
        const g = B.simulateMatch(a, b, { seed: `${stamp}:${a}:${b}:${i}`, firstMao: i % 2 });
        wins[g.matchWinner]++; pts[0] += g.score[0]; pts[1] += g.score[1]; hands += g.record.hands.length;
        g.record.ts = t0;
        fs.writeSync(out, JSON.stringify(g.record) + '\n');
      }
      fs.closeSync(out);
      return send(res, 200, { a, b, n: N, wins, pts, hands, ms: Date.now() - t0, arquivo: 'dados/selfplay/' + path.basename(file) });
    }

    if (req.method !== 'GET') return send(res, 405, { erro: 'método não aceito' });
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.normalize(path.join(WEB, rel));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'não encontrado', 'text/plain; charset=utf-8');
    send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    send(res, 500, { erro: String(e.message || e) });
  }
});
server.listen(PORT, '127.0.0.1', () => console.log(`Truco Lab em http://127.0.0.1:${PORT}  (dados em ${DADOS})`));
