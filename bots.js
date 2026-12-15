/* Bots do Truco Lab (regras v2).
 * Cada bot decide só com o `view` do seu lado (engine.viewFor): nunca vê a mão do adversário
 * nem o valor de uma carta coberta.
 * Os números dos perfis são PROVISÓRIOS (PARAMS_VERSION): servem de adversários de treino e de
 * linha de base. O objetivo do estudo é medir e substituir esses números com dados.
 */
(function (root) {
  'use strict';
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.TrucoEngine;
  const { Game, makeDeck, strength, resolveResults, LEVELS, sha256, rngFrom } = E;
  const PARAMS_VERSION = 'perfis-v0.2';

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  /* ---------- estimador: chance de ganhar a mão (Monte Carlo) ----------
   * Sorteia mãos possíveis para o adversário e joga o resto da mão com uma regra simples
   * (quem abre joga a mais forte; quem responde usa a menor carta que ganha).
   * É uma medida de FORÇA DA MÃO, não a jogada ótima. Trabalha só com números (forças). */
  function takeStrongest(a) {
    let bi = 0;
    for (let i = 1; i < a.length; i++) if (a[i] > a[bi]) bi = i;
    return a.splice(bi, 1)[0];
  }
  function takeFollow(a, vs) { // a mais fraca que vence; senão empata; senão a mais fraca
    let win = -1, tie = -1, weak = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] < a[weak]) weak = i;
      if (a[i] > vs && (win < 0 || a[i] < a[win])) win = i;
      if (a[i] === vs) tie = i;
    }
    return a.splice(win >= 0 ? win : tie >= 0 ? tie : weak, 1)[0];
  }
  function rollout(my, op, res0, lead0, cm0, co0) {
    const res = res0.slice();
    let lead = lead0, cm = cm0, co = co0;
    for (let g = 0; g < 4; g++) {
      if (lead === 0) {
        if (cm === null) cm = takeStrongest(my);
        if (co === null) co = takeFollow(op, cm);
      } else {
        if (co === null) co = takeStrongest(op);
        if (cm === null) cm = takeFollow(my, co);
      }
      const w = cm > co ? 0 : co > cm ? 1 : 't';
      res.push(w);
      const r = resolveResults(res);
      if (r.done) return r.winner;
      if (w !== 't') lead = w;
      cm = null; co = null;
    }
    return null;
  }
  function estimate(view, rng, N = 140) {
    const mr = view.manilha, me = view.me;
    const known = new Set([view.vira.id]);
    view.hand.forEach(c => known.add(c.id));
    view.rounds.forEach(r => r.plays.forEach(pl => pl && pl.c && known.add(pl.c.id)));
    const pool = makeDeck().filter(c => !known.has(c.id)).map(c => strength(c, mr));
    const mine = view.hand.map(c => strength(c, mr));
    const k = view.oppCount;
    const cur = view.rounds[view.roundIdx];
    const ps = pl => !pl ? null : pl.cov ? -1 : strength(pl.c, mr);
    const cm0 = ps(cur.plays[me]), co0 = ps(cur.plays[1 - me]);
    const resRel = view.results.map(w => w === 't' ? 't' : (w === me ? 0 : 1));
    const leadRel = cur.leader === me ? 0 : 1;
    let win = 0, lose = 0;
    for (let n = 0; n < N; n++) {
      for (let i = 0; i < k; i++) {
        const j = i + Math.floor(rng() * (pool.length - i));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const r = rollout(mine.slice(), pool.slice(0, k), resRel, leadRel, cm0, co0);
      if (r === 0) win++; else if (r === 1) lose++;
    }
    return { win: win / N, lose: lose / N, none: 1 - (win + lose) / N };
  }

  /* ---------- escolha de carta ---------- */
  function pickCard(view, P, p, rng) {
    const mr = view.manilha;
    const hand = view.hand.map((c, i) => ({ i, s: strength(c, mr) })).sort((a, b) => a.s - b.s);
    const play = (i, cov) => cov ? { type: 'play', index: i, cov: true } : { type: 'play', index: i };
    const cur = view.rounds[view.roundIdx];
    const opp = cur.plays[1 - view.me];
    if (opp) {                                   // respondendo
      const os = opp.cov ? -1 : strength(opp.c, mr);
      const win = hand.find(x => x.s > os);
      if (win) return play(win.i);
      const tie = hand.find(x => x.s === os);
      if (tie) return play(tie.i);
      // vai perder a vaza de qualquer jeito: descarta a menor, às vezes coberta (esconde informação)
      return play(hand[0].i, view.canCover && rng() < P.cover);
    }
    // abrindo a vaza
    if (view.roundIdx === 0 && hand.length === 3 && p >= 0.7 && rng() < P.trap) return play(hand[0].i); // entrega a 1ª de propósito
    return play(hand[hand.length - 1].i);
  }

  /* ---------- decisão ---------- */
  function decide(view, P, rng) {
    const has = t => view.legal.some(x => x.type === t);
    const me = view.me, opp = 1 - me;
    if (view.phase === 'reveal') return { type: rng() < P.showRate ? 'show' : 'hide' };
    const est = estimate(view, rng, P.samples || 140);
    const p = clamp(est.win + (rng() - 0.5) * 2 * P.noise);

    if (view.phase === 'onze') {
      // Jogar vale 3 (ganhando, fecha a partida); correr dá 1 ao adversário.
      // Quanto mais perto o adversário está de 12, mais caro é perder os 3.
      const s = view.score[opp];
      const base = s >= 10 ? 0.50 : s === 9 ? 0.60 : 0.30;
      return { type: p >= base + P.onzeAdj ? 'go' : 'fold' };
    }
    if (view.phase === 'response') {
      const idx = LEVELS.indexOf(view.pending.level);       // 1..4
      const need = P.acceptMin + (idx - 1) * 0.05;
      if (has('raise') && ((p >= P.raiseMin + 0.04 * idx && rng() < P.aggr) || (p < 0.4 && rng() < P.bluff * 0.25))) return { type: 'raise' };
      // se correr já dá a partida ao adversário, não há o que poupar: joga
      const runLosesMatch = view.score[opp] + view.value >= view.target;
      return { type: (p >= need || runLosesMatch) ? 'accept' : 'run' };
    }
    if (has('raise')) {
      const idx = LEVELS.indexOf(view.value);
      const strong = p >= P.raiseMin + 0.03 * idx;
      const bluff = p < 0.42 && rng() < P.bluff * 0.35;
      // se perder esta mão já dá a partida ao adversário, pedir não custa nada (e ele pode correr)
      const nothingToLose = view.score[opp] + view.value >= view.target && rng() < 0.9;
      if ((strong && rng() < P.aggr) || bluff || nothingToLose) return { type: 'raise' };
    }
    // perfis que largam a mão fraca sem esperar o pedido (medido em jogador humano)
    if (P.foldTurn && view.canFold && view.phase === 'turn' && p < 0.15 && rng() < P.foldTurn) return { type: 'fold' };
    return pickCard(view, P, p, rng);
  }

  function decideRandom(view, rng) {
    const has = t => view.legal.some(x => x.type === t);
    if (view.phase === 'reveal') return { type: rng() < 0.5 ? 'show' : 'hide' };
    if (view.phase === 'onze') return { type: rng() < 0.5 ? 'go' : 'fold' };
    if (view.phase === 'response') {
      const r = rng();
      if (r < 0.5) return { type: 'accept' };
      if (r < 0.8 || !has('raise')) return { type: 'run' };
      return { type: 'raise' };
    }
    if (has('raise') && rng() < 0.08) return { type: 'raise' };
    const a = { type: 'play', index: Math.floor(rng() * view.hand.length) };
    if (view.canCover && rng() < 0.15) a.cov = true;
    return a;
  }

  /* ---------- perfis ----------
   * acceptMin: chance mínima de ganhar para aceitar um truco      raiseMin: para pedir por valor
   * bluff: propensão a pedir com mão fraca                         trap: entregar a 1ª vaza com mão forte
   * noise: erro de avaliação da própria mão                        aggr: frequência com que pede quando pode
   * showRate: mostra a mão quando o outro corre                    cover: descarta coberta quando vai perder a vaza
   * onzeAdj: ajuste do limiar de jogar a mão de onze (negativo = joga mais) */
  const PROFILES = [
    { id: 'estrategista', name: 'Estrategista', emoji: '🧠', desc: 'Equilibrado. Garante a primeira vaza e, às vezes, entrega de propósito para atrair um truco.',
      tags: { agressividade: 3, blefe: 2 }, P: { acceptMin: 0.48, raiseMin: 0.68, bluff: 0.10, trap: 0.30, noise: 0.06, aggr: 0.85, showRate: 0.30, cover: 0.50, onzeAdj: 0 } },
    { id: 'certinho', name: 'Certinho', emoji: '🧐', desc: 'Só pede truco com mão forte e raramente blefa. Previsível, mas difícil de enganar.',
      tags: { agressividade: 2, blefe: 1 }, P: { acceptMin: 0.56, raiseMin: 0.78, bluff: 0.02, trap: 0.05, noise: 0.04, aggr: 0.90, showRate: 0.50, cover: 0.20, onzeAdj: 0.05 } },
    { id: 'blefador', name: 'Blefador', emoji: '🎭', desc: 'Pede truco até com mão ruim e gosta de dar falsa esperança. Difícil de ler.',
      tags: { agressividade: 4, blefe: 5 }, P: { acceptMin: 0.45, raiseMin: 0.62, bluff: 0.30, trap: 0.25, noise: 0.08, aggr: 0.90, showRate: 0.15, cover: 0.80, onzeAdj: -0.05 } },
    { id: 'maluco', name: 'Maluco', emoji: '🤪', desc: 'Aceita quase tudo, sobe sem pensar e joga na intuição. Variância alta.',
      tags: { agressividade: 5, blefe: 4 }, P: { acceptMin: 0.30, raiseMin: 0.45, bluff: 0.45, trap: 0.05, noise: 0.25, aggr: 0.90, showRate: 0.60, cover: 0.30, onzeAdj: -0.15 } },
    { id: 'medroso', name: 'Medroso', emoji: '😰', desc: 'Corre fácil. Só encara a aposta com mão muito forte.',
      tags: { agressividade: 1, blefe: 0 }, P: { acceptMin: 0.68, raiseMin: 0.85, bluff: 0.00, trap: 0.00, noise: 0.04, aggr: 0.60, showRate: 0.50, cover: 0.10, onzeAdj: 0.10 } },
    { id: 'aleatorio', name: 'Aleatório', emoji: '🎲', desc: 'Joga ao acaso. Serve de linha de base: qualquer bot sério deve ganhar dele.',
      tags: { agressividade: 2, blefe: 2 }, P: null }
  ];

  function createBot(id, rng = Math.random) {
    let prof = PROFILES.find(p => p.id === id);
    if (!prof && id === 'mestre' && typeof module !== 'undefined' && module.exports) { require('./mestre.js'); prof = PROFILES.find(p => p.id === id); }
    if (!prof) throw new Error('bot desconhecido: ' + id);
    return {
      id: prof.id, name: prof.name, emoji: prof.emoji,
      decide: prof.make ? prof.make(rng) : (view => prof.P ? decide(view, prof.P, rng) : decideRandom(view, rng))
    };
  }
  /* bot a partir de números soltos (grade de perfis, clone de um jogador) */
  function createBotFromParams(P, rng = Math.random, name = 'custom') {
    return { id: name, name, emoji: '🤖', decide: view => decide(view, P, rng) };
  }
  function register(prof) { if (!PROFILES.some(p => p.id === prof.id)) PROFILES.unshift(prof); }
  const playerMeta = id => ({ type: 'bot', id, params: PARAMS_VERSION });

  /* Partida sem interface (self-play). Com `seed`, a partida inteira é reproduzível:
   * as cartas saem da semente e as decisões dos bots também. */
  function simulateMatch(idA, idB, opts = {}) {
    const seed = opts.seed || E.randomSeed();
    const b0 = createBot(idA, rngFrom(sha256(seed + ':bot0')));
    const b1 = createBot(idB, rngFrom(sha256(seed + ':bot1')));
    const names = idA === idB ? [b0.name + ' (A)', b1.name + ' (B)'] : [b0.name, b1.name];
    const g = new Game({ names, seed, firstMao: opts.firstMao, players: [playerMeta(idA), playerMeta(idB)] }).start();
    let guard = 0;
    while (!g.over && guard++ < 5000) {
      if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
      const p = g.h.turn, bot = p === 0 ? b0 : b1;
      let a = bot.decide(g.viewFor(p));
      if (!g.isLegal(p, a)) a = g.legal(p)[0];
      g.act(p, a);
    }
    g.record.kind = 'selfplay';
    g.record.id = 'sp-' + g.commit.slice(0, 16); // id único derivado da semente
    return g;
  }

  const api = { PROFILES, PARAMS_VERSION, createBot, createBotFromParams, register, decideWith: decide, playerMeta, simulateMatch, estimate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TrucoBots = api;
})(typeof window !== 'undefined' ? window : globalThis);
