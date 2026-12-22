/* Duelo Mestre × Zap (https://github.com/AndreiLud/zap, MIT) no motor do Truco Lab, cartas espelhadas.
 * Uso: ZAP_DIR=<clone do zap> node ml/zap-duelo.js [pares=500] [núcleos=3] [modelo=v2] [semente=zap-1]
 *      ZAP_DIR=<clone do zap> node ml/zap-duelo.js conferir   (compara a ponte com o motor do próprio Zap)
 * Testado com o commit 8e12281 do Zap. Não escreve em dados/ nem altera o Mestre. */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const E = require('../plataforma/engine.js');

const ZAP = process.env.ZAP_DIR;
if (!ZAP) { console.error('defina ZAP_DIR com a pasta do clone do Zap'); process.exit(1); }
const imp = f => import(pathToFileURL(path.join(ZAP, f)).href);

async function loadZap(ver) {
  const [mlp, net, cfg, eng, obs] = await Promise.all(['ai/src/mlp.ts', 'ai/src/net-agent.ts', 'engine/src/config.ts', 'engine/src/engine.ts', 'engine/src/observe.ts'].map(imp));
  const model = mlp.parseModel(fs.readFileSync(path.join(ZAP, `ai/models/bootstrap/zap-${ver}.zapw`)));
  return { net, cfg, eng, obs, model };
}

const id = c => c.r * 4 + c.s;               // mesma ordem de valores e naipes nos dois projetos
const PHASE = { turn: 'play', response: 'raise', onze: 'onze' };

/* Traduz o view do Lab para a Observation do Zap. `start` = as 3 cartas que o próprio Zap recebeu. */
function toObs(v, start, options) {
  const me = v.me, held = v.hand.map(c => c.id);
  const slots = start.map(cid => held.includes(cid) ? id(E.cardFromId(cid)) : -1);
  const onze = v.kind === 'onze';
  let legal = 0;
  for (const a of v.legal) {
    if (a.type === 'play') legal |= 1 << (start.indexOf(a.card) + (a.cov ? 3 : 0));
    else if (a.type === 'raise') legal |= 1 << 6;
    else if (a.type === 'accept' || a.type === 'go') legal |= 1 << 7;
    else if (a.type === 'run' || (a.type === 'fold' && v.phase === 'onze')) legal |= 1 << 8;
    // correr na própria vez sem pedido pendente não existe no Zap: ele nunca usa
  }
  const handCounts = [0, 0];
  handCounts[me] = v.hand.length; handCounts[1 - me] = v.oppCount;
  return {
    seat: me, players: 2, variant: 'paulista',
    options: { ...options, ironHand: v.kind === 'ferro' ? 'normal' : options.ironHand },
    score: v.score.slice(), games: [0, 0], handIndex: v.handNo - 1, dealer: v.dealer, mao: v.mao,
    vira: id(v.vira), manilhaRank: v.manilha,
    kind: onze ? 'onze' : 'normal', onzeTeam: onze ? v.onzeP : -1,
    phase: PHASE[v.phase],
    step: onze ? 0 : E.LEVELS.indexOf(v.value), value: onze ? 3 : v.value,
    lastRaiseTeam: v.pending ? (v.value > 1 ? 1 - v.pending.by : -1) : (v.lastRaiser ?? -1),
    raiser: v.pending ? v.pending.by : -1, turn: v.toPlay, round: v.roundIdx,
    rounds: v.rounds.map(r => ({
      leader: r.leader,
      plays: [r.leader, 1 - r.leader].filter(s => r.plays[s]).map(s => ({ seat: s, card: r.plays[s].c ? id(r.plays[s].c) : -1, faceDown: !!r.plays[s].cov })),
      result: r.winner === null ? -1 : r.winner === 't' ? 2 : r.winner,
      winnerSeat: r.winner === 0 || r.winner === 1 ? r.winner : -1
    })),
    hand: slots, partnerHand: null, handCounts, signals: [], legal, over: false, winner: -1
  };
}

/* ação do Zap (número) -> ação do Lab */
function toLab(a, v, start) {
  if (a < 6) {
    const index = v.hand.findIndex(c => c.id === start[a % 3]);
    return a >= 3 ? { type: 'play', index, cov: true } : { type: 'play', index };
  }
  if (a === 6) return { type: 'raise' };
  if (a === 7) return { type: v.phase === 'onze' ? 'go' : 'accept' };
  return { type: v.phase === 'onze' ? 'fold' : 'run' };
}

/* Conferência: joga a mesma mão nos dois motores com lances aleatórios e compara as observações. */
async function conferir() {
  const Z = await loadZap('v2'), config = Z.cfg.makeConfig('paulista', 2);
  const rng = E.rngFrom(E.sha256('conferir'));
  let decisions = 0, hands = 0; const diffs = new Map();
  for (let k = 0; k < 3000; k++) {
    const g = new E.Game({ seed: 'conf:' + k }).start();
    while (!g.over) {
      if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
      const h = g.h, start = h.rec.start;
      const s = Z.eng.newMatch(config, E.sha256('z' + k + ':' + h.no), { dealer: h.dealer, score: g.score.slice() });
      const ids = x => x.map(c => id(E.cardFromId(c)));
      if (h.kind !== 'ferro') Z.eng.setHandCards(s, [ids(start[0]), ids(start[1])], id(h.vira));
      s.handIndex = s.hand.index = h.no - 1;
      hands++;
      while (!g.over && g.h === h && h.phase !== 'handover') {
        const p = h.turn, v = g.viewFor(p);
        let opts = v.legal.filter(a => !(a.type === 'fold' && v.phase === 'turn')); // lance que o Zap não tem
        const a = opts[Math.floor(rng() * opts.length)];
        if (v.phase === 'reveal') { g.act(p, a); continue; }
        const mine = toObs(v, start[p], config.options);
        if (h.kind !== 'ferro') {
          const theirs = Z.obs.observe(s, p);
          decisions++;
          for (const key of Object.keys(theirs)) {
            if (JSON.stringify(mine[key]) !== JSON.stringify(theirs[key])) {
              const d = diffs.get(key) || { n: 0, ex: { mine: mine[key], theirs: theirs[key], kind: v.kind, phase: v.phase } };
              d.n++; diffs.set(key, d);
            }
          }
          const za = a.type === 'play' ? start[p].indexOf(a.card) + (a.cov ? 3 : 0) : a.type === 'raise' ? 6 : a.type === 'accept' || a.type === 'go' ? 7 : 8;
          Z.eng.applyAction(s, p, za);
        }
        g.act(p, a);
      }
    }
  }
  console.log(`conferidas ${decisions} decisões em ${hands} mãos; campos diferentes: ${diffs.size}`);
  for (const [k, d] of diffs) console.log(k, d.n, JSON.stringify(d.ex));
}

/* Uma partida. hero = lugar do Mestre; adversário do Mestre = Zap (ou bot simples, para conferir a força da ponte). */
function partida(Z, M, seed, seat, stats) {
  const rm = E.rngFrom(E.sha256(seed + ':mestre')), rz = E.rngFrom(E.sha256(seed + ':zap'));
  const zap = new Z.net.NetAgent(Z.model), options = Z.cfg.makeConfig('paulista', 2).options;
  const mem = M.newMem(), g = new E.Game({ seed }).start();
  let guard = 0;
  while (!g.over && guard++ < 5000) {
    if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
    const p = g.h.turn, v = g.viewFor(p);
    let a;
    if (p === seat) a = M.decide(v, rm, mem);
    else if (v.phase === 'reveal') a = { type: 'hide' };
    else { const start = g.h.rec.start[p]; a = toLab(zap.act(toObs(v, start, options), rz).action, v, start); }
    if (!g.isLegal(p, a)) { stats[p === seat ? 'ilegalMestre' : 'ilegalZap']++; a = g.legal(p)[0]; }
    g.act(p, a);
  }
  if (!g.over) stats.travadas++;
  return g.matchWinner === seat ? 1 : 0;
}

async function main() {
  if (process.argv[2] === 'conferir') return conferir();
  if (!isMainThread) {
    const { from, to, step, ver, seed } = workerData;
    const Z = await loadZap(ver), M = require('../plataforma/mestre.js');
    const pairs = [], stats = { ilegalMestre: 0, ilegalZap: 0, travadas: 0 };
    for (let k = from; k < to; k += step) pairs.push([partida(Z, M, seed + ':' + k, 0, stats), partida(Z, M, seed + ':' + k, 1, stats)]);
    return parentPort.postMessage({ pairs, stats });
  }
  try { const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { }
  const n = parseInt(process.argv[2] || '500', 10), cores = parseInt(process.argv[3] || '3', 10);
  const ver = process.argv[4] || 'v2', seed = process.argv[5] || 'zap-1', t0 = Date.now();
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, fail) => {
    const w = new Worker(__filename, { workerData: { from: i, to: n, step: cores, ver, seed } });
    w.once('message', ok); w.once('error', fail);
  })));
  const pairs = parts.flatMap(p => p.pairs), stats = {};
  for (const p of parts) for (const k in p.stats) stats[k] = (stats[k] || 0) + p.stats[k];
  const xs = pairs.map(([a, b]) => (a + b) / 2), N = xs.length, mean = xs.reduce((a, b) => a + b, 0) / N;
  const se = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (N - 1) / N);
  console.log(`Mestre × Zap ${ver}, semente ${seed}: Mestre ganhou ${(100 * mean).toFixed(2)}% [${(100 * (mean - 1.96 * se)).toFixed(2)}–${(100 * (mean + 1.96 * se)).toFixed(2)}] em ${2 * N} partidas (${N} pares)`);
  console.log(`pares 2x0 Mestre: ${xs.filter(x => x === 1).length} · divididos: ${xs.filter(x => x === .5).length} · 2x0 Zap: ${xs.filter(x => x === 0).length} · lances ilegais: ${JSON.stringify(stats)} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
main().catch(e => { console.error(e); process.exit(1); });
