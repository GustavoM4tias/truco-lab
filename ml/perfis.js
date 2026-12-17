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
/* Estilos vistos nas mesas da API (17/12/2026) que a grade não cobre: gente que pede truco quase toda mão,
 * que paga quase tudo, que devolve o pedido (seis em cima do truco). Entram na prova com EXEMPLOS=1. */
function exemplos() {
  const base = { trap: 0.1, noise: 0.06, showRate: 0.2, cover: 0.2, onzeAdj: 0 };
  return [
    { name: 'ex trucador', P: Object.assign({}, base, { acceptMin: 0.40, raiseMin: 0.55, bluff: 1.6, aggr: 1 }) },   // pede em ~metade das mãos fracas
    { name: 'ex truca tudo', P: Object.assign({}, base, { acceptMin: 0.35, raiseMin: 0.30, bluff: 2.9, aggr: 1 }) }, // pede quase sempre
    { name: 'ex pagador', P: Object.assign({}, base, { acceptMin: 0.12, raiseMin: 0.80, bluff: 0.1, aggr: 0.7 }) },  // paga quase tudo
    { name: 'ex devolve', P: Object.assign({}, base, { acceptMin: 0.25, raiseMin: 0.60, bluff: 2.4, aggr: 0.9 }) },  // paga muito e devolve o pedido
    { name: 'ex só valor', P: Object.assign({}, base, { acceptMin: 0.55, raiseMin: 0.78, bluff: 0, aggr: 1 }) }      // nunca blefa
  ].concat(process.env.EXEMPLOS === 'antes' ? [] : reais());
}
/* Estilo MÉDIO medido em 393 mãos reais das mesas (17/12/2026, 2ª rodada): pede truco em 1/3 das mãos, corre de 59% dos pedidos
 * do Mestre (os simulados correm de ~80%), devolve 10%, e o truco dele ganha metade das vezes quando é pago. */
function reais() {
  const base = { trap: 0.1, noise: 0.06, showRate: 0.2, cover: 0.2, onzeAdj: 0.05 };
  return [
    { name: 'real médio', P: Object.assign({}, base, { acceptMin: 0.38, raiseMin: 0.72, bluff: 0.15, aggr: 0.45 }) },
    { name: 'real firme', P: Object.assign({}, base, { acceptMin: 0.42, raiseMin: 0.76, bluff: 0.04, aggr: 0.5 }) },
    { name: 'real solto', P: Object.assign({}, base, { acceptMin: 0.30, raiseMin: 0.66, bluff: 0.30, aggr: 0.5 }) }
  ];
}
/* só os números (para o treino): grade + clone + perfis antigos com parâmetros */
function paramSets() {
  return opponents().map(o => o.P || (B.PROFILES.find(p => p.id === o.id) || {}).P).filter(Boolean);
}
module.exports = { CLONE, opponents, paramSets, exemplos };
