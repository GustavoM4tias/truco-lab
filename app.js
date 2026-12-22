/* Truco Lab — interface (regras v2). Depende de engine.js, bots.js e analise.js. */
(function () {
  'use strict';
  const E = window.TrucoEngine, B = window.TrucoBots, A = window.TrucoAnalise, Voz = window.TrucoVoz;
  const { Game, RANKS, SUITS, LEVEL_NAME, cardFromId, manilhaRank } = E;
  const plural = (n, a, b) => n === 1 ? a : b;
  const $ = s => document.querySelector(s);

  /* ---------- utilidades ---------- */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(kid)); }
    return e;
  }
  const Store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const K_MATCHES = 'trucolab.matches';
  const SPEEDS = { lento: 1400, normal: 800, rapido: 280 };
  const HOSTED = location.protocol === 'https:';
  const K_APELIDO = 'trucolab.apelido', K_PASSE = 'trucolab.passe';
  const K_MEM = 'trucolab.memoria';
  const memLigada = () => Store.get(K_MEM) === 1; // desligada por padrão
  const apelido = () => String(Store.get(K_APELIDO, '') || '').trim().slice(0, 24);
  const noBanco = () => Net.ok && Net.info && Net.info.hospedado;   // versão hospedada, gravando no banco
  const noDisco = () => Net.ok && !noBanco();                       // servidor local, gravando em dados/
  const convidado = () => noBanco() && !Net.info.admin;             // no site, sem login: só joga contra o Mestre
  const ABAS_CONVIDADO = { play: 1, rules: 1 };
  const profile = id => B.PROFILES.find(p => p.id === id);
  const pct = (x, d = 0) => x == null ? '—' : (x * 100).toFixed(d) + '%';
  const when = ts => ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

  /* ---------- dados: disco (servidor local) ou navegador ---------- */
  const Net = {
    ok: false, info: null,
    async init() {
      if (!location.protocol.startsWith('http')) return;
      try { const r = await fetch('/api/ping', { headers: Net.head() }); if (r.ok) { Net.info = await r.json(); Net.ok = true; } } catch (e) { /* sem servidor */ }
    },
    head(extra) { const p = Store.get(K_PASSE, null), o = Object.assign({}, extra); if (p) o.authorization = 'Bearer ' + p; return o; },
    async get(url) { const r = await fetch(url, { headers: Net.head() }); if (!r.ok) throw new Error('falha ao ler ' + url); return r.json(); },
    async post(url, body) {
      const r = await fetch(url, { method: 'POST', headers: Net.head({ 'content-type': 'application/json' }), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('falha ao gravar');
      return r.json();
    }
  };
  const Data = {
    async list(fonte = 'jogadas', limite = 0) {
      if (Net.ok) return (await Net.get(`/api/partidas?fonte=${fonte}&limite=${limite}`)).map(r => { if (noBanco() && r.jogador && Array.isArray(r.names)) r.names[0] = r.jogador; return A.normalize(r); });
      return fonte === 'jogadas' ? Store.get(K_MATCHES, []).map(A.normalize) : [];
    },
    async save(rec) {
      if (apelido() && !rec.jogador) rec.jogador = apelido();
      if (Net.ok) { try { await Net.post('/api/partidas', rec); return 'disco'; } catch (e) { /* cai para o navegador */ } }
      const arr = Store.get(K_MATCHES, []);
      arr.unshift(rec);
      while (arr.length > 40) arr.pop();
      while (!Store.set(K_MATCHES, arr) && arr.length > 1) arr.pop();
      return 'navegador';
    },
    async importMany(arr) {
      const recs = arr.map(A.normalize);
      if (Net.ok) return (await Net.post('/api/partidas', recs)).gravadas;
      const cur = Store.get(K_MATCHES, []), ids = new Set(cur.map(m => A.normalize(m).id));
      const novo = recs.filter(r => !ids.has(r.id));
      Store.set(K_MATCHES, novo.concat(cur).slice(0, 40));
      return novo.length;
    }
  };

  /* ---------- cartas ---------- */
  function cardEl(c, mr, cls = '') {
    const red = c.s === 0 || c.s === 2, man = mr != null && c.r === mr;
    const e = h('div', { class: `card ${red ? 'red' : 'black'}${man ? ' manilha' : ''} ${cls}`.trim() },
      h('span', { class: 'tl' }, h('b', {}, RANKS[c.r]), h('i', {}, SUITS[c.s])),
      h('span', { class: 'mid' }, SUITS[c.s]),
      h('span', { class: 'br' }, h('b', {}, RANKS[c.r]), h('i', {}, SUITS[c.s])));
    if (man) e.append(h('em', { class: 'tag' }, 'manilha'));
    return e;
  }
  const backEl = (cls = '') => h('div', { class: 'card back ' + cls });
  const covTag = () => h('em', { class: 'tag cov' }, 'coberta');

  const KIND_LABEL = { onze: 'mão de onze', ferro: '11 x 11 · decisiva' };
  /* hideCov: índice do jogador cujas cartas cobertas não podem ser reveladas no texto (ou null) */
  function fmtEv(ev, names, hideCov = null) {
    const auto = ev.auto ? ' (relógio)' : '';
    switch (ev.t) {
      case 'deal': return { c: 'h', s: `Mão ${ev.no} · vira ${ev.vira} · manilha ${RANKS[manilhaRank(cardFromId(ev.vira))]} · ${names[ev.mao]} é mão${KIND_LABEL[ev.kind] ? ' · ' + KIND_LABEL[ev.kind] : ''}` };
      case 'play': return { c: '', s: ev.cov ? (ev.p === hideCov ? `${names[ev.p]} jogou uma carta coberta` : `${names[ev.p]} jogou ${ev.c} coberta${auto}`) : `${names[ev.p]} jogou ${ev.c}${auto}` };
      case 'round': return { c: '', s: ev.w === 't' ? `Vaza ${ev.r + 1}: empatou` : `Vaza ${ev.r + 1}: ${names[ev.w]} ganhou` };
      case 'raise': return { c: 'k', s: `${names[ev.p]} pediu ${LEVEL_NAME[ev.level]}! (vale ${ev.level})` };
      case 'accept': return { c: '', s: `${names[ev.p]} aceitou — vale ${ev.value}` };
      case 'run': return { c: 'r', s: `${names[ev.p]} correu do pedido${auto}` };
      case 'fold': return { c: 'r', s: `${names[ev.p]} correu da mão${auto}` };
      case 'go': return { c: 'k', s: `${names[ev.p]} decidiu jogar a mão de onze — vale 3` };
      case 'hand': return { c: 'k', s: ev.w == null ? 'Mão empatada: ninguém marca' : `${names[ev.w]} levou ${ev.points} ${plural(ev.points, 'ponto', 'pontos')} (${ev.score[0]} x ${ev.score[1]})` };
      case 'reveal': return { c: '', s: ev.shown ? `${names[ev.p]} mostrou a mão: ${ev.cards.join(' ')}` : `${names[ev.p]} preferiu não mostrar a mão` };
      case 'match': return { c: 'k', s: `Fim de jogo — ${names[ev.w]} venceu` };
    }
    return { c: '', s: '' };
  }

  /* =====================================================================
   * Tela de partida (humano × bot, ou bot × bot com cartas abertas)
   * ===================================================================== */
  class GameScreen {
    constructor(root, cfg) {
      this.root = root; this.cfg = cfg;
      this.god = cfg.kind === 'bots';
      this.bots = cfg.bots;                // [bot|null, bot]
      this.delay = SPEEDS[cfg.speed] || SPEEDS.normal;
      this.clock = cfg.clock || 0;         // segundos por jogada do humano (0 = sem relógio)
      this.game = new Game({ names: cfg.names, players: cfg.players, firstMao: cfg.firstMao, now: () => performance.now() });
      this.paused = false; this.log = []; this.bubble = null; this.seen = new Set();
      this.revealed = null; this.lastHand = null; this.saved = false; this.savedTo = null; this.dead = false;
      this.cover = false; this.foldArm = false; this.autoNote = false;
      this.timer = null; this.clockT = null; this.dkey = -1; this.deadline = 0;
      if (!this.god) Voz.entrar(this);
      this.game.on(ev => this.onEvent(ev));
      this.game.start();
      this.loop();
    }

    onEvent(ev) {
      this.log.push(fmtEv(ev, this.game.names, this.god ? null : 1));
      if (!this.god) Voz.evento(ev, this);
      if (ev.t === 'deal') { this.seen = new Set(); this.revealed = null; this.bubble = null; this.lastHand = null; }
      else if (ev.t === 'raise') this.bubble = { p: ev.p, text: LEVEL_NAME[ev.level] + '!' };
      else if (ev.t === 'accept') this.bubble = { p: ev.p, text: 'Aceito!', neg: true };
      else if (ev.t === 'run' || ev.t === 'fold') this.bubble = { p: ev.p, text: 'Corro!', neg: true };
      else if (ev.t === 'go') this.bubble = { p: ev.p, text: 'Vou jogar!' };
      else if (ev.t === 'play' || ev.t === 'round') this.bubble = null;
      else if (ev.t === 'hand') this.lastHand = ev;
      else if (ev.t === 'reveal' && ev.shown) this.revealed = { p: ev.p, cards: ev.cards.map(cardFromId), no: this.game.h.no };
    }

    /* --- fluxo --- */
    loop() {
      if (this.dead) return;
      clearTimeout(this.timer); clearTimeout(this.clockT);
      this.render();
      const g = this.game;
      if (!this.god) Voz.vez(this);
      if (g.over) { this.finish(false); return; }
      if (this.paused) return;
      if (g.h.phase === 'handover') {
        if (this.god) this.timer = setTimeout(() => { g.act(0, { type: 'next' }); this.loop(); }, Math.max(this.delay * 1.6, 350));
        return;
      }
      const who = g.h.turn;
      if (this.bots[who]) this.timer = setTimeout(() => this.botAct(who), this.delay);
      else if (this.clock) this.clockT = setTimeout(() => this.timeout(), Math.max(0, this.clockLeft()));
    }
    clockLeft() { // o prazo só recomeça quando o estado do jogo muda
      if (this.dkey !== this.game.seq) { this.dkey = this.game.seq; this.deadline = performance.now() + this.clock * 1000; }
      return this.deadline - performance.now();
    }
    timeout() {
      const g = this.game;
      if (this.dead || g.over || g.h.turn !== 0 || this.bots[0]) return;
      g.act(0, g.timeoutAction(0), { auto: true });
      this.autoNote = true; this.cover = false; this.foldArm = false;
      this.loop();
    }
    botAct(who) {
      const g = this.game;
      if (this.dead || g.over || g.h.turn !== who) return;
      let a = this.bots[who].decide(g.viewFor(who));
      if (!g.isLegal(who, a)) a = g.legal(who)[0];
      g.act(who, a);
      this.loop();
    }
    human(a) {
      const g = this.game;
      if (this.dead || g.over) return;
      g.act(0, a);
      this.cover = false; this.foldArm = false; this.autoNote = false;
      this.loop();
    }
    stepOnce() {
      const g = this.game;
      if (g.over) return;
      if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); this.loop(); }
      else this.botAct(g.h.turn);
    }
    /* grava a partida (inteira ou abandonada) */
    finish(abandoned) {
      if (this.saved) return;
      const g = this.game, rec = g.record;
      if (abandoned && !rec.hands.some(hd => hd.how)) return; // nada jogado: não vale como dado
      this.saved = true;
      rec.id = 'p-' + Date.now().toString(36) + '-' + g.seed.slice(0, 6);
      rec.ts = Date.now();
      rec.kind = this.god ? 'assistida' : 'humano';
      rec.clock = this.clock;
      if (this.cfg.memoria) rec.memoria = this.cfg.memoria; // como estava a memória do Mestre nesta partida
      if (abandoned) rec.abandoned = true;
      Data.save(rec).then(w => { this.savedTo = w; if (!this.dead && g.over) this.render(); });
    }
    exit() { if (!this.game.over) this.finish(true); this.cfg.onExit(); }
    destroy() { this.dead = true; clearTimeout(this.timer); clearTimeout(this.clockT); Voz.sair(this); }

    /* --- desenho --- */
    seat(p, pos) {
      const g = this.game, hh = g.h, mr = hh.mr;
      const shown = this.god || p === 0 || (this.revealed && this.revealed.p === p && this.revealed.no === hh.no);
      const canPlay = !this.god && p === 0 && hh.phase === 'turn' && hh.turn === 0 && !g.over;
      const els = hh.hands[p].map((c, i) => {
        if (!shown) return backEl();
        const e = cardEl(c, mr, canPlay ? 'play' + (this.cover ? ' covering' : '') : '');
        if (canPlay) e.addEventListener('click', () => this.human({ type: 'play', index: i, cov: this.cover }));
        return e;
      });
      const prof = this.cfg.botIds && this.cfg.botIds[p] ? profile(this.cfg.botIds[p]) : null;
      const label = p === 0 && !this.god ? '🙂' : (prof ? prof.emoji : '🤖');
      const myClock = this.clock && !this.god && p === 0 && hh.turn === 0 && hh.phase !== 'handover' && !g.over;
      let clock = null;
      if (myClock) {
        const left = Math.max(0, this.clockLeft());
        clock = h('div', { class: 'clock' }, h('i', { style: `animation-duration:${this.clock}s;animation-delay:-${(this.clock - left / 1000).toFixed(2)}s` }));
      }
      return h('div', { class: 'seat' + (hh.turn === p && !g.over ? ' active' : '') },
        pos === 'top' ? this.nameRow(p, label) : null,
        h('div', { class: `hand ${pos}` }, els.length ? els : h('div', { class: 'ghost' })),
        clock,
        pos === 'bottom' ? this.nameRow(p, label) : null);
    }
    nameRow(p, label) {
      const g = this.game;
      return h('div', { class: 'seat-name' }, h('span', {}, label), h('b', {}, g.names[p]),
        g.h.mao === p ? h('span', { class: 'badge mao' }, 'mão') : null,
        g.h.dealer === p ? h('span', { class: 'badge' }, 'dá as cartas') : null,
        g.h.onzeP === p ? h('span', { class: 'badge onze' }, '11 pontos') : null);
    }
    centerEl() {
      const g = this.game, hh = g.h, mr = hh.mr;
      const roundCols = [0, 1, 2].map(r => {
        const rd = hh.rounds[r];
        const mk = q => {
          const pl = rd ? rd.plays[q] : null;
          if (!pl) return h('div', { class: 'slot' });
          const key = r + '-' + q, fresh = !this.seen.has(key);
          this.seen.add(key);
          const hidden = pl.cov && !this.god && q === 1;
          const c = hidden ? backEl(fresh ? 'enter' : '') : cardEl(pl.c, mr, (fresh ? 'enter' : '') + (pl.cov ? ' dim' : ''));
          if (pl.cov) c.append(covTag());
          return h('div', { class: 'slot' + (rd.winner === q ? ' win' : '') }, c);
        };
        let pill = null;
        if (rd && rd.winner !== null) {
          const w = rd.winner;
          const txt = w === 't' ? 'empate' : (this.god ? g.names[w].split(' ')[0] : (w === 0 ? 'você' : 'bot'));
          pill = h('em', { class: w === 't' ? 'w-t' : (w === 0 ? 'w-me' : 'w-opp') }, txt);
        }
        return h('div', { class: 'rcol' }, h('div', { class: 'rl' }, `${r + 1}ª vaza`, pill), mk(1), mk(0));
      });
      const viraBox = h('div', { class: 'vira-box' },
        h('div', { class: 'lab' }, 'Vira'), cardEl(hh.vira, null),
        h('div', {}, 'Manilha: ', h('b', {}, RANKS[hh.mr]), h('div', { class: 'lab', style: 'margin-top:4px' }, '♦ < ♠ < ♥ < ♣')));
      const stake = h('div', { class: 'stake' },
        KIND_LABEL[hh.kind] ? h('div', { class: 'kind ' + hh.kind }, KIND_LABEL[hh.kind]) : null,
        h('div', { class: 'lab' }, `Mão ${hh.no} vale`), h('div', { class: 'num' }, String(hh.phase === 'onze' ? 3 : hh.value)),
        hh.phase === 'onze' ? h('div', { class: 'lab' }, 'se jogar') : null,
        hh.pending ? h('div', { class: 'pend' }, `${LEVEL_NAME[hh.pending.level]}? → ${hh.pending.level}`) : null);
      const c = h('div', { class: 'center' }, viraBox, h('div', { class: 'rounds' }, roundCols), stake);
      if (this.bubble) c.append(h('div', { class: `bubble ${this.bubble.p === 1 ? 'up' : 'down'}${this.bubble.neg ? ' neg' : ''}` }, this.bubble.text));
      return c;
    }
    actionsEl() {
      const g = this.game, hh = g.h, names = g.names;
      const status = h('div', { class: 'status' });
      const actions = h('div', { class: 'actions' });
      const myTurn = !this.god && hh.turn === 0;
      const btn = (cls, onclick, label, small) => h('button', { class: 'btn ' + cls, onclick }, label, small ? h('small', {}, small) : null);
      if (this.autoNote && !g.over) status.append(h('span', { class: 'auto-note' }, 'O tempo acabou: o relógio jogou por você. '));
      if (g.over) {
        status.append(h('b', {}, g.matchWinner === 0 && !this.god ? 'Você venceu!' : `${names[g.matchWinner]} venceu`), ` — placar final ${g.score[0]} x ${g.score[1]}`);
      } else if (hh.phase === 'onze' && myTurn) {
        status.append(h('b', {}, 'Mão de onze.'), ' Você tem 11: olhe as cartas e decida. Ninguém pede truco nesta mão.');
        actions.append(
          btn('green big', () => this.human({ type: 'go' }), 'Jogar', 'a mão vale 3'),
          btn('red big', () => this.human({ type: 'fold' }), 'Correr', `${names[1]} leva 1`));
      } else if (hh.phase === 'turn' && myTurn) {
        status.append(this.cover ? 'Clique na carta que vai jogar coberta (ela não ganha a vaza)' : 'Sua vez — clique numa carta para jogar');
        if (hh.kind === 'onze') status.append(' · mão de onze: vale 3, sem truco');
        if (hh.kind === 'ferro') status.append(' · 11 x 11: quem ganhar leva a partida; sem truco e sem correr');
        const r = g.legal(0).find(x => x.type === 'raise');
        if (r) actions.append(btn('gold big', () => this.human({ type: 'raise' }), `${LEVEL_NAME[r.level]}!`, `passa a valer ${r.level}`));
        else if (hh.kind === 'normal' && hh.value < 12) status.append(' · só o outro lado pode pedir agora');
        if (g.canCover()) actions.append(btn(this.cover ? 'on' : '', () => { this.cover = !this.cover; this.foldArm = false; this.loop(); }, this.cover ? 'Coberta: ligada' : 'Jogar coberta', 'da 2ª vaza em diante'));
        if (g.canFold(0)) actions.append(this.foldArm
          ? btn('red', () => this.human({ type: 'fold' }), 'Confirmar: correr', `${names[1]} leva ${hh.value}`)
          : btn('', () => { this.foldArm = true; this.cover = false; this.loop(); }, 'Correr da mão', `${names[1]} leva ${hh.value}`));
      } else if (hh.phase === 'response' && myTurn) {
        status.append(h('b', {}, names[1]), ` pediu `, h('b', {}, LEVEL_NAME[hh.pending.level]), ` — a mão passa a valer ${hh.pending.level}`);
        actions.append(
          btn('green big', () => this.human({ type: 'accept' }), 'Aceitar', `valendo ${hh.pending.level}`),
          btn('red big', () => this.human({ type: 'run' }), 'Correr', `${names[1]} leva ${hh.value}`));
        const r = g.legal(0).find(x => x.type === 'raise');
        if (r) actions.append(btn('gold big', () => this.human({ type: 'raise' }), `Pedir ${LEVEL_NAME[r.level]}`, `passa a valer ${r.level}`));
      } else if (hh.phase === 'reveal' && myTurn) {
        status.append(`${names[1]} correu. Quer mostrar a sua mão?`);
        actions.append(
          btn('gold big', () => this.human({ type: 'show' }), 'Mostrar mão', hh.hands[0].map(c => c.id).join(' ')),
          btn('big', () => this.human({ type: 'hide' }), 'Não mostrar'));
      } else if (hh.phase === 'handover') {
        const ev = this.lastHand;
        const how = { run: ' (o outro correu do pedido)', fold: ' (o outro correu da mão)', 'onze-run': ' (o outro correu da mão de onze)' };
        const txt = !ev ? '' : ev.w == null ? 'Mão empatada — ninguém marca' :
          `${names[ev.w]} levou ${ev.points} ${plural(ev.points, 'ponto', 'pontos')}${how[ev.how] || ''}`;
        actions.append(h('div', { class: 'result' }, h('b', {}, txt),
          this.god ? h('small', { class: 'dots' }, 'próxima mão') : btn('gold big', () => this.human({ type: 'next' }), 'Próxima mão')));
      } else {
        const who = hh.turn;
        const what = this.paused ? 'Pausado' : hh.phase === 'onze' ? `${names[who]} tem 11 e decide se joga a mão de onze` : `${names[who]} está pensando`;
        status.append(h('span', { class: 'dots' }, what));
      }
      return h('div', {}, status, actions, this.god ? null : Voz.painel(this, h));
    }
    seedBox() {
      const g = this.game;
      const box = h('div', { class: 'box seedbox' }, h('h4', {}, 'Semente da partida'));
      box.append(h('div', { class: 'mono' }, 'compromisso ', h('b', {}, g.commit.slice(0, 16) + '…')));
      if (g.over) {
        const v = E.verifyRecord(g.record);
        box.append(h('div', { class: 'mono' }, 'semente ', h('b', {}, g.seed)),
          h('div', { class: v.ok ? 'win' : 'lose' }, v.ok ? `✓ Conferida: as ${g.record.hands.length} mãos saíram desta semente` : '✗ A semente não confere'));
      } else {
        box.append(h('small', {}, 'As cartas de todas as mãos já estão definidas por uma semente secreta. Ela é revelada no fim, para conferir.'));
      }
      return box;
    }
    sideEl() {
      const g = this.game, names = g.names;
      const pips = n => h('div', { class: 'pips' }, Array.from({ length: g.target }, (_, i) => h('s', { class: i < n ? 'on' : '' })));
      const sc = p => h('div', { class: 'sc' + (g.score[p] > g.score[1 - p] ? ' lead' : '') }, h('span', {}, names[p]), h('b', {}, String(g.score[p])), pips(g.score[p]));
      const log = h('div', { class: 'log' }, this.log.map(l => h('div', { class: l.c }, l.s)));
      setTimeout(() => { log.scrollTop = log.scrollHeight; }, 0);
      const speed = h('select', { onchange: e => { this.delay = SPEEDS[e.target.value]; } },
        ['lento', 'normal', 'rapido'].map(k => h('option', { value: k, selected: SPEEDS[k] === this.delay }, k === 'rapido' ? 'Rápido' : k[0].toUpperCase() + k.slice(1))));
      const ctrl = h('div', { class: 'ctrl' });
      if (this.god) {
        ctrl.append(h('button', { class: 'btn', onclick: () => { this.paused = !this.paused; this.loop(); } }, this.paused ? '▶ Continuar' : '⏸ Pausar'));
        if (this.paused) ctrl.append(h('button', { class: 'btn', onclick: () => this.stepOnce() }, 'Próxima ação'));
      }
      ctrl.append(h('button', { class: 'btn', onclick: () => this.exit() }, g.over ? 'Voltar' : 'Abandonar'));
      return h('aside', { class: 'side' },
        h('div', { class: 'box' }, h('h4', {}, 'Placar · até ' + g.target), h('div', { class: 'score' }, sc(0), sc(1))),
        h('div', { class: 'box' }, h('h4', {}, 'Velocidade dos bots'), speed),
        h('div', { class: 'box' }, h('h4', {}, 'Lances da partida'), log),
        this.seedBox(),
        h('div', { class: 'box' }, ctrl));
    }
    render() {
      const g = this.game;
      const table = h('section', { class: 'table' },
        this.seat(1, 'top'), this.centerEl(), this.seat(0, 'bottom'), this.actionsEl());
      if (g.over) {
        const you = !this.god && g.matchWinner === 0;
        const where = this.savedTo === 'disco' ? 'Partida gravada em disco (dados/partidas.jsonl).' : this.savedTo === 'navegador' ? 'Partida salva neste navegador.' : 'Salvando…';
        table.append(h('div', { class: 'modal' }, h('div', { class: 'm' },
          h('h3', {}, this.god ? 'Fim da partida' : (you ? 'Você venceu! 🎉' : 'Você perdeu')),
          h('div', {}, `${g.names[0]} ${g.score[0]} x ${g.score[1]} ${g.names[1]}`),
          h('small', { class: 'muted' }, where),
          h('div', { class: 'ctrl' },
            h('button', { class: 'btn gold', onclick: () => this.cfg.onAgain() }, 'Jogar de novo'),
            h('button', { class: 'btn', onclick: () => this.cfg.onExit() }, 'Voltar')))));
      }
      this.root.replaceChildren(h('div', { class: 'board' }, table, this.sideEl()));
    }
  }

  /* =====================================================================
   * Abas
   * ===================================================================== */
  const views = { play: $('#view-play'), bots: $('#view-bots'), history: $('#view-history'), data: $('#view-data'), rules: $('#view-rules'), mesa: $('#view-mesa') };
  const screens = { play: null, bots: null };

  function showTab(t) {
    if (convidado() && !ABAS_CONVIDADO[t]) t = 'play';
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    for (const k in views) views[k].hidden = k !== t;
    if (t === 'history') renderHistory();
    if (t === 'data') renderData();
    if (t === 'mesa' && window.TrucoMesaUI) window.TrucoMesaUI.render(views.mesa);
  }
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

  function meter(label, n) { return h('div', { class: 'meter' }, label, h('i', {}, [1, 2, 3, 4, 5].map(i => h('s', { class: i <= n ? 'on' : '' })))); }
  function botCard(p, sel, onpick) {
    return h('button', { class: 'bot-card' + (sel ? ' sel' : ''), onclick: onpick },
      h('span', { class: 'em' }, p.emoji), h('b', {}, p.name), h('p', {}, p.desc),
      meter('Agressividade', p.tags.agressividade), meter('Blefe', p.tags.blefe));
  }
  const pick = (opts, val, on) => h('select', { onchange: e => on(e.target.value) }, opts.map(([k, t]) => h('option', { value: k, selected: String(k) === String(val) }, t)));
  const speedSel = (val, on) => pick([['lento', 'Lenta'], ['normal', 'Normal'], ['rapido', 'Rápida']], val, on);
  const storageNote = () => h('p', { class: 'note' }, noBanco()
    ? 'Gravando no banco: cada partida terminada é enviada para o estudo, com as cartas dos dois lados, cada lance e o tempo de cada decisão. Só o apelido identifica quem jogou.'
    : Net.ok
    ? 'Gravando em disco: cada partida vai para a pasta dados/ do projeto, com as cartas dos dois lados, cada lance e o tempo de cada decisão.'
    : HOSTED
      ? 'Versão hospedada: as partidas ficam salvas neste navegador, neste aparelho (últimas 40). Ao terminar, vá em Histórico e use "Exportar partidas" para levar o arquivo ao computador.'
      : 'Sem o servidor local, as partidas ficam só neste navegador (últimas 40). Abra pelo arquivo "Iniciar Truco Lab.bat" para gravar tudo em disco.');

  /* ---------- Jogar (você × bot) ---------- */
  const playCfg = { bot: B.PROFILES.some(p => p.id === 'mestre') ? 'mestre' : 'estrategista', first: 'sorteio', speed: 'normal', clock: 0 };
  function renderPlay() {
    if (screens.play) { screens.play.destroy(); screens.play = null; }
    const grid = h('div', { class: 'bot-grid' });
    if (convidado()) playCfg.bot = 'mestre';
    const draw = () => grid.replaceChildren(...B.PROFILES.filter(p => !convidado() || p.id === 'mestre').map(p => botCard(p, p.id === playCfg.bot, () => { playCfg.bot = p.id; draw(); })));
    draw();
    views.play.replaceChildren(h('div', { class: 'setup' },
      h('div', {}, h('h2', {}, 'Jogar contra um bot'), h('p', { class: 'sub' }, 'Truco paulista 1x1, até 12 pontos. O bot só enxerga as próprias cartas e a mesa — nunca a sua mão.')),
      h('div', {}, h('h4', { class: 'eyebrow' }, 'Escolha o adversário'), grid),
      h('div', { class: 'row' },
        h('label', { class: 'f' }, 'Seu apelido', h('input', { class: 'inp', maxlength: 24, value: apelido(), placeholder: 'para separar as suas partidas', oninput: e => Store.set(K_APELIDO, e.target.value.trim()) })),
        h('label', { class: 'f' }, 'Quem é mão na primeira', pick([['sorteio', 'Sorteio'], ['voce', 'Você'], ['bot', 'Bot']], playCfg.first, v => { playCfg.first = v; })),
        h('label', { class: 'f' }, 'Velocidade do bot', speedSel(playCfg.speed, v => { playCfg.speed = v; })),
        h('label', { class: 'f' }, 'Relógio por jogada', pick([[0, 'Sem relógio'], [30, '30 segundos'], [15, '15 segundos']], playCfg.clock, v => { playCfg.clock = +v; })),
        Voz.opcoesEl(h, renderPlay),
        h('label', { class: 'voz-liga', for: 'mem-on' }, h('input', { type: 'checkbox', id: 'mem-on', checked: memLigada(), onchange: e => Store.set(K_MEM, e.target.checked ? 1 : 0) }), ' O Mestre lembra das minhas partidas anteriores (desligado: ele só lê o seu jogo durante a partida)'),
        h('button', { class: 'btn gold big', onclick: startPlay }, 'Começar partida')),
      storageNote()));
  }
  /* memória do Mestre: antes da partida, busca o que ele já observou deste apelido em partidas anteriores */
  /* devolve como ficou: null (não é o Mestre), 'desligada', 'nenhuma' (sem perfil), 'apelido' ou 'geral' */
  async function carregarPerfil(botId) {
    const M = window.TrucoMestre;
    if (!M || !M.setPrior) return null;
    M.setPrior(null);
    if (botId !== 'mestre') return null;
    if (!memLigada()) return 'desligada';
    if (!Net.ok) return 'nenhuma';
    try {
      const r = await Promise.race([Net.get('/api/perfil?apelido=' + encodeURIComponent(apelido())), new Promise((_, no) => setTimeout(() => no(new Error('demorou')), 2500))]);
      if (!r || !r.perfil) return 'nenhuma';
      const p = Object.assign({}, r.perfil);
      if (r.de !== 'apelido') { const t = (+p.R || 0) + (+p.A || 0), k = t > 6 ? 6 / t : 1; for (const c of M.CONT) p[c] = (+p[c] || 0) * k; } // jogador novo: média de todos, com peso menor
      M.setPrior(p);
      return r.de === 'apelido' ? 'apelido' : 'geral';
    } catch (e) { return 'nenhuma'; } // sem perfil: começa do zero
  }
  async function startPlay() {
    if (convidado() && !apelido()) { alert('Escreva um apelido para começar.'); const i = views.play.querySelector('.inp'); if (i) i.focus(); return; }
    if (screens.play) screens.play.destroy();
    const memoria = await carregarPerfil(playCfg.bot);
    const botId = playCfg.bot, p = profile(botId);
    const first = playCfg.first === 'voce' ? 0 : playCfg.first === 'bot' ? 1 : undefined;
    screens.play = new GameScreen(views.play, {
      kind: 'humano', names: ['Você', p.name], bots: [null, B.createBot(botId)], botIds: [null, botId],
      players: [{ type: 'humano', id: 'humano' }, B.playerMeta(botId)],
      firstMao: first, speed: playCfg.speed, clock: playCfg.clock, memoria,
      onExit: renderPlay, onAgain: startPlay
    });
    toBoard(views.play);
  }
  /* no celular, a mesa começa no topo da tela (placar, mesa, mão e botões juntos) */
  function toBoard(v) { if (innerWidth <= 620) v.scrollIntoView({ block: 'start' }); }

  /* ---------- Bot × Bot ---------- */
  const botsCfg = { a: 'estrategista', b: 'blefador', speed: 'normal', n: 200 };
  function renderBots() {
    if (screens.bots) { screens.bots.destroy(); screens.bots = null; }
    const sel = k => pick(B.PROFILES.map(p => [p.id, `${p.emoji} ${p.name}`]), botsCfg[k], v => { botsCfg[k] = v; });
    const out = h('div', {});
    const prog = h('div', { class: 'progress', hidden: true }, h('i', {}));
    views.bots.replaceChildren(h('div', { class: 'setup' },
      h('div', {}, h('h2', {}, 'Bot × Bot'), h('p', { class: 'sub' }, 'Assista a uma partida de cartas abertas, ou simule centenas para gerar dados e comparar perfis.')),
      h('div', { class: 'row' },
        h('label', { class: 'f' }, 'Bot de baixo (A)', sel('a')),
        h('label', { class: 'f' }, 'Bot de cima (B)', sel('b')),
        h('label', { class: 'f' }, 'Velocidade', speedSel(botsCfg.speed, v => { botsCfg.speed = v; }))),
      h('div', { class: 'row' },
        h('button', { class: 'btn gold big', onclick: startWatch }, '▶ Assistir uma partida'),
        h('label', { class: 'f' }, 'Nº de partidas', pick([[50, '50'], [200, '200'], [1000, '1000'], [5000, '5000']], botsCfg.n, v => { botsCfg.n = +v; })),
        h('button', { class: 'btn big', onclick: () => startBatch(prog, out) }, 'Simular em lote')),
      h('p', { class: 'note' }, noDisco() ? 'As partidas simuladas são gravadas inteiras em dados/selfplay/ e entram na aba Dados.' : 'Sem o servidor local, a simulação mostra só o resultado e não grava as partidas.'),
      prog, out));
  }
  function startWatch() {
    if (screens.bots) screens.bots.destroy();
    const a = profile(botsCfg.a), b = profile(botsCfg.b);
    const names = a.id === b.id ? [a.name + ' (A)', b.name + ' (B)'] : [a.name, b.name];
    screens.bots = new GameScreen(views.bots, {
      kind: 'bots', names, bots: [(window.TrucoMestre && window.TrucoMestre.setPrior && window.TrucoMestre.setPrior(null), B.createBot(a.id)), B.createBot(b.id)], botIds: [a.id, b.id],
      players: [B.playerMeta(a.id), B.playerMeta(b.id)], speed: botsCfg.speed,
      onExit: renderBots, onAgain: startWatch
    });
    toBoard(views.bots);
  }
  async function startBatch(prog, out) {
    const a = botsCfg.a, b = botsCfg.b, n = botsCfg.n;
    prog.hidden = false;
    const bar = prog.firstChild;
    out.replaceChildren();
    let res;
    if (noDisco()) {
      bar.style.width = '35%';
      try { res = await Net.post('/api/simular', { a, b, n }); }
      catch (e) { prog.hidden = true; out.replaceChildren(h('p', { class: 'note' }, 'A simulação falhou no servidor local.')); return; }
    } else {
      const wins = [0, 0], pts = [0, 0];
      let hands = 0, done = 0;
      const t0 = performance.now();
      await new Promise(ok => (function chunk() {
        const end = Math.min(n, done + 10);
        for (; done < end; done++) {
          const g = B.simulateMatch(a, b, { firstMao: done % 2 });
          wins[g.matchWinner]++; pts[0] += g.score[0]; pts[1] += g.score[1]; hands += g.record.hands.length;
        }
        bar.style.width = (done / n * 100) + '%';
        done < n ? setTimeout(chunk, 0) : ok();
      })());
      res = { a, b, n, wins, pts, hands, ms: Math.round(performance.now() - t0), arquivo: null };
    }
    prog.hidden = true;
    out.replaceChildren(batchView(res));
  }
  function batchView(r) {
    const pa = profile(r.a), pb = profile(r.b);
    const ic = A.wilson(r.wins[0], r.n);
    const claro = ic.lo > 0.5 || ic.hi < 0.5;
    return h('div', { class: 'box' }, h('h4', {}, `Resultado · ${r.n} partidas · ${(r.ms / 1000).toFixed(1)} s`),
      h('div', { class: 'row vs' },
        h('b', {}, `${pa.emoji} ${pa.name}`), h('b', { class: r.wins[0] >= r.wins[1] ? 'win' : '' }, pct(r.wins[0] / r.n, 1)),
        h('span', { class: 'muted' }, 'contra'),
        h('b', {}, `${pb.emoji} ${pb.name}`), h('b', { class: r.wins[1] > r.wins[0] ? 'win' : '' }, pct(r.wins[1] / r.n, 1))),
      h('div', { class: 'bar' }, h('i', { style: `width:${r.wins[0] / r.n * 100}%` }), h('i', { style: `width:${r.wins[1] / r.n * 100}%` })),
      h('p', { class: 'sub tight' },
        `Intervalo de confiança de 95% para ${pa.name}: ${pct(ic.lo)} a ${pct(ic.hi)}. `,
        claro ? 'O intervalo não cruza 50%: a diferença é real, não é só sorte. ' : 'O intervalo cruza 50%: com este número de partidas, não dá para dizer quem é melhor. ',
        `Média de ${(r.hands / r.n).toFixed(1)} mãos por partida.`,
        r.arquivo ? ` Gravado em ${r.arquivo}.` : ''));
  }

  /* ---------- Histórico ---------- */
  const kindPill = m => h('span', { class: 'pill ' + m.kind }, m.kind === 'humano' ? 'você × bot' : m.kind === 'assistida' ? 'bot × bot' : m.kind === 'mesa' ? 'via API' : m.kind);
  let histFonte = 'jogadas'; // 'jogadas' = dentro da plataforma; 'mesa' = partidas vindas da API (Modo Mesa)
  const abasFonte = () => h('div', { class: 'row hist-fonte', role: 'tablist' }, [['jogadas', 'Na plataforma'], ['mesa', 'Via API']].map(([f, nome]) =>
    h('button', { class: 'btn' + (histFonte === f ? ' on' : ''), role: 'tab', 'aria-selected': String(histFonte === f), onclick: () => { histFonte = f; renderHistory(); } }, nome)));
  async function renderHistory(detail) {
    const root = views.history;
    if (detail) return root.replaceChildren(detail);
    if (histFonte === 'mesa' && Net.ok) return window.TrucoHistApi.render(root, { h, Net, when, pct, download, abas: abasFonte, abrir: rec => { if (rec.jogador) rec.names[0] = rec.jogador; renderHistory(matchDetail(A.normalize(rec))); } });
    let matches = [];
    const api = histFonte === 'mesa';
    try { matches = await Data.list(histFonte); } catch (e) { /* mostra vazio */ }
    matches.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const rows = matches.map(m => h('tr', { class: 'click', onclick: () => renderHistory(matchDetail(m)) },
      h('td', {}, when(m.ts)),
      h('td', {}, kindPill(m), m.rules === E.RULES_LEGACY ? h('span', { class: 'pill v1' }, 'regras v1') : null, m.abandoned ? h('span', { class: 'pill v1' }, 'abandonada') : null),
      h('td', {}, `${m.names[0]} × ${m.names[1]}`),
      h('td', {}, m.final ? `${m.final[0]} x ${m.final[1]}` : '—'),
      h('td', { class: m.kind === 'humano' && m.winner != null ? (m.winner === 0 ? 'win' : 'lose') : '' }, m.winner != null ? m.names[m.winner] : '—'),
      h('td', {}, String(m.hands.length))));
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const arr = JSON.parse(await f.text()); const n = await Data.importMany(Array.isArray(arr) ? arr : [arr]); alert(`${n} ${plural(n, 'partida importada', 'partidas importadas')}.`); }
      catch (err) { alert('Não consegui ler esse arquivo.'); }
      renderHistory();
    } });
    root.replaceChildren(h('div', { class: 'setup' },
      h('div', {}, h('h2', {}, 'Histórico'),
        abasFonte(),
        h('p', { class: 'sub' }, api
        ? 'Partidas jogadas pela API ou pela aba Mesa, com as cartas informadas por quem chamou. Só entram aqui as que foram até o fim. Clique numa partida para ver as mãos e cada lance.'
        : noBanco()
        ? 'Partidas gravadas no banco' + (apelido() ? ' com o apelido "' + apelido() + '"' : '') + '. Clique numa partida para ver as mãos, as cartas dos dois lados e cada lance.'
        : Net.ok
        ? 'Partidas gravadas em disco (dados/partidas.jsonl). Clique numa partida para ver as mãos, as cartas dos dois lados e cada lance.'
        : 'Partidas guardadas neste navegador (últimas 40). Clique numa partida para ver as mãos, as cartas dos dois lados e cada lance.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', disabled: !matches.length, onclick: () => download(api ? 'truco-lab-partidas-api.json' : 'truco-lab-partidas.json', JSON.stringify(matches, null, 1), 'application/json') }, 'Exportar partidas (.json)'),
        api ? null : h('button', { class: 'btn', onclick: () => file.click() }, 'Importar partidas (.json)'), file,
        Net.ok || api ? null : h('button', { class: 'btn', disabled: !matches.length, onclick: () => { if (confirm('Apagar todo o histórico deste navegador?')) { Store.set(K_MATCHES, []); renderHistory(); } } }, 'Limpar histórico')),
      h('div', { class: 'box' }, h('h4', {}, `Partidas (${matches.length})`),
        matches.length ? h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Quando', 'Tipo', 'Jogadores', 'Placar', 'Vencedor', 'Mãos'].map(x => h('th', {}, x)))), h('tbody', {}, rows)))
          : h('p', { class: 'sub' }, api ? 'Nenhuma partida pela API terminou ainda.' : 'Nenhuma partida ainda. Jogue uma na aba Jogar ou assista uma em Bot × Bot.'))));
  }
  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  function matchDetail(m) {
    const names = m.names;
    const hands = m.hands.map(r => {
      const mr = manilhaRank(cardFromId(r.vira));
      const played = new Set(r.events.filter(e => e.t === 'play').map(e => e.c));
      const covered = new Set(r.events.filter(e => e.t === 'play' && e.cov).map(e => e.c));
      const chips = p => h('div', { class: 'chips' }, r.start[p].map(id => {
        if (!id) return h('span', { class: 'chip used', title: 'carta que não foi jogada: ninguém soube qual era' }, '?');
        const c = cardFromId(id);
        return h('span', { class: `chip${c.s === 0 || c.s === 2 ? ' red' : ''}${c.r === mr ? ' man' : ''}${played.has(id) ? '' : ' used'}${covered.has(id) ? ' cov' : ''}` }, id);
      }));
      const res = !r.how ? 'não terminou' : r.winner == null ? 'ninguém marcou' : `${names[r.winner]} +${r.points}`;
      const lines = r.events.filter(e => e.t !== 'deal').map(e => { const f = fmtEv(e, names); return h('div', { class: f.c === 'k' ? 'g' : f.c }, f.s, e.ms != null && e.ms >= 100 ? h('span', { class: 'ms' }, ` ${(e.ms / 1000).toFixed(1)} s`) : null); });
      return h('div', { class: 'hand-card' },
        h('div', { class: 'hand-head' }, h('b', {}, `Mão ${r.no}`), h('span', {}, `vira ${r.vira} · manilha ${RANKS[mr]}`), h('span', {}, `${names[r.mao]} é mão`),
          KIND_LABEL[r.kind] ? h('span', { class: 'pill v1' }, KIND_LABEL[r.kind]) : null,
          h('span', {}, `valeu ${r.value}`), h('b', { class: r.winner === 0 ? 'win' : r.winner === 1 ? 'lose' : '' }, res),
          r.score ? h('span', { class: 'muted' }, `placar ${r.score[0]} x ${r.score[1]}`) : null),
        h('div', { class: 'hand-body' },
          h('div', {}, h('div', { class: 'sub tight' }, names[0]), chips(0), h('div', { class: 'sub tight' }, names[1]), chips(1),
            h('small', { class: 'muted' }, 'Apagadas: não foram jogadas. Tracejadas: jogadas cobertas.' + (m.kind === 'mesa' ? ' “?”: carta do adversário que não foi jogada.' : ''))),
          h('div', { class: 'tl-list' }, lines)));
    });
    const v = m.kind !== 'mesa' && m.seed && m.schema >= 2 ? E.verifyRecord(m) : null;
    return h('div', { class: 'setup' },
      h('div', { class: 'row vs' },
        h('button', { class: 'btn', onclick: () => renderHistory() }, '← Voltar'),
        h('h2', { class: 'flat' }, `${names[0]} × ${names[1]}`), m.final ? h('b', {}, `${m.final[0]} x ${m.final[1]}`) : null,
        v ? h('span', { class: v.ok ? 'win' : 'lose' }, v.ok ? '✓ semente conferida' : '✗ semente não confere') : h('span', { class: 'muted' }, m.kind === 'mesa' ? 'cartas informadas pela API' : 'sem semente (regras v1)')),
      h('div', {}, hands));
  }

  /* ---------- Dados (tabela de decisões e perfis) ---------- */
  const dataCfg = { selfplay: false, antigas: false };
  async function renderData() {
    const root = views.data;
    root.replaceChildren(h('div', { class: 'setup' }, h('h2', {}, 'Dados'), h('p', { class: 'sub dots' }, 'Lendo as partidas e refazendo cada uma no motor')));
    let recs = [];
    try {
      recs = await Data.list('jogadas');
      if (dataCfg.selfplay && noDisco()) recs = recs.concat(await Data.list('selfplay', 600));
    } catch (e) { /* segue com o que tem */ }
    await new Promise(r => setTimeout(r, 30));
    const an = A.analyze(recs, { incluirAntigas: dataCfg.antigas });
    const q = an.quality;
    const kpi = (n, label) => h('div', { class: 'kpi' }, h('b', {}, String(n)), h('span', {}, label));
    const th = cols => h('thead', {}, h('tr', {}, cols.map(c => h('th', { title: c[1] || null }, c[0]))));
    const ic = w => w.n ? `${pct(w.p)} (${pct(w.lo)}–${pct(w.hi)})` : '—';
    const who = k => k === 'humano' ? 'Você' : (profile(k) ? `${profile(k).emoji} ${profile(k).name}` : k);
    const tog = (key, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: dataCfg[key], onchange: e => { dataCfg[key] = e.target.checked; renderData(); } }), label);

    const profRows = an.profiles.map(p => h('tr', { class: p.quem === 'humano' ? 'me' : '' },
      h('td', {}, h('b', {}, who(p.quem))), h('td', {}, String(p.partidas)), h('td', {}, ic(p.vitoria)), h('td', {}, String(p.maos)),
      h('td', {}, `${pct(p.truco)} `, h('small', {}, `${p.trucoPed}/${p.trucoOp}`)), h('td', {}, pct(p.blefe)), h('td', {}, pct(p.trucoForte)),
      h('td', {}, pct(p.aceita)), h('td', {}, pct(p.corre)), h('td', {}, pct(p.aumenta)),
      h('td', {}, pct(p.abreAlta)), h('td', {}, pct(p.armadilha)), h('td', {}, pct(p.coberta)),
      h('td', {}, p.msMediana == null ? '—' : (p.msMediana / 1000).toFixed(1) + ' s')));
    const matchRows = an.matches.map(t => h('tr', {}, h('td', {}, who(t.a)), h('td', {}, who(t.b)), h('td', {}, String(t.n)), h('td', {}, ic(t.ic)),
      h('td', {}, t.ic.lo > 0.5 ? `${who(t.a)} é melhor` : t.ic.hi < 0.5 ? `${who(t.b)} é melhor` : 'não dá para dizer ainda')));
    const d = an.deck;
    const manRows = d.manilhas.map(s => h('tr', {}, h('td', {}, who(s.quem)), h('td', {}, String(s.maos)), h('td', {}, s.media.toFixed(3)), h('td', {}, s.esperado.toFixed(3)),
      h('td', { class: Math.abs(s.z) > 2.58 ? 'lose' : '' }, s.z.toFixed(2))));
    const atyRows = an.atypical.map(o => h('tr', {}, h('td', {}, who(o.quem)), h('td', {}, `mão ${o.mao_no}`), h('td', {}, o.acao), h('td', {}, o.p_ganhar === '' ? '—' : pct(o.p_ganhar)), h('td', {}, o.motivo)));

    root.replaceChildren(h('div', { class: 'setup' },
      h('div', {}, h('h2', {}, 'Dados'), h('p', { class: 'sub' }, 'Cada partida gravada é refeita no motor, lance por lance, e vira uma tabela com uma linha por decisão. É dessa tabela que saem os perfis e, depois, o treino do modelo.')),
      h('div', { class: 'row' }, noDisco() ? tog('selfplay', 'Incluir partidas simuladas (até 600)') : null, tog('antigas', `Incluir partidas das regras antigas (${q.regrasAntigas})`),
        h('button', { class: 'btn', disabled: !an.rows.length, onclick: () => download('decisoes.csv', A.toCSV(an.rows), 'text/csv') }, 'Baixar tabela de decisões (.csv)')),
      storageNote(),
      h('div', { class: 'box' }, h('h4', {}, '1 · Limpeza: o que entrou e o que ficou de fora'),
        h('div', { class: 'kpis' }, kpi(q.total, 'partidas lidas'), kpi(q.usadas, 'usadas'), kpi(an.rows.length, 'decisões'), kpi(q.duplicadas, 'repetidas (fora)'), kpi(q.corrompidas, 'corrompidas (fora)'), kpi(q.abandonadas, 'abandonadas'), kpi(dataCfg.antigas ? 0 : q.regrasAntigas, 'regras antigas (fora)')),
        h('p', { class: 'sub tight' }, `Semente conferida em ${d.seedOk} ${plural(d.seedOk, 'partida', 'partidas')}`, d.seedBad ? `, ${d.seedBad} com semente que NÃO confere` : '', d.noSeed ? `, ${d.noSeed} sem semente` : '', '. Partidas abandonadas contam nas decisões, mas não nas vitórias.')),
      h('div', { class: 'box' }, h('h4', {}, '2 · Perfil de cada jogador'),
        an.profiles.length ? h('div', { class: 'scroll' }, h('table', { class: 't dense' }, th([['Jogador'], ['Partidas'], ['Vitórias (IC 95%)', 'Intervalo em que a taxa real de vitória deve estar'], ['Mãos'],
          ['Pede truco', 'Das vezes em que podia pedir, quantas pediu'], ['Blefe', 'Dos pedidos, quantos com menos de 40% de chance de ganhar a mão'], ['Pede c/ mão forte', 'Com 70% ou mais de chance, quantas vezes pediu'],
          ['Aceita'], ['Corre'], ['Aumenta'], ['Abre com a maior', 'Abrindo a 1ª vaza, jogou a carta mais forte'], ['Armadilha', 'Com mão forte, abriu a 1ª vaza com a mais fraca'], ['Coberta', 'Da 2ª vaza em diante, jogou coberta'], ['Tempo', 'Tempo mediano por decisão']]), h('tbody', {}, profRows)))
          : h('p', { class: 'sub' }, 'Ainda não há partidas nas regras atuais. Jogue uma ou simule um lote em Bot × Bot.'),
        h('p', { class: 'sub tight' }, 'A "chance de ganhar a mão" é estimada pelas suas cartas e pela mesa naquele instante, sem olhar a mão do adversário.')),
      an.matches.length ? h('div', { class: 'box' }, h('h4', {}, '3 · Confrontos'),
        h('div', { class: 'scroll' }, h('table', { class: 't dense' }, th([['A'], ['B'], ['Partidas'], ['Vitórias de A (IC 95%)'], ['Leitura']]), h('tbody', {}, matchRows)))) : null,
      d.hands ? h('div', { class: 'box' }, h('h4', {}, '4 · O sorteio foi justo?'),
        h('p', { class: 'sub tight' }, `Em ${d.hands} mãos, o teste qui-quadrado das cartas deu ${d.chi2.toFixed(1)} (suspeito acima de ${d.limite5}). `, d.suspeito ? h('b', { class: 'lose' }, 'Fora do esperado: vale investigar.') : h('b', { class: 'win' }, 'Dentro do esperado.'), ' Manilhas por mão: o esperado é 0,308; um z acima de 2,58 em módulo seria estranho.'),
        h('div', { class: 'scroll' }, h('table', { class: 't dense' }, th([['Jogador'], ['Mãos'], ['Manilhas por mão'], ['Esperado'], ['z']]), h('tbody', {}, manRows)))) : null,
      atyRows.length ? h('div', { class: 'box' }, h('h4', {}, '5 · Decisões atípicas (outliers)'),
        h('p', { class: 'sub tight' }, 'Lances que contrariam a força da mão. Podem ser blefe, erro, clique errado ou o relógio. Não são apagados: ficam marcados para análise.'),
        h('div', { class: 'scroll' }, h('table', { class: 't dense' }, th([['Jogador'], ['Onde'], ['Ação'], ['Chance de ganhar'], ['Por que chama atenção']]), h('tbody', {}, atyRows)))) : null,
      q.erros.length ? h('div', { class: 'box' }, h('h4', {}, 'Partidas corrompidas'), h('div', { class: 'tl-list' }, q.erros.map(e => h('div', { class: 'r' }, `${e.partida}: ${e.erro}`)))) : null));
  }

  /* ---------- Regras ---------- */
  function renderRules() {
    views.rules.replaceChildren(h('div', { class: 'rules', html: `
      <div><h2>Regras desta plataforma</h2><p class="sub">Truco paulista 1x1, versão <code>${E.RULES_VERSION}</code>. Espelho do arquivo <code>REGRAS.md</code>; o motor (<code>engine.js</code>) aplica exatamente isto.</p></div>
      <div class="box"><h4>Baralho e cartas</h4><ul>
        <li>40 cartas: sem 8, 9, 10 e coringas. 3 cartas para cada um.</li>
        <li>Ordem normal (fraca → forte): <b>4 5 6 7 Q J K A 2 3</b>. Cartas iguais empatam; o naipe não importa.</li>
        <li>Vira: a <b>manilha</b> é a carta seguinte na ordem (vira 3 → manilha 4). Manilha ganha de tudo.</li>
        <li>Entre manilhas, o naipe desempata: <b>♦ &lt; ♠ &lt; ♥ &lt; ♣</b> (ouros, espadas, copas, zap).</li></ul></div>
      <div class="box"><h4>Mão e vazas</h4><ul>
        <li>A mão é melhor de 3 vazas. Quem ganha a vaza abre a seguinte; se empatar, abre de novo quem abriu.</li>
        <li>1ª empatou: leva quem ganhar a 2ª. 1ª e 2ª empataram: leva quem ganhar a 3ª. 2ª ou 3ª empatou: leva quem ganhou a 1ª. Tudo empatado: ninguém marca.</li>
        <li>A cada mão, alterna quem abre. A partida vai até <b>12 pontos</b>.</li></ul></div>
      <div class="box"><h4>Truco</h4><ul>
        <li>A mão vale 1. Escada: <b>Truco (3) → Seis (6) → Nove (9) → Doze (12)</b>. Só se pede na sua vez.</li>
        <li>Quem recebe o pedido aceita, aumenta ou corre. O mesmo lado não pede duas vezes seguidas.</li>
        <li>Correr de um pedido dá ao outro o valor <b>anterior</b> ao pedido.</li>
        <li><b>Correr da mão</b> na sua vez, sem pedido pendente: o outro marca o que a mão vale.</li></ul></div>
      <div class="box"><h4>Carta coberta</h4><ul>
        <li>Da <b>2ª vaza em diante</b> dá para jogar a carta virada para baixo. Ela não ganha a vaza, nem sendo manilha.</li>
        <li>O adversário não vê o valor. Duas cobertas na mesma vaza: empate.</li></ul></div>
      <div class="box"><h4>Reta final</h4><ul>
        <li><b>Mão de onze</b> (um lado com 11): quem tem 11 olha as cartas e decide. Jogar vale <b>3</b>; correr dá <b>1</b> ao adversário. Ninguém pede truco.</li>
        <li><b>11 x 11</b>: cada um vê a própria mão, vale 1, sem truco e sem correr. Quem ganhar leva a partida; se empatar tudo, a próxima também é decisiva.</li></ul></div>
      <div class="box"><h4>Relógio (opcional)</h4><ul>
        <li>Se o tempo acabar, o relógio joga a sua <b>menor carta</b>. Com pedido de truco pendente ou na decisão da mão de onze, ele <b>corre</b> por você.</li>
        <li>O lance fica marcado como automático nos dados.</li></ul></div>
      <div class="box"><h4>Semente</h4><ul>
        <li>Antes da primeira carta, a partida sorteia uma semente secreta e mostra só o <b>compromisso</b> (o sha256 dela).</li>
        <li>As cartas de todas as mãos saem só da semente. No fim ela é revelada, e a plataforma refaz o sorteio para conferir que nada mudou no meio.</li></ul></div>
      <div class="box"><h4>Ainda a validar</h4><ul>
        <li>Mostrar a mão depois que o adversário corre: hoje, só quem ganhou pode mostrar.</li>
        <li>Na mão de onze, o lado com menos de 11 pode correr na própria vez (o outro marca 3).</li></ul></div>` }));
  }

  /* ---------- conta (só na versão hospedada) ---------- */
  function renderConta() {
    const box = $('#conta');
    if (!box) return;
    document.querySelectorAll('#tabs button').forEach(b => { b.hidden = convidado() && !ABAS_CONVIDADO[b.dataset.tab]; });
    if (!noBanco()) { box.replaceChildren(); return; }
    if (Net.info.admin) return box.replaceChildren(h('span', { class: 'conta-tag' }, 'admin'),
      h('button', { class: 'conta-btn', onclick: () => { Store.set(K_PASSE, null); location.reload(); } }, 'Sair'));
    box.replaceChildren(h('button', { class: 'conta-btn', onclick: abrirLogin }, 'Entrar'));
  }
  function abrirLogin() {
    const msg = h('p', { class: 'login-msg' }), em = h('input', { class: 'inp', type: 'email', placeholder: 'e-mail', autocomplete: 'username' }),
      se = h('input', { class: 'inp', type: 'password', placeholder: 'senha', autocomplete: 'current-password' });
    const dlg = h('dialog', { class: 'login' }, h('form', { onsubmit: async e => {
      e.preventDefault(); msg.textContent = 'Entrando…';
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em.value, senha: se.value }) });
        const j = await r.json();
        if (!r.ok) { msg.textContent = j.erro || 'Não deu certo.'; return; }
        Store.set(K_PASSE, j.passe); location.reload();
      } catch (err) { msg.textContent = 'Sem conexão.'; }
    } }, h('h3', {}, 'Entrar como administrador'), em, se, msg,
      h('div', { class: 'row' }, h('button', { class: 'btn green', type: 'submit' }, 'Entrar'), h('button', { class: 'btn', type: 'button', onclick: () => dlg.remove() }, 'Cancelar'))));
    document.body.append(dlg); dlg.showModal(); em.focus();
  }

  Net.init().then(() => {
    renderConta();
    renderPlay(); renderBots(); renderRules(); showTab('play');
    $('#storage').textContent = noBanco() ? '● gravando no banco' : Net.ok ? '● gravando em disco' : '○ só neste navegador';
    $('#storage').className = 'storage ' + (Net.ok ? 'on' : 'off');
  });
  window.TrucoLab = { screens, Net, Data };
})();
