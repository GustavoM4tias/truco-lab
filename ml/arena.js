/* Arena: qualquer jogador contra qualquer outro no motor real, com cartas espelhadas (cada sorteio jogado duas vezes, trocando os lugares).
 * Uso: node ml/arena.js <herói> <adversário> [pares=1000] [núcleos=3] [semente=arena-1]
 * Jogadores: m12 (Mestre versão 12), zap (ZAP_DIR), gente:<pesos.json> (pessoas das mesas reais), estilo:<nome em ml/perfis.js>, v2[:json de ajustes] */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), path = require('path');
const E = require('../plataforma/engine.js');
async function jogador(spec) {
  const [t, ...r] = spec.split(':'), arg = r.join(':');
  if (/^m[\d.]+$/.test(t)) {
    require('../plataforma/mestre-tabela.js'); const M = require('../plataforma/mestre.js'), base = Object.assign({}, M.TILT), mv = +t.slice(1);
    const T = Object.assign({}, base, M.ANTES[mv] || {}, arg ? JSON.parse(arg) : {}); if (mv > M.VERSAO) throw new Error('versão');
    return (g, rng) => { const mem = M.newMem(null); return { decide(v) { Object.assign(M.TILT, T); return M.decide(v, rng, mem); } }; };
  }
  if (t === 'zap') return require('./zap.js').carregar(arg || 'v2');
  if (t === 'gente') { const H = require('./humano.js'), w = JSON.parse(require('fs').readFileSync(arg, 'utf8')); return (g, rng) => H.criar(w, rng); }
  if (t === 'v2') { const V = require('../plataforma/mestre2.js'); return (g, rng) => V.criar(rng, arg ? JSON.parse(arg) : {}); }
  if (t === 'estilo') { const B = require('../plataforma/bots.js'), PF = require('./perfis.js'), o = PF.opponents().concat(PF.exemplos()).find(x => x.name === arg); return (g, rng) => o.P ? B.createBotFromParams(o.P, rng, o.name) : B.createBot(o.id, rng); }
  if (t === 'mod') { const V = require(path.resolve(arg)); return (g, rng) => V.criar(rng, {}); }
  throw new Error('jogador desconhecido: ' + spec);
}
function partida(A, B, seed, seat, st) {
  const g = new E.Game({ seed }), r = E.rngFrom; const a = A(g, r(E.sha256(seed + ':h' + seat))), b = B(g, r(E.sha256(seed + ':o' + seat))); g.start(); let n = 0;
  while (!g.over && n++ < 5000) {
    if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
    const p = g.h.turn, v = g.viewFor(p); let x = (p === seat ? a : b).decide(v);
    if (!g.isLegal(p, x)) { st.ilegal[p === seat ? 0 : 1]++; x = g.legal(p)[0]; }
    g.act(p, x);
  }
  for (const h of g.record.hands) { // estilo do adversário e do herói nas mãos normais
    st.maos++; if (h.winner != null) st.pts += h.winner === seat ? h.points : -h.points;
    if (h.kind !== 'normal') continue; st.n++;
    const rs = h.events.filter(e => e.t === 'raise'); if (rs.length) { const q = rs[0].p === seat ? 0 : 1, i = h.events.indexOf(rs[0]), nx = h.events[i + 1]; st.pede[q]++; if (nx && nx.t === 'run') st.corre[1 - q]++; if (nx && nx.t === 'raise') st.volta[1 - q]++; }
    if (h.how === 'fold') st.desiste[h.winner === seat ? 1 : 0]++;
  }
  return g.matchWinner === seat ? 1 : 0;
}
const zero = () => ({ ilegal: [0, 0], maos: 0, pts: 0, n: 0, pede: [0, 0], corre: [0, 0], volta: [0, 0], desiste: [0, 0] });
if (!isMainThread) (async () => {
  const { h, o, de, ate, passo, seed } = workerData, A = await jogador(h), B = await jogador(o), st = zero(), xs = [];
  for (let k = de; k < ate; k += passo) xs.push((partida(A, B, seed + ':' + k, 0, st) + partida(A, B, seed + ':' + k, 1, st)) / 2);
  parentPort.postMessage({ xs, st });
})(); else if (require.main === module) (async () => {
  try { const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { }
  const [h, o, n = 1000, c = 3, seed = 'arena-1'] = process.argv.slice(2), t0 = Date.now();
  const rs = await Promise.all(Array.from({ length: +c }, (_, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { h, o, de: i, ate: +n, passo: +c, seed } }); w.once('message', ok); w.once('error', no); })));
  const xs = rs.flatMap(r => r.xs), N = xs.length, m = xs.reduce((a, b) => a + b, 0) / N, se = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (N - 1) / N), s = zero();
  for (const r of rs) for (const k in s) if (Array.isArray(s[k])) s[k] = s[k].map((z, i) => z + r.st[k][i]); else s[k] += r.st[k];
  const p = (a, b) => (100 * a / b).toFixed(0) + '%';
  console.log(`${h.slice(0, 60)} x ${path.basename(o)}: ${(100 * m).toFixed(1)}% ±${(196 * se).toFixed(1)} (${2 * N} partidas) pts/mão ${(s.pts / s.maos).toFixed(3)} | pede ${p(s.pede[0], s.n)} x ${p(s.pede[1], s.n)} · corre ${p(s.corre[0], s.pede[1])} x ${p(s.corre[1], s.pede[0])} · devolve ${p(s.volta[0], s.pede[1])} x ${p(s.volta[1], s.pede[0])} · desiste ${p(s.desiste[0], s.n)} x ${p(s.desiste[1], s.n)} · ilegais ${s.ilegal} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
})();
