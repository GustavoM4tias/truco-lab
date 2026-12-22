/* Zap (https://github.com/AndreiLud/zap, licença MIT) como jogador do motor do Truco Lab. Tradução tirada de ml/zap-duelo.js.
 * Precisa de ZAP_DIR = pasta do clone. */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const E = require('../plataforma/engine.js'), ZAP = process.env.ZAP_DIR;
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


/* devolve criar(g, rng) -> { decide(v) } ; g = partida, para saber as 3 cartas que o próprio Zap recebeu */
async function carregar(ver = 'v2') {
  const Z = await loadZap(ver), options = Z.cfg.makeConfig('paulista', 2).options;
  return (g, rng) => { const zap = new Z.net.NetAgent(Z.model); return { decide(v) {
    if (v.phase === 'reveal') return { type: 'hide' };
    const start = g.h.rec.start[v.me]; return toLab(zap.act(toObs(v, start, options), rng).action, v, start);
  } }; };
}
module.exports = { carregar };
