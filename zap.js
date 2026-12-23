/* Zap (https://github.com/AndreiLud/zap, licença MIT, modelo v2) jogando na mesa da API no lugar do Mestre. Só no servidor.
 * Aqui fica a tradução entre a visão do Truco Lab e a do Zap; o motor dele, com o modelo dentro, está em zap-motor.js.
 * VERSAO é o número gravado na mesa (campo mv): 102 = Zap v2. Fica longe dos números do Mestre para nunca se misturar com eles. */
const E = require('./engine.js'), Z = require('./zap-motor.js');
const VERSAO = 102, NOME = 'Zap';
const modelo = Z.parseModel(new Uint8Array(Z.MODELO)), opcoes = Z.makeConfig('paulista', 2).options;
const num = c => c.r * 4 + c.s;               // mesma ordem de valores e naipes nos dois projetos
const FASE = { turn: 'play', response: 'raise', onze: 'onze' };

/* visão do Lab -> observação do Zap. inicio = as 3 cartas que o próprio Zap recebeu nesta mão */
function observar(v, inicio) {
  const eu = v.me, tem = v.hand.map(c => c.id), onze = v.kind === 'onze', cartas = [0, 0];
  let legal = 0;
  for (const a of v.legal) {
    if (a.type === 'play') legal |= 1 << (inicio.indexOf(a.card) + (a.cov ? 3 : 0));
    else if (a.type === 'raise') legal |= 1 << 6;
    else if (a.type === 'accept' || a.type === 'go') legal |= 1 << 7;
    else if (a.type === 'run' || (a.type === 'fold' && v.phase === 'onze')) legal |= 1 << 8; // desistir na própria vez, sem pedido, não existe no Zap
  }
  cartas[eu] = v.hand.length; cartas[1 - eu] = v.oppCount;
  return {
    seat: eu, players: 2, variant: 'paulista', options: Object.assign({}, opcoes, { ironHand: v.kind === 'ferro' ? 'normal' : opcoes.ironHand }),
    score: v.score.slice(), games: [0, 0], handIndex: v.handNo - 1, dealer: v.dealer, mao: v.mao, vira: num(v.vira), manilhaRank: v.manilha,
    kind: onze ? 'onze' : 'normal', onzeTeam: onze ? v.onzeP : -1, phase: FASE[v.phase], step: onze ? 0 : E.LEVELS.indexOf(v.value), value: onze ? 3 : v.value,
    lastRaiseTeam: v.pending ? (v.value > 1 ? 1 - v.pending.by : -1) : (v.lastRaiser == null ? -1 : v.lastRaiser), raiser: v.pending ? v.pending.by : -1, turn: v.toPlay, round: v.roundIdx,
    rounds: v.rounds.map(r => ({
      leader: r.leader, plays: [r.leader, 1 - r.leader].filter(s => r.plays[s]).map(s => ({ seat: s, card: r.plays[s].c ? num(r.plays[s].c) : -1, faceDown: !!r.plays[s].cov })),
      result: r.winner === null ? -1 : r.winner === 't' ? 2 : r.winner, winnerSeat: r.winner === 0 || r.winner === 1 ? r.winner : -1
    })),
    hand: inicio.map(c => tem.includes(c) ? num(E.cardFromId(c)) : -1), partnerHand: null, handCounts: cartas, signals: [], legal, over: false, winner: -1
  };
}
/* ação do Zap (número) -> ação do Lab */
function traduzir(a, v, inicio) {
  if (a < 6) { const index = v.hand.findIndex(c => c.id === inicio[a % 3]); return a >= 3 ? { type: 'play', index, cov: true } : { type: 'play', index }; }
  if (a === 6) return { type: 'raise' };
  if (a === 7) return { type: v.phase === 'onze' ? 'go' : 'accept' };
  return { type: v.phase === 'onze' ? 'fold' : 'run' };
}
/* um jogador por partida: criar(partida, sorteio) -> decidir(visão). Mesmo sorteio, mesmas jogadas (a mesa é refeita a cada chamada). */
function criar(g, rng) {
  const zap = new Z.NetAgent(modelo);
  return v => { if (v.phase === 'reveal') return { type: 'hide' }; const ini = g.h.rec.start[v.me]; return traduzir(zap.act(observar(v, ini), rng).action, v, ini); };
}
module.exports = { VERSAO, NOME, criar };
