// Testes das versões 21.4 a 22 na mesma casa e do sorteio das mesas novas. Rodar: node teste-215.js
const assert = require('assert');
require('./mestre-tabela.js');
const E = require('./engine.js'), Mesa = require('./mesa.js'), V3 = require('./mestre3.js');
const J = JSON.stringify, clone = x => JSON.parse(J(x)), V22 = V3.VERSAO, V219 = 21.9, V218 = 21.8, V217 = 21.7, V216 = 21.6, NOVA = 21.5, VELHA = V3.ANTERIOR;

/* ---------- versões ---------- */
assert.strictEqual(V22, 22); assert.strictEqual(VELHA, 21.4);
assert(Mesa.conhecida(22) && Mesa.conhecida(21.9) && Mesa.conhecida(21.8) && Mesa.conhecida(21.7) && Mesa.conhecida(21.6) && Mesa.conhecida(21.4) && Mesa.conhecida(21.5) && Mesa.conhecida(12.1) && !Mesa.conhecida(21.3), 'versões que a mesa aceita');
assert.deepStrictEqual(V3.modo(VELHA), {}, 'a 21.4 não pode ter nenhuma peça nova ligada');
assert.deepStrictEqual(V3.modo(NOVA), { fim: 1, mg3: 0.01, mg6: 0.1 });
assert.deepStrictEqual(V3.modo(12.1), {}); assert.deepStrictEqual(V3.modo(V216), { emp: 1, meu: 1, cob: 1, mg3: 0.01, alta: 0.25, f11: 0.9, menor: 1, certa: 1, mata: 1 }, 'a 21.6 é a 21.4 mais os nove ajustes, e só');
assert.deepStrictEqual(V3.modo(V217), Object.assign({ vista: 1, onze: 0.5 }, V3.modo(V216)), 'a 21.7 é a 21.6 mais os dois ajustes, e só');
assert.deepStrictEqual(V3.modo(V218), Object.assign({ trava: 1, cobriu: 5 }, V3.modo(V217)), 'a 21.8 é a 21.7 mais dois ajustes, e só');
assert.deepStrictEqual(V3.modo(V219), Object.assign({ teto: 1 }, V3.modo(V218)), 'a 21.9 é a 21.8 mais um ajuste, e só');
assert.deepStrictEqual(V3.modo(V22), Object.assign({ fraca: 1, livre: 1, duas: 1 }, V3.modo(V219)), 'a 22 é a 21.9 mais três ajustes, e só');

/* ---------- sorteio das mesas novas ---------- */
{
  let n = 0; for (let i = 0; i < 4000; i++) n += Mesa.sortear('m' + i, 0.5) === V218;
  assert(n > 1850 && n < 2150, 'sorteio fora de meio a meio: ' + n + ' de 4000');
  for (const id of ['a', 'b', '0123456789']) { assert.strictEqual(Mesa.sortear(id, 0.5), Mesa.sortear(id, 0.5), 'o sorteio de uma mesa não pode mudar'); assert.strictEqual(Mesa.sortear(id, 0), VELHA); assert.strictEqual(Mesa.sortear(id, 1), V218); }
  const nova = Mesa.aplicar(null, { acao: 'nova', apelido: 'teste' }).estado;
  assert.strictEqual(nova.mv, Mesa.sortear(nova.id), 'a mesa nova guarda a versão sorteada pelo código dela');
  assert(Mesa.PARTE >= 0 && Mesa.PARTE <= 1);
  for (const [x, n] of [[undefined, 1], ['', 1], [' ', 1], ['0', 0], ['1', 1], ['0.25', 0.25], ['0,3', 0.3], ['30', 0], ['off', 0], ['-1', 0], ['0%', 0]]) assert.strictEqual(Mesa.lerParte(x), n, 'proporção do sorteio lida errado: ' + JSON.stringify(x));
  assert.deepStrictEqual(Mesa.NO_AR, Mesa.PARTE <= 0 ? [VELHA] : Mesa.PARTE >= 1 ? [V218] : [VELHA, V218]);
}

/* ---------- partidas inteiras pela mesa, nas duas versões ---------- */
function lanceDe(f, rng) { // adversário de teste: lances sorteados, sempre válidos pelo protocolo
  const baralho = E.makeDeck().map(c => c.id);
  if (f.precisa === 'mao') { const b = baralho.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return { acao: 'mao', vira: b[0], cartas: b.slice(1, 4) }; }
  const tem = x => f.opcoes.indexOf(x) >= 0, u = rng();
  if (tem('aceito')) return { acao: u < 0.55 ? 'corro' : u < 0.9 || !tem('truco') ? 'aceito' : 'truco' };
  if (tem('vou')) return { acao: u < 0.6 ? 'vou' : 'desisto' };
  if (tem('truco') && u < 0.1) return { acao: 'truco' };
  if (tem('desisto') && u < 0.13) return { acao: 'desisto' };
  const livres = baralho.filter(c => f.usadas.indexOf(c) < 0); return { acao: 'carta', carta: livres[Math.floor(rng() * livres.length)] };
}
function jogar(mv, id) {
  let r = { estado: { v: 1, mv, id, apelido: 'teste', jogador: null, comeca: 0, maos: [], ts: 0 } }; r.foto = Mesa.foto(r.estado).foto;
  const rng = E.rngFrom(E.sha256('teste215:' + id));
  for (let q = 0; !r.foto.fim; q++) { assert(q < 900, 'a partida não terminou'); r = Mesa.aplicar(r.estado, lanceDe(r.foto, rng)); }
  return r;
}
function refazer(st) { // decide de novo cada lance gravado do Mestre e anota o que a memória dele viu
  const obs = V3.observar, k = {}, x = { lances: 0, diferentes: 0, comAntes: 0, corridasVistas: 0 };
  V3.observar = (v, mem, o) => { const hi = v.handNo - 1, ei = k[hi] = (k[hi] === undefined ? 0 : k[hi] + 1), ja = st.maos[hi].eu[ei];
    const a = V3.decide(v, E.rngFrom(E.sha256('mesa:' + st.id + ':' + hi + ':' + ei)), structuredClone({ m3: mem.m3 }), o), s = a.type === 'play' ? [a.type, v.hand[a.index].id].concat(a.cov ? [1] : []) : [a.type];
    x.lances++; if (J(s) !== J(ja)) x.diferentes++; if (v.antes) x.comAntes++; const r = obs(v, mem, o); x.corridasVistas = Math.max(x.corridasVistas, mem.m3.cor || 0); return r; };
  try { Mesa.montar(clone(st)); } finally { V3.observar = obs; } return x;
}
/* corridas do truco do Mestre que a memória alcança: a mão seguinte precisa ter pelo menos um lance dele (se o adversário desiste antes, aquela corrida se perde; limite conhecido, igual no motor do estudo) */
const corridasDoTruco = reg => reg.hands.slice(0, -1).filter((h, i) => reg.hands[i + 1].events.some(e => e.p === 1 && e.t !== 'deal') && h.events.some((e, i) => e.t === 'raise' && e.p === 1 && e.level === 3 && h.events[i + 1] && h.events[i + 1].t === 'run')).length;
let viu = 0;
for (const [mv, id] of [[VELHA, 'teste214a'], [NOVA, 'teste215a'], [NOVA, 'teste215b'], [VELHA, 'teste214b'], [V216, 'teste216a'], [V216, 'teste216b'], [V217, 'teste217a'], [V217, 'teste217b']]) {
  const r = jogar(mv, id), st = r.estado;
  assert(r.foto.fim && r.registro && (r.foto.placar.jogador >= 12 || r.foto.placar.adversario >= 12), 'partida da ' + mv + ' sem fim');
  assert.strictEqual(st.mv, mv, 'a mesa não pode trocar de versão no meio');
  assert.strictEqual(J(Mesa.montar(clone(st)).g.record), J(Mesa.montar(clone(st)).g.record), 'a mesa refeita tem de dar o mesmo jogo');
  const x = refazer(st);
  assert(x.lances > 10 && x.diferentes === 0, 'lance do Mestre mudou ao refazer a mesa da ' + mv + ': ' + x.diferentes + ' de ' + x.lances);
  if (mv !== NOVA) assert(x.comAntes === 0 && x.corridasVistas === 0, 'a 21.4, a 21.6 e a 21.7 não podem receber as peças da 21.5');
  else { assert(x.comAntes > 0, 'a 21.5 tem de receber a mão anterior inteira'); const c = corridasDoTruco(r.registro); assert.strictEqual(x.corridasVistas, c, 'a 21.5 tem de ver cada vez que correram do truco dela'); viu += c; }
}
assert(viu > 0, 'o teste precisa de pelo menos uma corrida do truco do Mestre');

/* ---------- resguardo ao pagar: a mesma conta, com e sem a folga ---------- */
{
  let mud = 0, n = 0; const st = jogar(NOVA, 'teste215c').estado, obs = V3.observar, k = {};
  V3.observar = (v, mem, o) => { const hi = v.handNo - 1, ei = k[hi] = (k[hi] === undefined ? 0 : k[hi] + 1), sem = 'mesa:' + st.id + ':' + hi + ':' + ei;
    if (v.phase === 'response') { n++; const a = V3.decide(v, E.rngFrom(E.sha256(sem)), structuredClone({ m3: mem.m3 }), o), b = V3.decide(v, E.rngFrom(E.sha256(sem)), structuredClone({ m3: mem.m3 }), Object.assign({}, o, { mg3: 0.99, mg6: 0.99 }));
      assert(b.type === 'run' || a.type === b.type, 'com folga enorme ele só pode correr, a não ser que correr perca a partida'); if (a.type !== b.type) mud++; } return obs(v, mem, o); };
  try { Mesa.montar(clone(st)); } finally { V3.observar = obs; }
  assert(n > 0 && mud > 0, 'a folga para pagar não está ligada (' + mud + ' de ' + n + ')');
}
/* ---------- 21.6: depois de empate na 1ª vaza ---------- */
{ // mão real de 29/12/2026: vira 6♦, 7♦ 5♥ J♣ na mão, ele abre 5♦, o Mestre amarra com 5♥, ele pede truco, o Mestre pede seis e ele pede nove
  const faz = (mv, nove) => { const g = new E.Game({ names: ['a', 'm'], seed: 'x', firstMao: 0, dealFn: () => ({ hands: [['5♦', '7♣', '4♠'], ['7♦', '5♥', 'J♣']], vira: '6♦' }) }); g.start(); g.score[0] = 2; g.score[1] = 1; const act = (p, a) => { assert(g.isLegal(p, a), 'lance do teste'); g.act(p, a); };
    const joga = (p, id) => act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(c => c.id === id) }); joga(0, '5♦'); joga(1, '5♥'); act(0, { type: 'raise' }); if (nove) { act(1, { type: 'raise' }); act(0, { type: 'raise' }); }
    return ['a', 'b', 'c', 'd', 'e'].map(x => V3.decide(g.viewFor(1), E.rngFrom(E.sha256('empate' + x)), {}, V3.modo(mv)).type); };
  assert(faz(V216).every(x => x !== 'raise'), '21.6: só com ouros, depois de amarrar e ouvir truco, não pede seis: ' + faz(V216));
  assert(faz(V216, 1).every(x => x === 'run'), '21.6: corre do nove com ouros: ' + faz(V216, 1));
  const a = J([faz(VELHA), faz(VELHA, 1)]); assert(faz(VELHA).includes('raise') && faz(VELHA, 1).every(x => x === 'accept'), 'a 21.4 segue como era: ' + a);
  faz(V216); assert.strictEqual(J([faz(VELHA), faz(VELHA, 1)]), a, 'a correção não pode vazar de uma chamada para outra');
}
{ // o Mestre abre a 2ª depois do empate: a maior, nunca a menor (nem coberta), em mãos sorteadas
  const rng = E.rngFrom(E.sha256('abre2')), baralho = E.makeDeck().map(c => c.id); let n = 0, velhaMenor = 0;
  for (let k = 0; k < 4000 && n < 60; k++) { const b = baralho.slice(); for (let i = 0; i < 7; i++) { const j = i + Math.floor(rng() * (40 - i)); [b[i], b[j]] = [b[j], b[i]]; }
    const g = new E.Game({ names: ['a', 'm'], seed: 'y' + k, firstMao: 1, dealFn: () => ({ hands: [b.slice(1, 4), b.slice(4, 7)], vira: b[0] }) }); g.start(); g.score[0] = k % 9; g.score[1] = (k >> 2) % 9;
    const H = require('./gente.js'), f = c => H.s14(c, g.viewFor(1).manilha), m = g.viewFor(1).hand, a = g.viewFor(0).hand; let x = -1, y = -1; m.forEach((c, i) => a.forEach((d, j) => { if (f(c) === f(d)) { x = i; y = j; } })); if (x < 0) continue;
    g.act(1, { type: 'play', index: x }); g.act(0, { type: 'play', index: y }); const v = g.viewFor(1), mx = Math.max(...v.hand.map(f)); if (f(v.hand[0]) === f(v.hand[1])) continue; n++;
    for (const mv of [V216, VELHA]) { const d = V3.decide(v, E.rngFrom(E.sha256('z' + k)), {}, V3.modo(mv)), menor = d.type === 'play' && (d.cov || f(v.hand[d.index]) < mx); if (mv === V216) assert(!menor, 'abriu com a menor depois do empate'); else velhaMenor += menor ? 1 : 0; } }
  assert(n === 60 && velhaMenor > 0, 'casos de empate no teste: ' + n + ', 21.4 com a menor: ' + velhaMenor);
}
{ // mão real de 29/12/2026: vira 3♦, 7♦ Q♠ 3♣; perde a 1ª para o rei, ele cobre a 2ª: gasta a dama, não o 3
  const faz = mv => ['a', 'b', 'c', 'd', 'e'].map(x => { const g = new E.Game({ names: ['a', 'm'], seed: 'c', firstMao: 1, dealFn: () => ({ hands: [['K♠', '5♣', '2♠'], ['Q♠', '7♦', '3♣']], vira: '3♦' }) }); g.start(); g.score[0] = 6; g.score[1] = 5;
    const joga = (p, id, cov) => { const a = { type: 'play', index: g.viewFor(p).hand.findIndex(c => c.id === id) }; if (cov) a.cov = true; assert(g.isLegal(p, a), 'lance do teste'); g.act(p, a); }; joga(1, '7♦'); joga(0, 'K♠'); joga(0, '5♣', 1);
    const v = g.viewFor(1), d = V3.decide(v, E.rngFrom(E.sha256('coberta' + x)), {}, V3.modo(mv)); return d.type === 'play' ? v.hand[d.index].id + (d.cov ? 'c' : '') : d.type; });
  assert(faz(V216).every(x => x === 'Q♠' || x === 'raise'), '21.6: contra carta coberta gasta a menor: ' + faz(V216)); assert(faz(VELHA).includes('3♣'), 'a 21.4 segue como era: ' + faz(VELHA));
}
{ // última carta à vista: perde a 1ª, ganha a 2ª, abre a última e ouve truco. Com Ás a 21.6 corre onde a folga é menor que um quarto do que está em jogo; a exigência não pode valer com valete nem em outra vaza
  const faz = (mv, ult, sc) => ['a', 'b', 'c', 'd'].map(x => { const g = new E.Game({ names: ['a', 'm'], seed: 'u', firstMao: 0, dealFn: () => ({ hands: [['3♠', '6♣', '2♠'], ['4♦', 'K♦', ult]], vira: '4♥' }) }); g.start(); g.score[0] = sc[0]; g.score[1] = sc[1];
    const act = (p, a) => { assert(g.isLegal(p, a), 'lance do teste'); g.act(p, a); }, joga = (p, id) => act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(c => c.id === id) }); joga(0, '3♠'); joga(1, '4♦'); joga(0, '6♣'); joga(1, 'K♦'); joga(1, ult); act(0, { type: 'raise' });
    const v = g.viewFor(1), s = E.sha256('ultima' + x), r = V3.avaliar(v, E.rngFrom(s), {}, V3.modo(mv)), f = r.val[r.L.indexOf(0)] - r.val[r.L.indexOf(1)]; return { f, d: V3.decide(v, E.rngFrom(s), {}, V3.modo(mv)).type }; });
  for (const sc of [[0, 0], [4, 7], [8, 3], [6, 6]]) { for (const c of ['A♦', '2♦', '3♦']) for (const z of faz(V216, c, sc)) assert(z.f >= 0.25 * (V3.W(sc[1] + 3, sc[0]) - V3.W(sc[1], sc[0] + 3)) - 1e-9 || z.d === 'run', '21.6: última carta alta à vista só paga com folga: ' + c + ' ' + J(z));
    for (const z of faz(V216, 'J♦', sc)) assert(z.d !== 'run' || z.f < 0.01, '21.6: com valete vale só o resguardo de 1 ponto: ' + J(z)); }
}
{ // mata com a menor que mata (mão real: copas, dama e rei contra um 6) e o peso do 11 não vaza de uma versão para outra
  const v = i => { const g = new E.Game({ names: ['a', 'm'], seed: 'k' + i, firstMao: 0, dealFn: () => ({ hands: [['6♦', 'K♥', '7♠'], ['K♣', 'Q♠', '2♥']], vira: 'A♠' }) }); g.start(); g.score[0] = 3; g.score[1] = 4; g.act(0, { type: 'play', index: g.viewFor(0).hand.findIndex(c => c.id === '6♦') }); return g.viewFor(1); };
  let reis = 0; for (let i = 0; i < 8; i++) { const x = v(i), d = mv => V3.decide(x, E.rngFrom('k' + i), {}, V3.modo(mv)), id = d => d.type === 'play' ? x.hand[d.index].id : d.type; const n = id(d(V216)); assert(n === 'Q♠' || n === 'raise', '21.6 mata o 6 com a dama: ' + n); if (id(d(VELHA)) === 'K♣') reis++; }
  assert(reis > 0, 'a 21.4 segue como era: gasta o rei em parte das vezes');
  V3.avaliar(v(0), E.rngFrom('w'), {}, V3.modo(VELHA)); const a = V3.W(8, 11), b = V3.W(8, 10); V3.avaliar(v(0), E.rngFrom('w'), {}, V3.modo(V216)); assert(Math.abs(V3.W(8, 11) - a * 0.9) < 1e-12 && V3.W(8, 10) === b && V3.W(12, 11) === 1, '21.6: só o 11 dele vale menos');
  V3.avaliar(v(0), E.rngFrom('w'), {}, V3.modo(VELHA)); assert(V3.W(8, 11) === a, 'a 21.4 volta à tabela dela');
}
{ // mão já ganha com a carta dele na mesa: pede truco (mão real: empatou de dama, ele joga 4, Mestre com 7 e copas). Se o valor já fecha a partida, não precisa
  const v = (sc, carta) => { const g = new E.Game({ names: ['a', 'm'], seed: 'c', firstMao: 0, dealFn: () => ({ hands: [['Q♣', carta, '5♣'], ['Q♠', '7♠', '2♥']], vira: 'A♠' }) }); g.start(); g.score[0] = sc[0]; g.score[1] = sc[1]; const j = (p, id) => g.act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(c => c.id === id) }); j(0, 'Q♣'); j(1, 'Q♠'); j(g.viewFor(0).phase === 'turn' ? 0 : 1, carta); return g.viewFor(1); };
  for (const sc of [[0, 0], [8, 2], [10, 10], [3, 7]]) for (const x of ['a', 'b', 'c']) assert.equal(V3.decide(v(sc, '4♦'), E.rngFrom(x), {}, V3.modo(V216)).type, 'raise', 'mão ganha: a 21.6 pede truco');
}
{ // amarrar a 1ª: com sobra fraca (2 ou menos) e carta que mata, a 21.6 não amarra; com 3 ou manilha de sobra a decisão continua com a conta
  const v = (abre, mao) => { const g = new E.Game({ names: ['a', 'm'], seed: 'm', firstMao: 0, dealFn: () => ({ hands: [[abre, '5♣', '6♣'], mao], vira: '7♦' }) }); g.start(); g.act(0, { type: 'play', index: g.viewFor(0).hand.findIndex(c => c.id === abre) }); return g.viewFor(1); };
  for (const [ab, mao] of [['K♠', ['K♥', 'A♣', '4♣']], ['J♠', ['J♥', '2♣', '5♥']], ['K♠', ['K♥', '2♣', 'A♣']]]) for (const x of ['a', 'b', 'c', 'd']) { const w = v(ab, mao), d = V3.decide(w, E.rngFrom(x), {}, V3.modo(V216)); assert(d.type !== 'play' || w.hand[d.index].id !== mao[0], '21.6: não amarra com sobra fraca: ' + ab + ' ' + mao); }
}
{ // 21.7: ganha a 1ª, abre a 2ª com carta alta e só sobra carta fraca; ele pede vendo a carta. Paga só com a folga; com sobra forte, com carta baixa aberta ou com ele em 9 ou mais, decide igual à 21.6
  const faz = (mv, prim, dele, abre, sobra, sc) => ['a', 'b', 'c', 'd'].map(x => { const g = new E.Game({ names: ['a', 'm'], seed: 'v', firstMao: prim[0] === dele[0] ? 1 : 0, /* no empate quem abriu abre de novo */ dealFn: () => ({ hands: [[dele, '3♣', '2♠'], [prim, abre, sobra]], vira: '4♥' }) }); g.start(); g.score[0] = sc[0]; g.score[1] = sc[1];
    const act = (p, a) => { assert(g.isLegal(p, a), 'lance do teste'); g.act(p, a); }, joga = (p, id) => act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(c => c.id === id) }); if (prim[0] === dele[0]) { joga(1, prim); joga(0, dele); } else { joga(0, dele); joga(1, prim); } joga(1, abre); act(0, { type: 'raise' });
    const v = g.viewFor(1), s = E.sha256('vista' + x), r = V3.avaliar(v, E.rngFrom(s), {}, V3.modo(mv)), f = Math.max(...r.val.filter((y, i) => r.L[i] !== 1)) - r.val[r.L.indexOf(1)]; return { f, d: V3.decide(v, E.rngFrom(s), {}, V3.modo(mv)).type }; });
  let mudou = 0; for (const sc of [[0, 0], [4, 7], [8, 3], [6, 6]]) {
    for (const [p, d] of [['7♦', '6♦'], ['J♥', 'J♣']]) for (const ab of ['K♦', 'A♦', '2♦', '3♦']) for (const so of ['4♣', 'Q♣', 'K♣']) { const n = faz(21.7, p, d, ab, so, sc), v = faz(21.6, p, d, ab, so, sc);
      n.forEach((z, i) => { assert(z.f >= 0.25 * (V3.W(sc[1] + 3, sc[0]) - V3.W(sc[1], sc[0] + 3)) - 1e-9 || z.d === 'run', '21.7: carta alta aberta com sobra fraca só paga com folga: ' + ab + ' ' + so + ' ' + J(z)); assert(z.d === v[i].d || z.d === 'run', 'a 21.7 só pode trocar por correr'); if (z.d !== v[i].d) mudou++; }); }
    for (const [ab, so] of [['A♦', 'A♣'], ['K♦', '5♣'], ['Q♦', '7♣']]) assert.strictEqual(J(faz(21.7, '7♦', '6♦', ab, so, sc)), J(faz(21.6, '7♦', '6♦', ab, so, sc)), 'fora da situação a 21.7 é a 21.6'); }
  for (const sc of [[9, 5], [10, 10]]) assert.strictEqual(J(faz(21.7, '7♦', '6♦', 'A♦', 'Q♣', sc)), J(faz(21.6, '7♦', '6♦', 'A♦', 'Q♣', sc)), 'com ele em 9 ou mais nada muda'); assert(mudou > 0, 'o teste precisa ver a regra agir');
}
{ // 21.7: mão de onze em 11x10. Com ele jogando primeiro aceita acima de 50%; com o Mestre primeiro, ou em outro placar, decide igual à 21.6
  const rng = E.rngFrom(E.sha256('onze10')), baralho = E.makeDeck().map(c => c.id); let mudou = 0, n = 0;
  for (let k = 0; k < 60; k++) { const b = baralho.slice(); for (let i = 0; i < 7; i++) { const j = i + Math.floor(rng() * (40 - i)); [b[i], b[j]] = [b[j], b[i]]; }
    for (const [prim, dele] of [[0, 10], [1, 10], [0, 9], [0, 8]]) { const g = new E.Game({ names: ['a', 'm'], seed: 'o' + k, firstMao: prim, dealFn: () => ({ hands: [b.slice(1, 4), b.slice(4, 7)], vira: b[0] }) }); g.score[0] = dele; g.score[1] = 11; g.start(); const v = g.viewFor(1);
      assert.strictEqual(v.phase, 'onze'); assert.strictEqual(v.mao, prim); const s = E.sha256('z' + k), d = mv => V3.decide(v, E.rngFrom(s), {}, V3.modo(mv)).type, x = d(21.6), y = d(21.7), p = V3.avaliar(v, E.rngFrom(s), {}, V3.modo(21.7)).val[0]; n++;
      if (prim === 0 && dele === 10) { assert.strictEqual(y, p > 0.5 ? 'go' : 'fold', '21.7: 11x10 com ele primeiro'); assert(x === y || y === 'go'); if (x !== y) mudou++; } else assert.strictEqual(x, y, 'fora do 11x10 com ele primeiro nada muda'); } }
  assert(n === 240 && mudou > 0, 'o teste precisa ver a regra agir: ' + mudou);
}
{ // 21.8: na 1ª vaza, com manilha guardada e carta comum que mata, não amarra; fora disso decide igual à 21.7
  const v = (abre, mao, sc) => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: 0, dealFn: () => ({ hands: [[abre, '4♣', '5♣'], mao], vira: '6♦' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); g.act(0, { type: 'play', index: g.viewFor(0).hand.findIndex(c => c.id === abre) }); return g.viewFor(1); };
  const faz = (mv, w, x) => { const d = V3.decide(w, E.rngFrom(E.sha256('trava' + x)), {}, V3.modo(mv)); return d.type === 'play' ? w.hand[d.index].id + (d.cov ? ' coberta' : '') : d.type; }; let mudou = 0;
  for (const sc of [[0, 0], [4, 8], [9, 5], [10, 10]]) for (const x of ['a', 'b', 'c', 'd']) {
    for (const [ab, mao, mata] of [['A♣', ['7♦', 'A♠', '2♦'], '2♦'], ['K♣', ['7♠', 'K♠', 'A♦'], 'A♦'], ['Q♣', ['7♥', 'Q♠', '3♦'], '3♦'], ['2♣', ['7♣', '2♠', '3♦'], '3♦']]) { const w = v(ab, mao, sc), n = faz(21.8, w, x), d = faz(21.7, w, x); assert(n !== mao[1], '21.8: não amarra com manilha guardada: ' + ab + ' ' + mao); assert(d === mao[1] ? n === mata : n === d, 'só troca amarrar por matar com a comum: ' + d + ' ' + n); if (n !== d) mudou++; }
    for (const [ab, mao] of [['A♣', ['7♦', 'A♠', '4♦']], ['A♣', ['7♦', '7♠', 'A♦']], ['2♣', ['2♠', '3♦', '3♥']], ['3♣', ['7♦', '2♠', '3♦']]]) { const w = v(ab, mao, sc); assert.strictEqual(faz(21.8, w, x), faz(21.7, w, x), 'fora da situação a 21.8 é a 21.7: ' + ab + ' ' + mao); } }
  assert(mudou > 0, 'o teste precisa ver a regra agir');
}
{ // 21.8: ele ganhou a 1ª e abriu a 2ª coberta: a chance de ele ter o zap sobe; se a 2ª vem aberta, a leitura é a da 21.7
  const v = (cob, sc) => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: 1, dealFn: () => ({ hands: [['2♣', '6♠', '4♣'], ['5♣', '3♠', 'A♥']], vira: 'K♣' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); const joga = (p, id, c) => g.act(p, Object.assign({ type: 'play', index: g.viewFor(p).hand.findIndex(x => x.id === id) }, c ? { cov: true } : {}));
    joga(1, '5♣'); joga(0, '2♣'); joga(0, '6♠', cob); joga(1, '3♠'); return g.viewFor(1); };
  const zap = (mv, w) => { const c = V3.avaliar(w, E.rngFrom(E.sha256('cob')), {}, Object.assign({ n: 60 }, V3.modo(mv))).c; let t = 0, z = 0; for (let i = 0; i < c.N; i++) for (let k = 0; k < c.K; k++) { t += c.P[i * c.K + k]; if (c.hop[i].includes(13)) z += c.P[i * c.K + k]; } return z / t; };
  for (const sc of [[0, 0], [5, 3], [10, 9]]) { const w = v(true, sc), a = zap(21.7, w), b = zap(21.8, w); assert(Math.abs(b - 5 * a / (1 - a + 5 * a)) < 1e-9 && b > a, 'coberta: o zap pesa 5 vezes: ' + a + ' ' + b); const n = v(false, sc); assert.strictEqual(zap(21.7, n), zap(21.8, n), 'carta aberta: leitura igual'); }
}
{ // 21.9: paguei o 6 dele e não vejo a carta dele: não peço 9; com o zap, com a carta dele na mesa ou se perder 6 já acaba, decide igual à 21.8
  const v = (mao, ele, sc, vista) => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: 0, dealFn: () => ({ hands: [ele, mao], vira: '6♦' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); const joga = (p, id) => g.act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(x => x.id === id) });
    if (vista) { joga(0, ele[0]); joga(1, mao[0]); g.act(1, { type: 'raise' }); g.act(0, { type: 'raise' }); g.act(1, { type: 'accept' }); joga(1, mao[1]); joga(0, ele[1]); joga(0, ele[2]); }
    else { joga(0, ele[0]); joga(1, mao[0]); joga(0, ele[1]); g.act(1, { type: 'raise' }); g.act(0, { type: 'raise' }); g.act(1, { type: 'accept' }); joga(1, mao[1]); } return g.viewFor(1); };
  const faz = (mv, w, x) => V3.decide(w, E.rngFrom(E.sha256('teto' + x)), {}, V3.modo(mv)).type; let mudou = 0, pediu = 0;
  for (const x of ['a', 'b', 'c', 'd', 'e', 'f']) {
    for (const sc of [[2, 1], [0, 0], [5, 1], [3, 4], [4, 0]]) { for (const m of ['7♠', '7♥', '7♦', '3♦']) { const w = v(['5♠', 'A♣', m], ['3♠', 'J♦', '7♣'], sc); assert(w.value === 6 && w.phase === 'turn' && w.hand.length === 1); const d = faz(21.8, w, x), n = faz(21.9, w, x); assert.strictEqual(n, 'play', '21.9: não pede 9 no escuro'); if (d !== n) mudou++; }
      const z = v(['5♠', 'A♣', '7♣'], ['3♠', 'J♦', '4♦'], sc); assert.strictEqual(faz(21.9, z, x), faz(21.8, z, x), 'com o zap nada muda'); if (faz(21.9, z, x) === 'raise') pediu++; }
    for (const sc of [[6, 2], [8, 3], [10, 4]]) { const w = v(['5♠', 'A♣', '7♠'], ['3♠', 'J♦', '7♣'], sc); assert.strictEqual(faz(21.9, w, x), faz(21.8, w, x), 'perder 6 já acaba: nada muda'); }
    for (const sc of [[2, 1], [0, 0]]) { const w = v(['A♣', '4♣', '7♠'], ['J♦', '5♠', '3♠'], sc, true); assert(w.value === 6 && w.phase === 'turn'); assert.strictEqual(faz(21.9, w, x), faz(21.8, w, x), 'com a carta dele na mesa nada muda'); if (faz(21.9, w, x) === 'raise') pediu++; } }
  assert(mudou > 0 && pediu > 0, 'o teste precisa ver a regra agir e o pedido continuar: ' + mudou + ' ' + pediu);
}
{ // 22, fraca: truco dele na 1ª com K ou menos corre; com Ás ou mais decide igual à 21.9
  const v = (mao, sc, prim) => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: prim, dealFn: () => ({ hands: [['3♣', '6♣', '4♣'], mao], vira: 'A♣' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); if (prim) g.act(1, { type: 'play', index: 0 }); g.act(0, { type: 'raise' }); return g.viewFor(1); };
  const faz = (mv, w, x) => V3.decide(w, E.rngFrom(E.sha256('fraca' + x)), {}, V3.modo(mv)).type; let mudou = 0, pagou = 0;
  for (const x of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) for (const sc of [[9, 5], [10, 5], [9, 2], [0, 0], [4, 8]]) for (const prim of [0, 1]) {
    for (const m of [['6♠', 'K♠', 'Q♥'], ['K♦', 'K♠', 'J♥'], ['4♠', '5♠', '7♥']]) { const w = v(m, sc, prim); assert.strictEqual(faz(22, w, x), 'run', '22: não paga truco na 1ª com K ou menos'); if (faz(21.9, w, x) !== 'run') mudou++; }
    for (const m of [['6♠', 'K♠', 'A♥'], ['3♦', '3♠', 'J♥'], ['2♠', '5♠', '7♥'], ['2♥', '3♠', 'A♥']]) { const w = v(m, sc, prim), d = faz(21.9, w, x); assert(faz(22, w, x) === d || (m[0] === '3♦' && d === 'run'), 'com Ás, 3 ou manilha nada muda, fora as duas altas'); if (d !== 'run') pagou++; } }
  assert(mudou > 0 && pagou > 0, 'o teste precisa ver a regra agir: ' + mudou + ' ' + pagou);
}
{ // 22, livre: perder a mão já acaba a partida e a carta dele na mesa ganha: pede; com a partida ainda viva decide igual à 21.9
  const v = sc => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: 0, dealFn: () => ({ hands: [['2♠', '3♦', '7♣'], ['6♠', 'K♠', 'Q♥']], vira: 'A♣' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); const joga = (p, id) => g.act(p, { type: 'play', index: g.viewFor(p).hand.findIndex(x => x.id === id) }); g.act(0, { type: 'raise' }); g.act(1, { type: 'accept' }); joga(0, '2♠'); joga(1, '6♠'); joga(0, '3♦'); return g.viewFor(1); };
  const faz = (mv, w, x) => V3.decide(w, E.rngFrom(E.sha256('livre' + x)), {}, V3.modo(mv)).type; let mudou = 0;
  for (const x of ['a', 'b', 'c', 'd', 'e', 'f']) { for (const sc of [[9, 5], [10, 5], [9, 0], [10, 8]]) { const w = v(sc); assert.strictEqual(faz(22, w, x), 'raise', '22: mão e partida perdidas, pedir é de graça'); if (faz(21.9, w, x) !== 'raise') mudou++; } for (const sc of [[0, 0], [5, 5], [8, 3], [2, 9]]) { const w = v(sc); assert.strictEqual(faz(22, w, x), faz(21.9, w, x), 'partida viva: nada muda'); } }
  assert(mudou > 0, 'o teste precisa ver a regra agir: ' + mudou);
}
{ // 22, duas: truco na 1ª com duas cartas entre Ás, 2 e 3 segue a conta, sem folga; com uma só, com manilha ou na 2ª vaza decide igual à 21.9
  const v = (mao, sc, prim) => { const g = new E.Game({ names: ['a', 'm'], seed: 't', firstMao: prim, dealFn: () => ({ hands: [['6♣', '5♣', '4♣'], mao], vira: 'K♣' }) }); g.score[0] = sc[0]; g.score[1] = sc[1]; g.start(); if (prim) g.act(1, { type: 'play', index: g.viewFor(1).hand.findIndex(c => c.id === mao[0]) }); g.act(0, { type: 'raise' }); return g.viewFor(1); };
  let mudou = 0, n = 0; for (let i = 0; i < 4; i++) for (const sc of [[4, 8], [5, 8], [3, 8], [2, 2], [0, 0], [4, 10], [0, 9]]) for (const prim of [0, 1]) {
    for (const m of [['2♥', '3♥', 'Q♦'], ['3♦', '2♠', '4♠'], ['2♠', '2♦', '7♥']]) { const w = v(m, sc, prim), s = 'duas' + i, a = V3.decide(w, E.rngFrom(E.sha256(s)), {}, V3.modo(21.9)).type, b = V3.decide(w, E.rngFrom(E.sha256(s)), {}, V3.modo(22)).type, r = V3.avaliar(w, E.rngFrom(E.sha256(s)), {}, V3.modo(22)), f = r.val[r.L.indexOf(0)] - r.val[r.L.indexOf(1)]; n++;
      if (a !== b) { mudou++; assert(a === 'run' && f >= 0 && f <= 0.0101, 'só troca correr por pagar com folga de 0 a 1 ponto: ' + a + ' ' + b + ' ' + f); } if (f > 0.0001) assert(b !== 'run', 'a conta manda pagar: paga'); }
    for (const m of [['3♥', 'Q♦', '6♦'], ['2♥', '3♠', 'A♥'], ['3♥', 'K♦', 'J♠']]) { const w = v(m, sc, prim), s = 'duas' + i; assert.strictEqual(V3.decide(w, E.rngFrom(E.sha256(s)), {}, V3.modo(22)).type, V3.decide(w, E.rngFrom(E.sha256(s)), {}, V3.modo(21.9)).type, 'uma alta só ou com manilha: nada muda'); } }
  assert(mudou > 0, 'o teste precisa ver a regra agir: ' + mudou + ' de ' + n);
}
console.log('21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 22 e sorteio: ok');
