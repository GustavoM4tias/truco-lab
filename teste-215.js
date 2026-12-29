// Testes da 21.5 e do sorteio entre ela e a 21.4 nas mesas novas. Rodar: node teste-215.js
const assert = require('assert');
require('./mestre-tabela.js');
const E = require('./engine.js'), Mesa = require('./mesa.js'), V3 = require('./mestre3.js');
const J = JSON.stringify, clone = x => JSON.parse(J(x)), NOVA = V3.VERSAO, VELHA = V3.ANTERIOR;

/* ---------- versões ---------- */
assert.strictEqual(NOVA, 21.5); assert.strictEqual(VELHA, 21.4);
assert(Mesa.conhecida(21.4) && Mesa.conhecida(21.5) && Mesa.conhecida(12.1) && !Mesa.conhecida(21.3), 'versões que a mesa aceita');
assert.deepStrictEqual(V3.modo(VELHA), {}, 'a 21.4 não pode ter nenhuma peça nova ligada');
assert.deepStrictEqual(V3.modo(NOVA), { fim: 1, solta: 1, mg3: 0.01, mg6: 0.1 });
assert.deepStrictEqual(V3.modo(12.1), {});

/* ---------- sorteio das mesas novas ---------- */
{
  let n = 0; for (let i = 0; i < 4000; i++) n += Mesa.sortear('m' + i, 0.5) === NOVA;
  assert(n > 1850 && n < 2150, 'sorteio fora de meio a meio: ' + n + ' de 4000');
  for (const id of ['a', 'b', '0123456789']) { assert.strictEqual(Mesa.sortear(id, 0.5), Mesa.sortear(id, 0.5), 'o sorteio de uma mesa não pode mudar'); assert.strictEqual(Mesa.sortear(id, 0), VELHA); assert.strictEqual(Mesa.sortear(id, 1), NOVA); }
  const nova = Mesa.aplicar(null, { acao: 'nova', apelido: 'teste' }).estado;
  assert.strictEqual(nova.mv, Mesa.sortear(nova.id), 'a mesa nova guarda a versão sorteada pelo código dela');
  assert(Mesa.PARTE >= 0 && Mesa.PARTE <= 1);
  for (const [x, n] of [[undefined, 1], ['', 1], [' ', 1], ['0', 0], ['1', 1], ['0.25', 0.25], ['0,3', 0.3], ['30', 0], ['off', 0], ['-1', 0], ['0%', 0]]) assert.strictEqual(Mesa.lerParte(x), n, 'proporção do sorteio lida errado: ' + JSON.stringify(x));
  assert.deepStrictEqual(Mesa.NO_AR, Mesa.PARTE <= 0 ? [VELHA] : Mesa.PARTE >= 1 ? [NOVA] : [VELHA, NOVA]);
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
for (const [mv, id] of [[VELHA, 'teste214a'], [NOVA, 'teste215a'], [NOVA, 'teste215b'], [VELHA, 'teste214b']]) {
  const r = jogar(mv, id), st = r.estado;
  assert(r.foto.fim && r.registro && (r.foto.placar.jogador >= 12 || r.foto.placar.adversario >= 12), 'partida da ' + mv + ' sem fim');
  assert.strictEqual(st.mv, mv, 'a mesa não pode trocar de versão no meio');
  assert.strictEqual(J(Mesa.montar(clone(st)).g.record), J(Mesa.montar(clone(st)).g.record), 'a mesa refeita tem de dar o mesmo jogo');
  const x = refazer(st);
  assert(x.lances > 10 && x.diferentes === 0, 'lance do Mestre mudou ao refazer a mesa da ' + mv + ': ' + x.diferentes + ' de ' + x.lances);
  if (mv === VELHA) assert(x.comAntes === 0 && x.corridasVistas === 0, 'a 21.4 não pode receber as peças da 21.5');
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
console.log('21.5 e sorteio: ok');
