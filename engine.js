/* Truco Paulista 1x1 — motor de regras v2 (especificação: ../REGRAS.md)
 * Sem dependências. Navegador: window.TrucoEngine. Node: module.exports.
 *
 * O motor é a única fonte da verdade do jogo:
 *  - sorteia as cartas a partir de uma SEMENTE (reproduzível e conferível);
 *  - diz quais ações são legais; aplica a ação; registra TUDO em `record`;
 *  - entrega a cada jogador só o que ele pode ver (`viewFor`).
 */
(function (root) {
  'use strict';

  const RULES_VERSION = 'paulista-1x1-v2.1';
  const RULES_LEGACY = 'paulista-1x1-v1';
  const RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3']; // fraca -> forte
  const SUITS = ['♦', '♠', '♥', '♣'];                              // fraco -> forte (só entre manilhas)
  const LEVELS = [1, 3, 6, 9, 12];
  const LEVEL_NAME = { 3: 'TRUCO', 6: 'SEIS', 9: 'NOVE', 12: 'DOZE' };

  /* ---------- cartas ---------- */
  function card(r, s) { return { r, s, id: RANKS[r] + SUITS[s] }; }
  function cardFromId(id) { return card(RANKS.indexOf(id.slice(0, -1)), SUITS.indexOf(id.slice(-1))); }
  function makeDeck() {
    const d = [];
    for (let r = 0; r < 10; r++) for (let s = 0; s < 4; s++) d.push(card(r, s));
    return d;
  }
  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function manilhaRank(vira) { return (vira.r + 1) % 10; }
  function strength(c, mr) { return c.r === mr ? 100 + c.s : c.r; }
  /* força de uma jogada na vaza: carta coberta não ganha de nada */
  function playStrength(pl, mr) { return pl.cov ? -1 : strength(pl.c, mr); }
  function nextLevel(v) { return LEVELS[LEVELS.indexOf(v) + 1]; }

  /* ---------- semente: sha256 + gerador determinístico ---------- */
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(msg) {
    const data = new TextEncoder().encode(msg);
    const l = data.length, padLen = ((l + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(padLen);
    buf.set(data); buf[l] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(l / 536870912));
    dv.setUint32(padLen - 4, (l * 8) >>> 0);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Uint32Array(64);
    const rr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < padLen; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10))) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
    }
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }
  function rngFrom(hex) { // sfc32 semeado com 128 bits do hash
    let a = parseInt(hex.slice(0, 8), 16) | 0, b = parseInt(hex.slice(8, 16), 16) | 0,
      c = parseInt(hex.slice(16, 24), 16) | 0, d = parseInt(hex.slice(24, 32), 16) | 0;
    const f = function () {
      const t = (a + b | 0) + d | 0;
      d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); c = c + t | 0;
      return (t >>> 0) / 4294967296;
    };
    for (let i = 0; i < 12; i++) f();
    return f;
  }
  function randomSeed() {
    const b = new Uint8Array(16);
    const cr = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) ? globalThis.crypto : null;
    if (cr) cr.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }
  /* distribuição da mão `no` de uma partida: depende SÓ da semente */
  function dealFor(seed, no) {
    const deck = shuffle(makeDeck(), rngFrom(sha256(seed + ':mao:' + no)));
    const hands = [[], []];
    for (let i = 0; i < 3; i++) { hands[0].push(deck.pop().id); hands[1].push(deck.pop().id); }
    return { hands, vira: deck.pop().id };
  }
  function firstMaoFor(seed) { return parseInt(sha256(seed + ':primeira').slice(0, 2), 16) & 1; }

  /* Resultados por vaza: 0 | 1 | 't'. Retorna {done, winner} (winner null = ninguém marca). */
  function resolveResults(r) {
    const [a, b, c] = r;
    if (r.length >= 2) {
      if (a !== 't' && b === a) return { done: true, winner: a };
      if (a !== 't' && b === 't') return { done: true, winner: a };
      if (a === 't' && b !== 't') return { done: true, winner: b };
    }
    if (r.length === 3) {
      if (c !== 't') return { done: true, winner: c };
      if (a !== 't') return { done: true, winner: a };
      return { done: true, winner: null };
    }
    return { done: false, winner: null };
  }

  const ACTION_EVENTS = { play: 1, raise: 1, accept: 1, run: 1, fold: 1, go: 1, reveal: 1 };

  class Game {
    /* opções: names, players (metadados p/ o registro), target, seed, firstMao (0|1),
     *         dealFn(no) -> {hands:[[ids],[ids]], vira:id} (replay), legacy (regras v1), now() (relógio) */
    constructor(o = {}) {
      this.target = o.target || 12;
      this.names = o.names || ['Jogador A', 'Jogador B'];
      this.legacy = !!o.legacy;
      this.seed = o.seed || randomSeed();
      this.commit = sha256(this.seed);
      this.dealFn = o.dealFn || null;
      this.now = o.now || null;
      this.score = [0, 0];
      const fm = (o.firstMao === 0 || o.firstMao === 1) ? o.firstMao : firstMaoFor(this.seed);
      this.dealer = 1 - fm;
      this.handNo = 0;
      this.seq = 0;            // contador de ações (muda a cada mudança de estado)
      this.over = false;
      this.matchWinner = null;
      this.record = {
        schema: 2, rules: this.legacy ? RULES_LEGACY : RULES_VERSION,
        commit: this.commit, seed: this.seed, target: this.target,
        names: this.names.slice(), players: o.players || null, firstMao: fm, hands: []
      };
      this.listeners = [];
      this.h = null;
      this._meta = null;
      this._lastT = this.now ? this.now() : 0;
    }

    on(fn) { this.listeners.push(fn); }
    emit(ev) {
      if (ACTION_EVENTS[ev.t]) {
        if (this.now) ev.ms = Math.max(0, Math.round(this.now() - this._lastT));
        if (this._meta && this._meta.auto) ev.auto = true;
      }
      this.h.rec.events.push(ev);
      for (const f of this.listeners) f(ev, this);
    }

    start() { this.startHand(); return this; }

    startHand() {
      if (this.handNo > 0) this.dealer = 1 - this.dealer;
      this.handNo++;
      const d = this.dealFn ? this.dealFn(this.handNo) : dealFor(this.seed, this.handNo);
      const hands = d.hands.map(hh => hh.map(cardFromId));
      const vira = cardFromId(d.vira);
      const mao = 1 - this.dealer;
      const T = this.target - 1, s = this.score;
      const kind = this.legacy ? 'normal' : (s[0] === T && s[1] === T) ? 'ferro' : (s[0] === T || s[1] === T) ? 'onze' : 'normal';
      const onzeP = kind === 'onze' ? (s[0] === T ? 0 : 1) : null;
      const rec = {
        no: this.handNo, dealer: this.dealer, mao, vira: vira.id, kind, scoreBefore: s.slice(),
        start: [hands[0].map(c => c.id), hands[1].map(c => c.id)],
        events: [], value: 1, winner: null, points: 0, how: null, score: null
      };
      this.record.hands.push(rec);
      this.h = {
        no: this.handNo, dealer: this.dealer, mao, vira, mr: manilhaRank(vira), hands, kind, onzeP,
        rounds: [{ leader: mao, plays: [null, null], winner: null }], roundIdx: 0, results: [],
        toPlay: mao, turn: kind === 'onze' ? onzeP : mao, phase: kind === 'onze' ? 'onze' : 'turn',
        value: 1, lastRaiser: null, pending: null, winner: null, points: 0, how: null, rec
      };
      this.emit({ t: 'deal', no: this.handNo, mao, dealer: this.dealer, vira: vira.id, kind });
      this.seq++;
      if (this.now) this._lastT = this.now();
    }

    canRaise(p) {
      const h = this.h;
      return !this.over && h.phase === 'turn' && h.turn === p && h.kind === 'normal' && h.lastRaiser !== p && h.value < 12;
    }
    canFold(p) {
      const h = this.h;
      return !this.over && !this.legacy && h.phase === 'turn' && h.turn === p && h.kind !== 'ferro';
    }
    canCover() { return !this.legacy && this.h.roundIdx >= 1; }

    legal(p) {
      const h = this.h, out = [];
      if (this.over || !h) return out;
      if (h.phase === 'handover') return [{ type: 'next' }];
      if (h.turn !== p) return out;
      if (h.phase === 'onze') {
        out.push({ type: 'go' }, { type: 'fold' });
      } else if (h.phase === 'turn') {
        h.hands[p].forEach((c, i) => out.push({ type: 'play', index: i, card: c.id }));
        if (this.canCover()) h.hands[p].forEach((c, i) => out.push({ type: 'play', index: i, card: c.id, cov: true }));
        if (this.canRaise(p)) out.push({ type: 'raise', level: nextLevel(h.value) });
        if (this.canFold(p)) out.push({ type: 'fold' });
      } else if (h.phase === 'response') {
        out.push({ type: 'accept' }, { type: 'run' });
        if (h.pending.level < 12) out.push({ type: 'raise', level: nextLevel(h.pending.level) });
      } else if (h.phase === 'reveal') {
        out.push({ type: 'show' }, { type: 'hide' });
      }
      return out;
    }
    isLegal(p, a) {
      return this.legal(p).some(x => x.type === a.type && (a.type !== 'play' || (x.index === a.index && !!x.cov === !!a.cov)));
    }

    /* O que o relógio faz por você quando o tempo acaba (REGRAS.md, "Tempo"). */
    timeoutAction(p) {
      const h = this.h;
      if (h.phase === 'response') return { type: 'run' };
      if (h.phase === 'onze') return { type: 'fold' };
      if (h.phase === 'reveal') return { type: 'hide' };
      let bi = 0;
      h.hands[p].forEach((c, i) => { if (strength(c, h.mr) < strength(h.hands[p][bi], h.mr)) bi = i; });
      return { type: 'play', index: bi };
    }

    /* Só o que o jogador p pode saber. Bots e modelos recebem apenas isto. */
    viewFor(p) {
      const h = this.h;
      const seePlay = (pl, q) => !pl ? null : (pl.cov && q !== p) ? { c: null, cov: true } : { c: pl.c, cov: pl.cov };
      return {
        me: p, names: this.names, handNo: h.no, phase: h.phase, turn: h.turn, toPlay: h.toPlay,
        kind: h.kind, onzeP: h.onzeP,
        hand: h.hands[p].slice(), oppCount: h.hands[1 - p].length,
        vira: h.vira, manilha: h.mr,
        rounds: h.rounds.map(r => ({ leader: r.leader, plays: [seePlay(r.plays[0], 0), seePlay(r.plays[1], 1)], winner: r.winner })),
        roundIdx: h.roundIdx, results: h.results.slice(),
        value: h.value, pending: h.pending ? { by: h.pending.by, level: h.pending.level } : null,
        lastRaiser: h.lastRaiser, canRaise: this.canRaise(p), canFold: this.canFold(p), canCover: this.canCover(),
        score: this.score.slice(), mao: h.mao, dealer: h.dealer, target: this.target,
        legal: this.legal(p),
        ev: h.rec.events.map(e => e.t === 'play' && e.cov && e.p !== p ? Object.assign({}, e, { c: null }) : e) // o que aconteceu nesta mão; a carta coberta do outro não aparece
      };
    }

    act(p, a, meta) {
      const h = this.h;
      if (this.over) throw new Error('partida encerrada');
      if (a.type === 'next') {
        if (h.phase !== 'handover') throw new Error('não é hora de próxima mão');
        return this.startHand();
      }
      if (!this.isLegal(p, a)) throw new Error('ação ilegal: ' + JSON.stringify(a) + ' (jogador ' + p + ', fase ' + h.phase + ')');
      this._meta = meta || null;
      try { this._apply(p, a); } finally { this._meta = null; }
      this.seq++;
      if (this.now) this._lastT = this.now();
    }

    _apply(p, a) {
      const h = this.h;
      if (a.type === 'play') {
        const c = h.hands[p].splice(a.index, 1)[0];
        const rd = h.rounds[h.roundIdx];
        rd.plays[p] = { c, cov: !!a.cov };
        const ev = { t: 'play', p, c: c.id, r: h.roundIdx };
        if (a.cov) ev.cov = true;
        this.emit(ev);
        if (rd.plays[1 - p]) this.closeRound();
        else h.toPlay = h.turn = 1 - p;
      } else if (a.type === 'go') {               // mão de onze: decidiu jogar, vale 3
        h.value = 3;
        h.phase = 'turn';
        h.turn = h.toPlay;
        this.emit({ t: 'go', p });
      } else if (a.type === 'fold') {             // correr na própria vez (sem pedido pendente)
        const onzeDecision = h.phase === 'onze';
        this.emit({ t: 'fold', p });
        this.endHand(1 - p, h.value, onzeDecision ? 'onze-run' : 'fold');
      } else if (a.type === 'raise') {
        if (h.phase === 'response') h.value = h.pending.level; // aumentou: aceita o anterior e pede o próximo
        h.pending = { by: p, level: nextLevel(h.value) };
        h.phase = 'response';
        h.turn = 1 - p;
        this.emit({ t: 'raise', p, level: h.pending.level });
      } else if (a.type === 'accept') {
        h.value = h.pending.level;
        h.lastRaiser = h.pending.by;
        h.pending = null;
        h.phase = 'turn';
        h.turn = h.toPlay;
        this.emit({ t: 'accept', p, value: h.value });
      } else if (a.type === 'run') {
        const by = h.pending.by;
        this.emit({ t: 'run', p });
        this.endHand(by, h.value, 'run');
      } else if (a.type === 'show' || a.type === 'hide') {
        if (a.type === 'show') this.emit({ t: 'reveal', p, shown: true, cards: h.hands[p].map(c => c.id) });
        else this.emit({ t: 'reveal', p, shown: false });
        h.phase = 'handover';
        h.turn = null;
      }
    }

    closeRound() {
      const h = this.h, rd = h.rounds[h.roundIdx];
      const x = playStrength(rd.plays[0], h.mr), y = playStrength(rd.plays[1], h.mr);
      const w = x > y ? 0 : y > x ? 1 : 't';
      rd.winner = w;
      h.results.push(w);
      this.emit({ t: 'round', r: h.roundIdx, w });
      const res = resolveResults(h.results);
      if (res.done) return this.endHand(res.winner, h.value, 'cards');
      h.roundIdx++;
      const lead = w === 't' ? rd.leader : w; // empate: quem abriu abre de novo
      h.rounds.push({ leader: lead, plays: [null, null], winner: null });
      h.toPlay = h.turn = lead;
    }

    endHand(w, points, how) {
      const h = this.h;
      h.winner = w; h.points = w == null ? 0 : points; h.how = how; h.pending = null;
      if (w != null) this.score[w] += points;
      Object.assign(h.rec, { value: h.value, winner: w, points: h.points, how, score: this.score.slice() });
      this.emit({ t: 'hand', w, points: h.points, how, score: this.score.slice() });
      if (this.score[0] >= this.target || this.score[1] >= this.target) {
        this.over = true;
        this.matchWinner = this.score[0] >= this.target ? 0 : 1;
        h.phase = 'over'; h.turn = null;
        this.record.final = this.score.slice();
        this.record.winner = this.matchWinner;
        this.emit({ t: 'match', w: this.matchWinner });
        return;
      }
      if (how !== 'cards') { h.phase = 'reveal'; h.turn = w; } // quem ganhou sem mostrar pode mostrar a mão
      else { h.phase = 'handover'; h.turn = null; }
    }
  }

  /* ---------- conferência e replay ---------- */
  /* Confere que o compromisso bate com a semente e que as cartas de cada mão saem dela. */
  function verifyRecord(rec) {
    if (!rec.seed || !rec.commit) return { ok: false, reason: 'sem semente' };
    const commitOk = sha256(rec.seed) === rec.commit;
    const bad = [];
    for (const hd of rec.hands) {
      const d = dealFor(rec.seed, hd.no);
      if (d.vira !== hd.vira || d.hands[0].join() !== hd.start[0].join() || d.hands[1].join() !== hd.start[1].join()) bad.push(hd.no);
    }
    return { ok: commitOk && !bad.length, commitOk, dealsOk: !bad.length, bad };
  }

  /* Refaz uma partida gravada, ação por ação. onDecision(game, p, action, ev) é chamado ANTES de cada ação.
   * Devolve {ok, error, game}: ok=false quando o registro não bate com as regras (dado corrompido). */
  function replay(rec, onDecision) {
    const legacy = rec.rules === RULES_LEGACY || !rec.schema || rec.schema < 2;
    if (!rec.hands || !rec.hands.length) return { ok: false, error: 'sem mãos' };
    const g = new Game({
      legacy, names: rec.names, target: rec.target || 12, firstMao: rec.hands[0].mao, seed: rec.seed || 'replay',
      dealFn: no => ({ hands: rec.hands[no - 1].start, vira: rec.hands[no - 1].vira })
    });
    try {
      g.start();
      for (let i = 0; i < rec.hands.length; i++) {
        const hd = rec.hands[i];
        if (i > 0) g.act(0, { type: 'next' });
        if (g.h.mao !== hd.mao) throw new Error('mão ' + hd.no + ': quem abre não bate');
        for (const ev of hd.events) {
          if (!ACTION_EVENTS[ev.t]) continue;
          let a;
          if (ev.t === 'play') {
            const index = g.h.hands[ev.p].findIndex(c => c.id === ev.c);
            if (index < 0) throw new Error('mão ' + hd.no + ': carta ' + ev.c + ' não está na mão');
            a = { type: 'play', index, cov: !!ev.cov };
          } else if (ev.t === 'reveal') a = { type: ev.shown ? 'show' : 'hide' };
          else a = { type: ev.t };
          if (onDecision) onDecision(g, ev.p, a, ev, hd);
          g.act(ev.p, a);
        }
        if (hd.winner !== undefined && hd.how && (g.h.winner !== hd.winner || g.h.points !== hd.points))
          throw new Error('mão ' + hd.no + ': resultado gravado não bate com o replay');
      }
    } catch (e) { return { ok: false, error: e.message, game: g }; }
    return { ok: true, game: g };
  }

  const api = {
    Game, RULES_VERSION, RULES_LEGACY, RANKS, SUITS, LEVELS, LEVEL_NAME,
    card, cardFromId, makeDeck, shuffle, manilhaRank, strength, playStrength, nextLevel, resolveResults,
    sha256, rngFrom, randomSeed, dealFor, firstMaoFor, verifyRecord, replay
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TrucoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
