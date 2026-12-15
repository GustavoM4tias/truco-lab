// Testes do motor v2, dos bots e da análise. Rodar: node teste.js
const assert = require('assert');
const crypto = require('crypto');
const E = require('./engine.js');
const B = require('./bots.js');
const A = require('./analise.js');
const { resolveResults, Game, cardFromId, strength } = E;

/* ---------- semente ---------- */
for (const s of ['', 'abc', 'truco ♣ é zap', 'x'.repeat(200)])
  assert.strictEqual(E.sha256(s), crypto.createHash('sha256').update(s).digest('hex'), 'sha256 diverge em ' + s.slice(0, 10));
assert.deepStrictEqual(E.dealFor('semente', 3), E.dealFor('semente', 3));
assert.notDeepStrictEqual(E.dealFor('semente', 3), E.dealFor('semente', 4));
{
  const d = E.dealFor('s', 1), all = d.hands[0].concat(d.hands[1], [d.vira]);
  assert.strictEqual(new Set(all).size, 7, 'cartas repetidas na distribuição');
}

/* ---------- empates ---------- */
const R = resolveResults;
assert.deepStrictEqual(R([0, 0]), { done: true, winner: 0 });
assert.deepStrictEqual(R([0, 1]), { done: false, winner: null });
assert.deepStrictEqual(R([0, 1, 't']), { done: true, winner: 0 });
assert.deepStrictEqual(R([0, 't']), { done: true, winner: 0 });
assert.deepStrictEqual(R(['t', 1]), { done: true, winner: 1 });
assert.deepStrictEqual(R(['t', 't', 1]), { done: true, winner: 1 });
assert.deepStrictEqual(R(['t', 't', 't']), { done: true, winner: null });

/* ---------- cartas e manilha ---------- */
assert.strictEqual(E.manilhaRank(cardFromId('3♣')), E.RANKS.indexOf('4'));
const mr5 = E.RANKS.indexOf('5');
assert(strength(cardFromId('5♦'), mr5) < strength(cardFromId('5♠'), mr5));
assert(strength(cardFromId('5♥'), mr5) < strength(cardFromId('5♣'), mr5));
assert(strength(cardFromId('5♦'), mr5) > strength(cardFromId('3♣'), mr5));
assert.strictEqual(strength(cardFromId('3♣'), mr5), strength(cardFromId('3♦'), mr5));

/* ---------- jogo com cartas escolhidas ---------- */
// vira 4♠ -> manilha 5. J0: 3♦ 2♦ 4♣ | J1: 5♣(zap) 6♦ 7♦
const FIX = { hands: [['3♦', '2♦', '4♣'], ['5♣', '6♦', '7♦']], vira: '4♠' };
function fixed(score, firstMao = 0, deal = FIX) {
  const g = new Game({ firstMao, dealFn: () => deal });
  if (score) g.score = score.slice();
  return g.start();
}
const idx = (g, p, id) => g.h.hands[p].findIndex(c => c.id === id);
const play = (g, p, id, cov) => g.act(p, { type: 'play', index: idx(g, p, id), cov });

{ // apostas: escada, quem pode pedir, correr
  const g = fixed();
  assert(g.canRaise(0) && !g.canRaise(1));
  g.act(0, { type: 'raise' });
  assert.throws(() => g.act(0, { type: 'accept' }));
  g.act(1, { type: 'raise' });                       // SEIS
  assert.strictEqual(g.h.value, 3);
  g.act(0, { type: 'accept' });
  assert.strictEqual(g.h.value, 6);
  assert(g.canRaise(0), 'quem aceitou o seis pode pedir nove');
  play(g, 0, '3♦');
  assert(!g.canRaise(1), 'quem pediu por último não pede de novo');
  g.act(1, { type: 'fold' });                        // correr na própria vez: adversário marca o que vale
  assert.deepStrictEqual(g.score, [6, 0]);
  assert.strictEqual(g.h.phase, 'reveal');
  g.act(0, { type: 'show' });
  assert.strictEqual(g.h.phase, 'handover');
}
{ // correr de um pedido dá o valor anterior
  const g = fixed();
  g.act(0, { type: 'raise' });
  g.act(1, { type: 'run' });
  assert.deepStrictEqual(g.score, [1, 0]);
}
{ // carta coberta: só da 2ª vaza em diante, não ganha, e o adversário não vê
  const g = fixed();
  assert(!g.isLegal(0, { type: 'play', index: 0, cov: true }), 'coberta na 1ª vaza');
  play(g, 0, '3♦'); play(g, 1, '5♣');                // J1 ganha a 1ª com o zap
  assert.strictEqual(g.h.turn, 1);
  play(g, 1, '7♦', true);                            // abre a 2ª coberta
  const v = g.viewFor(0);
  assert.deepStrictEqual(v.rounds[1].plays[1], { c: null, cov: true }, 'o adversário viu a carta coberta');
  assert(!JSON.stringify(v).includes('7♦'), 'vazou o valor da carta coberta');
  play(g, 0, '4♣');                                  // a carta mais fraca do baralho ganha de uma coberta
  assert.strictEqual(g.h.results[1], 0);
  play(g, 0, '2♦', true); play(g, 1, '6♦', true);    // as duas cobertas: vaza empata -> leva quem ganhou a 1ª
  assert.strictEqual(g.h.winner, 1);
  assert.deepStrictEqual(g.score, [0, 1]);
}
{ // mão de onze: decide jogar (vale 3) ou correr (1); ninguém pede truco
  let g = fixed([11, 5], 1);
  assert.strictEqual(g.h.kind, 'onze');
  assert.strictEqual(g.h.phase, 'onze');
  assert.strictEqual(g.h.turn, 0, 'quem tem 11 decide, mesmo sem ser mão');
  assert.deepStrictEqual(g.legal(0).map(a => a.type), ['go', 'fold']);
  g.act(0, { type: 'fold' });
  assert.deepStrictEqual(g.score, [11, 6], 'correr na mão de onze dá 1');
  g = fixed([11, 5], 1);
  g.act(0, { type: 'go' });
  assert.strictEqual(g.h.value, 3);
  assert.strictEqual(g.h.turn, 1, 'depois da decisão, joga quem é mão');
  assert(!g.canRaise(1) && !g.legal(1).some(a => a.type === 'raise'), 'truco na mão de onze');
  play(g, 1, '5♣'); play(g, 0, '3♦');
  assert(!g.canRaise(0) && !g.canRaise(1));
  play(g, 1, '7♦'); play(g, 0, '2♦');                // J0 ganha a 2ª
  play(g, 0, '4♣'); play(g, 1, '6♦');                // J1 ganha a 3ª -> mão de J1 valendo 3
  assert.deepStrictEqual(g.score, [11, 8]);
}
{ // 11 x 11: sem truco, sem correr, vale 1 e decide a partida
  const g = fixed([11, 11], 0);
  assert.strictEqual(g.h.kind, 'ferro');
  assert.deepStrictEqual([...new Set(g.legal(0).map(a => a.type))], ['play']);
  play(g, 0, '3♦'); play(g, 1, '5♣');
  play(g, 1, '7♦'); play(g, 0, '2♦');
  play(g, 0, '4♣'); play(g, 1, '6♦');
  assert(g.over && g.matchWinner === 1 && g.score[1] === 12);
}
{ // 11 x 11 empatado em tudo: ninguém marca e a próxima também é decisiva
  const TIE = { hands: [['3♦', '2♦', 'A♦'], ['3♠', '2♠', 'A♠']], vira: '6♣' };
  const g = fixed([11, 11], 0, TIE);
  play(g, 0, '3♦'); play(g, 1, '3♠');
  play(g, 0, '2♦'); play(g, 1, '2♠');
  play(g, 0, 'A♦'); play(g, 1, 'A♠');
  assert(!g.over && g.h.winner === null && g.h.phase === 'handover');
  g.act(0, { type: 'next' });
  assert.strictEqual(g.h.kind, 'ferro');
}
{ // relógio: ação automática
  const g = fixed();
  assert.deepStrictEqual(g.timeoutAction(0), { type: 'play', index: idx(g, 0, '4♣') });
  g.act(0, { type: 'raise' });
  assert.deepStrictEqual(g.timeoutAction(1), { type: 'run' });
  assert.deepStrictEqual(fixed([11, 3]).timeoutAction(0), { type: 'fold' });
}
{ // o view não vaza a mão do adversário
  const g = fixed();
  const v = JSON.stringify(g.viewFor(0));
  for (const id of FIX.hands[1]) assert(!v.includes(id), 'vazou ' + id);
}

/* ---------- self-play: invariantes, reprodutibilidade, replay ---------- */
const ids = B.PROFILES.map(p => p.id);
const recs = [];
let hands = 0, nobody = 0, onze = 0, ferro = 0, cov = 0, folds = 0;
const t0 = Date.now();
for (let i = 0; i < 400; i++) {
  const g = B.simulateMatch(ids[i % ids.length], ids[(i * 7 + 3) % ids.length], { seed: 'teste-' + i });
  assert(g.over, 'partida não terminou');
  assert(g.score[g.matchWinner] >= 12 && g.score[1 - g.matchWinner] < 12, 'placar inválido ' + g.score);
  recs.push(g.record);
  for (const h of g.record.hands) {
    hands++;
    if (h.winner === null) nobody++;
    if (h.kind === 'onze') onze++;
    if (h.kind === 'ferro') ferro++;
    assert([0, 1, 3, 6, 9, 12].includes(h.points));
    let last = null;
    for (const ev of h.events) {
      if (ev.t === 'play' && ev.cov) { cov++; assert(ev.r >= 1, 'coberta na 1ª vaza'); }
      if (ev.t === 'fold') folds++;
      if (ev.t === 'raise') {
        assert.strictEqual(h.kind, 'normal', 'pedido de truco em mão especial');
        assert.notStrictEqual(ev.p, last, 'mesmo jogador pediu duas vezes seguidas');
        last = ev.p;
      }
    }
    if (h.kind === 'ferro') assert(h.points <= 1 && h.how === 'cards');
    if (h.kind === 'onze') assert(h.points === 3 || (h.points === 1 && h.how === 'onze-run') || h.points === 0);
  }
}
console.log(`ok: 400 partidas, ${hands} mãos em ${Date.now() - t0} ms (onze: ${onze}, 11x11: ${ferro}, cobertas: ${cov}, sem ponto: ${nobody})`);
assert(onze > 50 && ferro > 5 && cov > 50, 'casos especiais não apareceram');

// mesma semente -> mesma partida, jogada por jogada
assert.deepStrictEqual(B.simulateMatch('blefador', 'certinho', { seed: 'rep' }).record, B.simulateMatch('blefador', 'certinho', { seed: 'rep' }).record);

// conferência da semente e replay de todas as partidas
for (const r of recs) {
  assert(E.verifyRecord(r).ok, 'semente não confere');
  const rp = E.replay(r);
  assert(rp.ok, 'replay falhou: ' + rp.error);
  assert.deepStrictEqual(rp.game.score, r.final);
}
{ // registro adulterado é detectado
  const bad = JSON.parse(JSON.stringify(recs[0]));
  bad.hands[0].start[0][0] = bad.hands[0].start[0][0] === '4♣' ? '5♣' : '4♣';
  assert(!E.verifyRecord(bad).ok, 'não detectou carta trocada');
  const bad2 = JSON.parse(JSON.stringify(recs[0]));
  bad2.hands[0].winner = 1 - (bad2.hands[0].winner || 0);
  assert(!E.replay(bad2).ok, 'não detectou resultado trocado');
}
{ // registro no formato antigo (v1) continua legível
  const g = new Game({ legacy: true, seed: 'v1' }).start();
  const b = [B.createBot('aleatorio', E.rngFrom(E.sha256('a'))), B.createBot('aleatorio', E.rngFrom(E.sha256('b')))];
  let n = 0;
  while (!g.over && n++ < 3000) {
    if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
    const p = g.h.turn; let a = b[p].decide(g.viewFor(p));
    if (!g.isLegal(p, a)) a = g.legal(p)[0];
    g.act(p, a);
  }
  const old = { id: 'antiga', ts: 1, kind: 'humano', names: ['Você', 'Bot'], botIds: [null, 'aleatorio'], score: g.score, winner: g.matchWinner, record: { names: ['Você', 'Bot'], hands: g.record.hands } };
  const ex = A.extractDecisions(old);
  assert(ex.ok && ex.rows.length > 5 && ex.rows[0].regras === E.RULES_LEGACY, 'v1 ilegível: ' + ex.error);
}

/* ---------- análise ---------- */
const t1 = Date.now();
const an = A.analyze(recs.slice(0, 150).concat([recs[0]]));
assert.strictEqual(an.quality.duplicadas, 1);
assert.strictEqual(an.quality.corrompidas, 0);
assert(an.rows.length > 5000);
assert(an.rows.every(r => A.COLS.every(c => r[c] !== undefined)), 'coluna faltando');
const prof = Object.fromEntries(an.profiles.map(p => [p.quem, p]));
assert(prof.blefador.blefe > prof.certinho.blefe * 2, 'o perfil não separa blefador de certinho');
assert(prof.medroso.corre > prof.maluco.corre + 0.2, 'o perfil não separa medroso de maluco');
assert(A.toCSV(an.rows.slice(0, 3)).split('\n').length === 4);
console.log(`análise: ${an.rows.length} decisões de 150 partidas em ${Date.now() - t1} ms; chi2 do baralho = ${an.deck.chi2.toFixed(1)} (limite ${an.deck.limite5})`);
console.log('blefe  — blefador:', prof.blefador.blefe.toFixed(2), '| certinho:', prof.certinho.blefe.toFixed(2));
console.log('corre  — medroso:', prof.medroso.corre.toFixed(2), '| maluco:', prof.maluco.corre.toFixed(2));

/* ---------- força relativa dos bots ---------- */
function duel(x, y, n) {
  let w = 0;
  for (let i = 0; i < n; i++) if (B.simulateMatch(x, y, { seed: `d-${x}-${y}-${i}`, firstMao: i % 2 }).matchWinner === 0) w++;
  const ic = A.wilson(w, n);
  return `${(ic.p * 100).toFixed(0)}% (IC 95%: ${(ic.lo * 100).toFixed(0)}–${(ic.hi * 100).toFixed(0)}%)`;
}
for (const id of ['estrategista', 'certinho', 'blefador', 'maluco', 'medroso']) console.log(`${id} vs aleatorio: ${duel(id, 'aleatorio', 200)}`);
console.log('estrategista vs maluco:', duel('estrategista', 'maluco', 200));
console.log('estrategista vs medroso:', duel('estrategista', 'medroso', 200));
