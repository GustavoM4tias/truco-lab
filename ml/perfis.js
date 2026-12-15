/* População de adversários usada no treino e na prova.
 * Grade 5x5 (agressividade x blefe), clone do Gustavo (taxas medidas em 15/12/2026) e os perfis antigos. */
const B = require('../plataforma/bots.js');
const CLONE = { acceptMin: 0.52, raiseMin: 0.72, bluff: 0.15, trap: 0.08, noise: 0.08, aggr: 0.40, showRate: 0.2, cover: 0.05, onzeAdj: 0.15 };
function opponents() {
  const list = [];
  const BL = [0, 0.08, 0.18, 0.30, 0.45];
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) list.push({ name: `grade A${a}·B${b}`,
    P: { acceptMin: 0.66 - 0.08 * (a - 1), raiseMin: 0.86 - 0.09 * (a - 1), bluff: BL[b - 1], trap: 0.15, noise: 0.06, aggr: 0.5 + 0.1 * a, showRate: 0.3, cover: 0.3, onzeAdj: 0.10 - 0.05 * (a - 1) } });
  list.push({ name: 'clone do Gustavo', P: CLONE });
  list.push({ name: 'clone + desistências', P: Object.assign({}, CLONE, { foldTurn: 0.25 }) }); // também larga mão fraca na própria vez
  for (const id of ['estrategista', 'certinho', 'blefador', 'maluco', 'medroso']) list.push({ name: id, id });
  return list;
}
/* só os números (para o treino): grade + clone + perfis antigos com parâmetros */
function paramSets() {
  return opponents().map(o => o.P || (B.PROFILES.find(p => p.id === o.id) || {}).P).filter(Boolean);
}
module.exports = { CLONE, opponents, paramSets };
