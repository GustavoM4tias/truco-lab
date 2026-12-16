/* Truco Lab — Modo voz (acessível).
 * Para jogar sem enxergar a tela: o site narra tudo (vira, manilha, as suas cartas, o que o adversário fez, o placar)
 * e o jogo inteiro é feito pelo teclado ou por botões com texto completo, que os leitores de tela leem.
 * Roda no próprio navegador: a resposta do Mestre não passa pela internet, então não há espera.
 *
 * Teclas: 1 2 3 jogam a carta (1 = a mais forte) · B liga/desliga carta coberta · T pede truco/seis/nove/doze
 *         A aceita · C corre (na sua vez, duas vezes para confirmar) · J joga a mão de onze · M mostra a mão · N não mostra
 *         R repete a situação · P placar · V vira e manilha · H ajuda · Esc cala · Enter próxima mão / nova partida */
(function () {
  'use strict';
  const E = window.TrucoEngine;
  const K = 'trucolab.voz';
  const cfg = Object.assign({ on: false, fala: 'site', vel: 1.2 }, (() => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } })());
  const salvar = () => { try { localStorage.setItem(K, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ } };

  const NOME = { '4': 'quatro', '5': 'cinco', '6': 'seis', '7': 'sete', 'Q': 'dama', 'J': 'valete', 'K': 'rei', 'A': 'ás', '2': 'dois', '3': 'três' };
  const NAIPE = { '♦': 'ouros', '♠': 'espadas', '♥': 'copas', '♣': 'paus' };
  const MANILHA = { '♦': 'pica-fumo', '♠': 'espadilha', '♥': 'copas', '♣': 'zap' };
  const NIVEL = { 3: 'truco', 6: 'seis', 9: 'nove', 12: 'doze' };
  const ORD = ['primeira', 'segunda', 'terceira'];
  const pts = n => n + (n === 1 ? ' ponto' : ' pontos');
  function carta(c, mr) {
    if (typeof c === 'string') c = E.cardFromId(c);
    const r = E.RANKS[c.r], s = E.SUITS[c.s];
    return NOME[r] + ' de ' + NAIPE[s] + (mr != null && c.r === mr ? ', manilha, ' + MANILHA[s] : '');
  }

  /* ---------- saída: voz do navegador + região lida pelos leitores de tela ---------- */
  let log = null, voz = null;
  function regiao() {
    if (log) return log;
    log = document.createElement('div');
    log.id = 'voz-log'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-atomic', 'false');
    log.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden';
    document.body.appendChild(log);
    return log;
  }
  function escolherVoz() {
    if (!window.speechSynthesis) return null;
    const vs = speechSynthesis.getVoices();
    return vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null;
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { voz = escolherVoz(); };
  const dito = []; // últimas falas (para testes e para o botão "repetir")
  function falar(txt, agora) {
    if (!txt) return;
    dito.push(txt); if (dito.length > 40) dito.shift();
    const r = regiao(), p = document.createElement('p');
    p.textContent = txt; r.appendChild(p);
    while (r.childNodes.length > 8) r.removeChild(r.firstChild);
    if (cfg.fala !== 'site' || !window.speechSynthesis) return;
    if (agora) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'pt-BR'; u.rate = cfg.vel; voz = voz || escolherVoz(); if (voz) u.voice = voz;
    speechSynthesis.speak(u);
  }
  const calar = () => { if (window.speechSynthesis) speechSynthesis.cancel(); };

  /* ---------- leitura do estado ---------- */
  let tela = null, visto = -1, avanco = null;
  const eu = 0, ele = 1;
  function ordem(scr) { // índices da minha mão, da carta mais forte para a mais fraca
    const hh = scr.game.h;
    return hh.hands[eu].map((c, i) => i).sort((a, b) => E.strength(hh.hands[eu][b], hh.mr) - E.strength(hh.hands[eu][a], hh.mr));
  }
  function minhasCartas(scr) {
    const hh = scr.game.h, o = ordem(scr);
    if (!o.length) return 'Você não tem mais cartas.';
    return (o.length === 1 ? 'Sua carta: ' : 'Suas cartas: ') + o.map((i, k) => (k + 1) + ', ' + carta(hh.hands[eu][i], hh.mr)).join('. ') + '.';
  }
  const placar = scr => `Placar: você ${scr.game.score[eu]}, ${scr.game.names[ele]} ${scr.game.score[ele]}.`;
  const viraTxt = scr => { const hh = scr.game.h; return `Vira: ${carta(hh.vira)}. Manilha: ${NOME[E.RANKS[hh.mr]]}.`; };
  function mesa(scr) {
    const hh = scr.game.h, rd = hh.rounds[hh.roundIdx], o = rd && rd.plays[ele];
    const feitas = hh.results.map((w, i) => `${ORD[i]} vaza: ${w === 't' ? 'empate' : w === eu ? 'sua' : 'dele'}`).join(', ');
    return (feitas ? feitas + '. ' : '') + (o ? (o.cov ? `${scr.game.names[ele]} jogou uma carta coberta. ` : `Na mesa, ${carta(o.c, hh.mr)}. `) : '');
  }
  function opcoes(scr) {
    const g = scr.game, hh = g.h, n = g.names[ele];
    if (g.over) return 'Enter para jogar outra partida.';
    if (hh.turn !== eu && hh.phase !== 'handover') return `${n} está jogando.`;
    const r = g.legal(eu).find(x => x.type === 'raise');
    if (hh.phase === 'onze') return 'Mão de onze: você tem 11 pontos. J joga a mão valendo 3. C corre e ele leva 1.';
    if (hh.phase === 'response') return `${n} pediu ${NIVEL[hh.pending.level]}, valendo ${hh.pending.level}. A aceita. C corre e ele leva ${pts(hh.value)}.` + (r ? ` T pede ${NIVEL[r.level]}.` : '');
    if (hh.phase === 'reveal') return `${n} correu. M mostra a sua mão. N não mostra.`;
    if (hh.phase === 'turn') return 'Sua vez. ' + (scr.cover ? 'Coberta ligada. ' : '') + (r ? `T pede ${NIVEL[r.level]}. ` : '') + (g.canCover() && !scr.cover ? 'B joga coberta. ' : '');
    return '';
  }
  const situacao = scr => [placar(scr), `Mão valendo ${scr.game.h.value}.`, viraTxt(scr), mesa(scr), minhasCartas(scr), opcoes(scr)].join(' ');

  /* ---------- narração dos acontecimentos ---------- */
  function evento(ev, scr) {
    if (!cfg.on || scr !== tela) return;
    const g = scr.game, n = g.names[ele], q = p => p === eu ? 'Você' : n, mr = g.h ? g.h.mr : null;
    switch (ev.t) {
      case 'deal': {
        const esp = ev.kind === 'onze' ? ' Mão de onze.' : ev.kind === 'ferro' ? ' Onze a onze: quem ganhar esta mão leva a partida.' : '';
        return falar(`Mão ${ev.no}.${esp} ${placar(scr)} ${viraTxt(scr)} ${ev.mao === eu ? 'Você começa.' : n + ' começa.'} ${minhasCartas(scr)}`);
      }
      case 'play': return falar(ev.cov ? (ev.p === ele ? `${n} jogou uma carta coberta.` : `Você jogou ${carta(ev.c, mr)}, coberta.`) : `${q(ev.p)} jogou ${carta(ev.c, mr)}.`);
      case 'round': return falar(ev.w === 't' ? `Empatou a ${ORD[ev.r]} vaza.` : `${ev.w === eu ? 'Você ganhou' : n + ' ganhou'} a ${ORD[ev.r]} vaza.`);
      case 'raise': return ev.p === eu ? falar(`Você pediu ${NIVEL[ev.level]}.`) : null; // o pedido dele é lido junto com as opções
      case 'accept': return falar(`${q(ev.p)} aceitou. Vale ${ev.value}.`);
      case 'run': return falar(`${q(ev.p)} correu do pedido.`);
      case 'fold': return falar(`${q(ev.p)} correu da mão.`);
      case 'go': return falar(`${q(ev.p)} vai jogar a mão de onze. Vale 3.`);
      case 'hand': return falar(ev.w == null ? 'Mão empatada, ninguém marca.' : `${ev.w === eu ? 'Você levou' : n + ' levou'} ${pts(ev.points)}. Você ${ev.score[eu]}, ${n} ${ev.score[ele]}.`);
      case 'reveal': return ev.shown ? falar(`${q(ev.p)} mostrou: ${ev.cards.map(c => carta(c, mr)).join(', ')}.`) : null;
      case 'match': return falar(`Fim de jogo. ${ev.w === eu ? 'Você venceu' : n + ' venceu'}, ${g.score[eu]} a ${g.score[ele]}.`);
    }
  }
  /* chamada depois de cada mudança de estado: diz o que você pode fazer agora */
  function vez(scr) {
    if (!cfg.on || scr !== tela) return;
    const g = scr.game, chave = g.seq + (g.over ? 'f' : '') + (scr.cover ? 'c' : '') + (scr.foldArm ? 'x' : '');
    if (chave === visto) return;
    visto = chave;
    clearTimeout(avanco);
    if (g.over) return falar(opcoes(scr));
    if (g.h.phase === 'handover') { // a próxima mão começa sozinha, para o jogo não arrastar
      const s = g.seq;
      avanco = setTimeout(() => { if (tela === scr && !scr.dead && scr.game.seq === s && scr.game.h.phase === 'handover') scr.human({ type: 'next' }); }, 700);
      return;
    }
    if (g.h.turn === eu) falar(opcoes(scr));
  }

  /* ---------- comandos ---------- */
  function jogar(scr, k) {
    const g = scr.game, hh = g.h, o = ordem(scr);
    if (g.over || hh.phase !== 'turn' || hh.turn !== eu) return falar('Agora não é hora de jogar carta. ' + opcoes(scr), true);
    if (k >= o.length) return falar(`Você só tem ${o.length} ${o.length === 1 ? 'carta' : 'cartas'}.`, true);
    calar(); scr.human({ type: 'play', index: o[k], cov: !!scr.cover });
  }
  function comando(c, scr) {
    scr = scr || tela;
    if (!scr) return;
    const g = scr.game, hh = g.h, minha = !g.over && hh.turn === eu, tem = t => minha && g.legal(eu).some(x => x.type === t);
    const nao = () => falar('Isso não dá agora. ' + opcoes(scr), true);
    switch (c) {
      case '1': case '2': case '3': return jogar(scr, +c - 1);
      case 'repetir': return falar(situacao(scr), true);
      case 'placar': return falar(placar(scr) + ` Mão valendo ${hh.value}.`, true);
      case 'vira': return falar(viraTxt(scr) + ' ' + mesa(scr), true);
      case 'ajuda': return falar('Teclas. 1, 2 e 3 jogam a carta, a 1 é a mais forte. T pede truco. A aceita. C corre. B joga coberta. J joga a mão de onze. M mostra a mão, N não mostra. R repete tudo. P diz o placar. V diz a vira e a mesa. Esc cala a voz.', true);
      case 'calar': return calar();
      case 'truco': return tem('raise') ? (calar(), scr.human({ type: 'raise' })) : nao();
      case 'aceitar': return tem('accept') ? (calar(), scr.human({ type: 'accept' })) : nao();
      case 'jogar11': return tem('go') ? (calar(), scr.human({ type: 'go' })) : nao();
      case 'mostrar': return tem('show') ? (calar(), scr.human({ type: 'show' })) : nao();
      case 'esconder': return tem('hide') ? (calar(), scr.human({ type: 'hide' })) : nao();
      case 'coberta':
        if (!minha || hh.phase !== 'turn' || !g.canCover()) return falar('Carta coberta só da segunda vaza em diante, na sua vez.', true);
        scr.cover = !scr.cover; scr.foldArm = false; visto = g.seq + (scr.cover ? 'c' : '');
        falar(scr.cover ? 'Coberta ligada: escolha a carta. Ela não ganha a vaza.' : 'Coberta desligada.', true); return scr.loop();
      case 'correr':
        if (tem('run')) { calar(); return scr.human({ type: 'run' }); }
        if (!tem('fold')) return nao();
        if (hh.phase === 'onze' || scr.foldArm) { calar(); return scr.human({ type: 'fold' }); }
        scr.foldArm = true; visto = g.seq + 'x';
        falar(`Correr da mão entrega ${pts(hh.value)}. Aperte C de novo para confirmar.`, true); return scr.loop();
      case 'seguir':
        if (g.over) { calar(); return scr.cfg.onAgain && scr.cfg.onAgain(); }
        if (hh.phase === 'handover') { clearTimeout(avanco); return scr.human({ type: 'next' }); }
        return falar(opcoes(scr), true);
    }
  }
  const TECLA = { '1': '1', '2': '2', '3': '3', t: 'truco', a: 'aceitar', c: 'correr', b: 'coberta', j: 'jogar11', m: 'mostrar', n: 'esconder', r: 'repetir', p: 'placar', v: 'vira', h: 'ajuda', '?': 'ajuda', escape: 'calar', enter: 'seguir' };
  document.addEventListener('keydown', e => {
    if (!cfg.on || !tela || tela.dead || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const c = TECLA[e.key.toLowerCase()];
    if (!c || (c === 'seguir' && tag === 'BUTTON')) return; // Enter num botão é do botão
    e.preventDefault(); comando(c);
  });

  /* botões com texto completo, para toque e para leitores de tela (TalkBack, VoiceOver, NVDA) */
  function painel(scr, h) {
    if (!cfg.on) return null;
    const g = scr.game, hh = g.h, box = h('div', { class: 'voz-painel', role: 'group', 'aria-label': 'Modo voz' });
    if (!g.over && hh.phase === 'turn' && hh.turn === eu)
      ordem(scr).forEach((i, k) => box.append(h('button', { class: 'btn big voz-carta', onclick: () => jogar(scr, k) }, `${k + 1}: ${scr.cover ? 'cobrir' : 'jogar'} ${carta(hh.hands[eu][i], hh.mr)}`)));
    box.append(h('button', { class: 'btn', onclick: () => comando('repetir', scr) }, 'Repetir a situação'),
      h('button', { class: 'btn', onclick: () => comando('ajuda', scr) }, 'Ajuda das teclas'));
    return box;
  }
  /* opções na tela de início */
  function opcoesEl(h, aoMudar) {
    const box = h('div', { class: 'voz-opcoes' });
    const chk = h('input', { type: 'checkbox', id: 'voz-on', checked: cfg.on, onchange: e => { cfg.on = e.target.checked; salvar(); if (cfg.on) falar('Modo voz ligado. Durante a partida, aperte H para ouvir as teclas.', true); else calar(); aoMudar(); } });
    box.append(h('label', { class: 'voz-liga', for: 'voz-on' }, chk, ' Leitura e narração (modo voz): o jogo é narrado e jogado pelo teclado ou por botões'));
    if (cfg.on) {
      const sel = (rot, ops, val, fn) => h('label', { class: 'f' }, rot, h('select', { onchange: e => { fn(e.target.value); salvar(); } }, ops.map(([v, t]) => h('option', { value: v, selected: String(v) === String(val) }, t))));
      box.append(
        sel('Quem fala', [['site', 'A voz do site'], ['leitor', 'Meu leitor de tela (TalkBack, VoiceOver, NVDA)']], cfg.fala, v => { cfg.fala = v; calar(); }),
        sel('Velocidade da voz', [[0.9, 'Devagar'], [1.2, 'Normal'], [1.6, 'Rápida'], [2, 'Muito rápida']], cfg.vel, v => { cfg.vel = +v; falar('Velocidade da voz.', true); }));
    }
    return box;
  }

  window.TrucoVoz = {
    cfg, dito, carta, falar, calar, evento, vez, painel, opcoesEl, comando, situacao,
    ligado: () => cfg.on,
    entrar(scr) { if (cfg.on) { tela = scr; visto = -1; regiao(); } },
    sair(scr) { if (tela === scr) { tela = null; clearTimeout(avanco); calar(); } }
  };
})();
