/* Truco Lab — tela do Modo Mesa (baralho de verdade). Usa a API /api/mesa quando há servidor;
 * sem servidor, roda o mesmo protocolo dentro do navegador (mesa.js) e guarda o estado aqui. */
(function () {
  'use strict';
  const E = window.TrucoEngine, Mesa = window.TrucoMesa;
  const { RANKS, SUITS, LEVEL_NAME } = E;
  const K_ID = 'trucolab.mesaId', K_ST = 'trucolab.mesaEstado', K_AP = 'trucolab.apelido';
  const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(kid)); }
    return e;
  }
  const net = () => window.TrucoLab && window.TrucoLab.Net.ok;
  let root = null, foto = null, erro = '', ocupado = false;
  let sel = { vira: null, cartas: [] }, coberta = false, revelando = null;
  let cfg = { apelido: ls.get(K_AP) || '', comeca: 'adversario' };

  async function chamar(body) {
    if (net()) {
      const r = await fetch('/api/mesa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || 'falha na API');
      return j;
    }
    const r = Mesa.aplicar(body.acao === 'nova' ? null : ls.get(K_ST), body);
    ls.set(K_ST, r.estado);
    return r.foto;
  }
  async function retomar() {
    const id = ls.get(K_ID);
    if (!id) return null;
    try {
      if (net()) { const r = await fetch('/api/mesa?id=' + encodeURIComponent(id)); return r.ok ? r.json() : null; }
      const st = ls.get(K_ST);
      return st && st.id === id ? Mesa.foto(st).foto : null;
    } catch (e) { return null; }
  }
  async function enviar(body) {
    if (ocupado) return;
    ocupado = true; erro = '';
    try {
      foto = await chamar(Object.assign({ id: foto && foto.id }, body));
      ls.set(K_ID, foto.id);
      sel = { vira: null, cartas: [] }; coberta = false; revelando = null;
    } catch (e) { erro = e.message; }
    ocupado = false;
    desenhar();
  }

  /* ---------- peças ---------- */
  const vermelho = id => id.slice(-1) === '♦' || id.slice(-1) === '♥';
  const mini = (id, cls = '') => h('span', { class: 'mcard ' + (vermelho(id) ? 'red ' : '') + cls }, h('b', {}, id.slice(0, -1)), h('i', {}, id.slice(-1)));
  const vazio = t => h('span', { class: 'mcard empty' }, t || '');
  function baralho(bloqueadas, marcadas, ontap) {
    const bl = new Set(bloqueadas), mk = new Set(marcadas);
    return h('div', { class: 'deck' }, [3, 2, 1, 0].map(s => h('div', { class: 'deck-row' }, RANKS.map((r, i) => {
      const id = r + SUITS[s];
      return h('button', { class: 'dk' + (s === 0 || s === 2 ? ' red' : '') + (mk.has(id) ? ' on' : ''), disabled: bl.has(id) && !mk.has(id), onclick: () => ontap(id) }, h('b', {}, r), h('i', {}, SUITS[s]));
    }))));
  }
  const quem = x => x === 'jogador' ? 'Mestre' : (foto && foto.apelido) || 'Adversário';

  function topo() {
    const f = foto;
    return h('div', { class: 'mesa-top' },
      h('div', { class: 'mesa-score' }, h('span', {}, quem('adversario')), h('b', {}, f.placar.adversario + ' × ' + f.placar.jogador), h('span', {}, '👑 Mestre')),
      h('div', { class: 'mesa-meta' },
        f.vira ? h('span', {}, 'Mão ' + f.mao, f.tipo === 'onze' ? ' · mão de onze' : f.tipo === 'ferro' ? ' · 11 × 11' : '', ' · vale ' + f.vale) : null,
        h('span', { class: 'mesa-id', title: 'Código desta mesa (para acompanhar pela API)' }, 'mesa ' + f.id)));
  }
  function falas() {
    const nov = (foto.novidades || []).filter(n => n.quem !== 'adversario' || n.tipo !== 'info');
    if (!nov.length) return null;
    return h('div', { class: 'mesa-says' }, h('small', {}, 'O Mestre responde'),
      nov.map(n => h('p', { class: 'say ' + n.tipo }, n.tipo === 'ordem' ? '👉 ' + n.texto : n.texto)));
  }
  function tabuleiro() {
    const f = foto;
    if (!f.vira || f.precisa !== 'jogada') return null;
    return h('div', { class: 'mesa-board' },
      h('div', { class: 'mb-col' }, h('small', {}, 'Vira · manilha ' + f.manilha), mini(f.vira, 'big')),
      h('div', { class: 'mb-col grow' }, h('small', {}, 'Vazas (em cima: Mestre · embaixo: ' + quem('adversario') + ')'),
        h('div', { class: 'mb-vazas' }, f.vazas.map((v, i) => h('div', { class: 'mb-vaza' + (v.ganhou ? ' done' : '') },
          v.jogador ? (v.jogador.carta ? mini(v.jogador.carta) : vazio('cob.')) : vazio(),
          v.adversario ? (v.adversario.carta ? mini(v.adversario.carta) : vazio('cob.')) : vazio(),
          h('em', {}, v.ganhou ? (v.ganhou === 'empate' ? 'empate' : quem(v.ganhou)) : (i + 1) + 'ª'))))),
      h('div', { class: 'mb-col' }, h('small', {}, 'Na mão do Mestre'), h('div', { class: 'mb-hand' }, f.cartasDoJogador.length ? f.cartasDoJogador.map(c => mini(c)) : vazio('—'))));
  }

  /* ---------- etapas ---------- */
  function etapaInicio() {
    return h('div', { class: 'setup' },
      h('div', {}, h('h2', {}, 'Modo Mesa'), h('p', { class: 'sub' }, 'Jogue com um baralho de verdade. Você dá as cartas, informa a vira e as 3 cartas do Mestre, e conta o que o adversário fez. O Mestre diz o que jogar — e nunca fica sabendo as cartas do adversário antes de irem para a mesa.')),
      h('div', { class: 'row' },
        h('label', { class: 'f' }, 'Apelido do adversário', h('input', { class: 'inp', maxlength: 24, value: cfg.apelido, placeholder: 'ex.: Gustavo', oninput: e => { cfg.apelido = e.target.value; ls.set(K_AP, cfg.apelido.trim()); } })),
        h('label', { class: 'f' }, 'Quem é mão na primeira', h('select', { onchange: e => { cfg.comeca = e.target.value; } },
          h('option', { value: 'adversario' }, 'O adversário'), h('option', { value: 'jogador' }, 'O Mestre'))),
        h('button', { class: 'btn gold big', onclick: () => enviar({ acao: 'nova', apelido: cfg.apelido, comeca: cfg.comeca, id: undefined }) }, 'Começar partida')),
      h('p', { class: 'note' }, net() ? 'Cada lance é gravado no banco. A mesma partida pode ser acompanhada ou jogada pela API (/api/mesa) com o código da mesa.' : 'Sem servidor: a partida fica guardada só neste navegador.'));
  }
  function etapaMao() {
    const f = foto, pm = f.proximaMao || { numero: f.mao + 1, quemEMao: 'adversario' };
    const todas = [sel.vira].concat(sel.cartas).filter(Boolean), cheio = sel.vira && sel.cartas.length === 3;
    const toque = id => {
      if (sel.vira === id) sel.vira = null;
      else if (sel.cartas.includes(id)) sel.cartas = sel.cartas.filter(c => c !== id);
      else if (!sel.vira) sel.vira = id;
      else if (sel.cartas.length < 3) sel.cartas.push(id);
      desenhar();
    };
    return h('div', { class: 'mesa-step' },
      h('h3', {}, 'Mão ' + pm.numero + ' — ' + quem(pm.quemEMao) + ' é mão'),
      h('p', { class: 'sub tight' }, !sel.vira ? 'Toque na VIRA.' : !cheio ? 'Agora as 3 cartas do Mestre (' + sel.cartas.length + ' de 3).' : 'Confira e confirme.'),
      h('div', { class: 'mesa-slots' },
        h('div', {}, h('small', {}, 'Vira'), sel.vira ? mini(sel.vira, 'big') : vazio('?')),
        h('div', {}, h('small', {}, 'Cartas do Mestre'), h('div', { class: 'mb-hand' }, [0, 1, 2].map(i => sel.cartas[i] ? mini(sel.cartas[i], 'big') : vazio('?'))))),
      baralho([], todas, toque),
      h('div', { class: 'row' }, h('button', { class: 'btn gold big', disabled: !cheio || ocupado, onclick: () => enviar({ acao: 'mao', vira: sel.vira, cartas: sel.cartas }) }, 'Confirmar mão')));
  }
  function etapaJogada() {
    const f = foto, o = f.opcoes, tem = x => o.includes(x), nomeAdv = quem('adversario');
    const bts = [];
    if (tem('truco')) bts.push(h('button', { class: 'btn on', onclick: () => enviar({ acao: 'truco' }) }, f.pedido ? 'Ele aumentou para ' + LEVEL_NAME[f.proximoPedido] : 'Ele pediu ' + LEVEL_NAME[f.proximoPedido]));
    if (tem('aceito')) bts.push(h('button', { class: 'btn green', onclick: () => enviar({ acao: 'aceito' }) }, 'Ele aceitou'));
    if (tem('corro')) bts.push(h('button', { class: 'btn red', onclick: () => enviar({ acao: 'corro' }) }, 'Ele correu'));
    if (tem('vou')) bts.push(h('button', { class: 'btn green', onclick: () => enviar({ acao: 'vou' }) }, 'Ele vai jogar (vale 3)'));
    if (tem('desisto')) bts.push(h('button', { class: 'btn', onclick: () => { if (confirm(nomeAdv + ' desistiu da mão?')) enviar({ acao: 'desisto' }); } }, f.tipo === 'onze' && !tem('carta') ? 'Ele não vai jogar' : 'Ele desistiu da mão'));
    return h('div', { class: 'mesa-step' },
      h('h3', {}, f.pedido ? 'O Mestre pediu ' + LEVEL_NAME[f.pedido.valor] + '. O que ' + nomeAdv + ' respondeu?' : tem('carta') ? 'Vez de ' + nomeAdv + '. O que ele fez?' : 'O que ' + nomeAdv + ' decidiu?'),
      bts.length ? h('div', { class: 'row' }, bts) : null,
      tem('carta') ? h('div', {},
        h('p', { class: 'sub tight' }, coberta ? 'Toque na carta que ele jogou COBERTA (se você viu), ou use o botão.' : 'Jogou carta? Toque nela:'),
        baralho(f.usadas, [], id => enviar({ acao: 'carta', carta: id, coberta })),
        tem('coberta') ? h('div', { class: 'row' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: coberta, onchange: e => { coberta = e.target.checked; desenhar(); } }), 'Jogou coberta'),
          coberta ? h('button', { class: 'btn', onclick: () => enviar({ acao: 'coberta' }) }, 'Coberta, não vi qual era') : null) : null) : null);
  }
  function etapaRevelar() {
    const ult = foto.historico.length;
    if (revelando == null) return ult && foto.mao > 0 ? h('button', { class: 'btn', onclick: () => { revelando = []; desenhar(); } }, 'Informar cartas que ele não mostrou (opcional)') : null;
    return h('div', { class: 'mesa-step' },
      h('h3', {}, 'Cartas que ' + quem('adversario') + ' não mostrou na última mão'),
      baralho([], revelando, id => { revelando = revelando.includes(id) ? revelando.filter(c => c !== id) : revelando.length < 3 ? revelando.concat([id]) : revelando; desenhar(); }),
      h('div', { class: 'row' },
        h('button', { class: 'btn green', disabled: !revelando.length, onclick: () => enviar({ acao: 'revelar', cartas: revelando }) }, 'Guardar'),
        h('button', { class: 'btn', onclick: () => { revelando = null; desenhar(); } }, 'Cancelar')));
  }

  function desenhar() {
    if (!root) return;
    if (!foto) { root.replaceChildren(etapaInicio(), erro ? h('p', { class: 'note err' }, erro) : ''); return; }
    const f = foto, corpo = [topo(), falas(), tabuleiro()];
    if (erro) corpo.push(h('p', { class: 'note err' }, erro));
    if (f.fim) corpo.push(h('div', { class: 'mesa-step' }, h('h3', {}, 'Fim de jogo — ' + quem(f.vencedor) + ' venceu'), etapaRevelar()));
    else if (f.precisa === 'mao') { if (revelando != null) corpo.push(etapaRevelar()); else corpo.push(etapaMao(), etapaRevelar()); }
    else corpo.push(etapaJogada());
    corpo.push(h('div', { class: 'row mesa-foot' },
      h('button', { class: 'btn', disabled: ocupado || !f.mao, onclick: () => enviar({ acao: 'desfazer' }) }, '↩ Desfazer'),
      h('button', { class: 'btn', onclick: () => { if (f.fim || confirm('Sair desta partida e começar outra?')) { foto = null; ls.set(K_ID, null); desenhar(); } } }, 'Nova partida'),
      h('details', { class: 'mesa-log' }, h('summary', {}, 'Lances da partida'), (f.historico || []).map(n => h('p', {}, 'Mão ' + n.mao + ' · ' + n.texto.replace('👉 ', ''))))));
    root.replaceChildren(h('div', { class: 'mesa' }, corpo));
  }

  window.TrucoMesaUI = {
    async render(el) {
      root = el;
      if (!foto) foto = await retomar();
      desenhar();
    }
  };
})();
