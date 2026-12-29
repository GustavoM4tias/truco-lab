/* Truco Lab — Histórico via API: comparativo por versão do Mestre, mesas ao vivo e lista de partidas (só administrador).
 * Só lê /api/mesas. Cada mesa tem o seu número, então várias partidas ao mesmo tempo aparecem lado a lado sem se misturar. */
(function () {
  'use strict';
  const META = 200, PAG = 50, RAPIDO = 2000, LENTO = 4000, DESCANSO = 20 * 60e3;
  const nv = v => String(v).replace('.', ',');                 // 20.1 -> 20,1
  const ZAP = 102, quem = v => v === ZAP ? 'Zap' : 'Mestre', rot = v => v === ZAP ? 'Zap v2' : `Versão ${nv(v)}`, curto = v => v === ZAP ? 'Zap v2' : 'v' + nv(v); // 102 = o Zap (zap.js) jogando no lugar do Mestre
  const F = { versoes: null, busca: '', sit: 'fim', testes: false, pag: 1, de: '', ate: '', das: '', as: '' }; // filtros: ficam ao abrir uma partida e voltar. versoes: lista das escolhidas, somadas; vazia = todas
  /* período: conta a hora em que a partida começou, no relógio de quem está vendo. O horário vale para cada dia do período: "das" entra, "às" não (12:00 às 18:00 e 18:00 às 23:00 não repetem partida).
   * Se terminar antes de começar (22:00 às 02:00), passa da meia-noite. */
  const dois = n => String(n).padStart(2, '0'), minutos = t => +t.slice(0, 2) * 60 + +t.slice(3, 5), temPeriodo = () => !!(F.de || F.ate || F.das || F.as);
  function noPeriodo(ts) {
    const d = new Date(ts), dia = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; if ((F.de && dia < F.de) || (F.ate && dia > F.ate)) return false;
    const m = d.getHours() * 60 + d.getMinutes(), a = F.das ? minutos(F.das) : 0, b = !F.as || F.as === '23:59' ? 1440 : minutos(F.as) || 1440; return a < b ? m >= a && m < b : m >= a || m < b;
  }
  function textoPeriodo() {
    const dm = x => x.split('-').reverse().slice(0, 2).join('/'), dia = F.de && F.de === F.ate ? `dia ${dm(F.de)}` : F.de && F.ate ? `${dm(F.de)} a ${dm(F.ate)}` : F.de ? `desde ${dm(F.de)}` : F.ate ? `até ${dm(F.ate)}` : '';
    return [dia, F.das && F.as ? `das ${F.das} às ${F.as}` : F.das ? `a partir das ${F.das}` : F.as ? `até as ${F.as}` : ''].filter(Boolean).join(', ');
  }
  let vez = 0; // cada abertura da tela tem um número; a anterior para de consultar
  const ehTeste = ap => /^teste/i.test(ap || '');
  function margem(v, n) { // intervalo de 95% (Wilson)
    if (!n) return null; const z = 1.96, p = v / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [c - m, c + m];
  }
  const tempo = s => s < 5 ? 'agora' : s < 60 ? `há ${s} s` : s < 7200 ? `há ${Math.floor(s / 60)} min` : s < 172800 ? `há ${Math.floor(s / 3600)} h` : `há ${Math.floor(s / 86400)} dias`;

  let LIMITE = 180; // segundos sem lance para a partida contar como interrompida (o servidor manda o valor)
  const andando = m => !m.fim && m.parada < LIMITE, quieta = m => andando(m) ? 0 : 1; // terminadas e interrompidas vão para o fim

  async function render(root, X) {
    const { h, Net, when } = X, pct = (x, d) => X.pct(x, d).replace('.', ','), por = (el, ...f) => el.replaceChildren(...f.filter(x => x != null && x !== '')), eu = ++vez, ativo = () => eu === vez && tela.isConnected && !root.hidden;
    let mesas = [], atual = 0, noAr = [], /* versões que recebem mesa nova: duas enquanto durar o sorteio */ terminadas = null, seguindo = null, ultimaViva = Date.now(), relogio = null, assinatura = '', lendo = false, lidoEm = Date.now(), emJogo = null;
    const elVivo = h('div', { class: 'vivo' }), elResumo = h('div', { class: 'box resumo' }), elVersoes = h('details', { class: 'box versoes-caixa' }), elLista = h('div', { class: 'box' });
    const nomeVersoes = h('summary', { class: 'inp' }), listaVersoes = h('div', { class: 'menu-versoes' }), selVersao = h('details', { class: 'versoes' }, nomeVersoes, listaVersoes), selSit = h('select', { class: 'inp', onchange: e => mudar({ sit: e.target.value }) });
    const fechaMenu = e => { if (!selVersao.isConnected) return document.removeEventListener('pointerdown', fechaMenu); if (!selVersao.contains(e.target)) selVersao.open = false; };
    document.addEventListener('pointerdown', fechaMenu); selVersao.addEventListener('keydown', e => { if (e.key === 'Escape' && selVersao.open) { selVersao.open = false; nomeVersoes.focus(); } });
    const filtros = h('div', { class: 'row hist-filtros' },
      h('div', { class: 'f' }, h('span', {}, 'Quem jogou'), selVersao),
      h('label', { class: 'f' }, 'Situação', selSit),
      h('label', { class: 'f' }, 'Apelido ou nº da mesa', h('input', { class: 'inp', type: 'search', value: F.busca, oninput: e => mudar({ busca: e.target.value }) })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: F.testes, onchange: e => mudar({ testes: e.target.checked }) }), 'Incluir testes'));
    const campo = (rotulo, tipo, k) => h('label', { class: 'f' }, rotulo, h('input', { class: 'inp', type: tipo, value: F[k], 'data-p': k, onchange: e => mudar({ [k]: e.target.value }) }));
    const limpar = h('button', { class: 'btn', onclick: () => { periodo.querySelectorAll('[data-p]').forEach(i => { i.value = ''; }); mudar({ de: '', ate: '', das: '', as: '' }); periodo.querySelector('[data-p]').focus(); } }, 'Limpar período');
    const periodo = h('div', { class: 'row hist-filtros hist-periodo' }, campo('Do dia', 'date', 'de'), campo('Até o dia', 'date', 'ate'), campo('Das (horário)', 'time', 'das'), campo('Às (horário)', 'time', 'as'), limpar);
    const tela = h('div', { class: 'setup pagina' }, X.cabecalho('Histórico', 'Partidas jogadas pela API: acompanhe as que estão em andamento e reveja as que já terminaram.', X.abas()), filtros, periodo, elResumo, elVivo, elLista, elVersoes);
    root.replaceChildren(tela);
    elResumo.append(h('p', { class: 'sub' }, 'Lendo as partidas…')); elVersoes.hidden = elLista.hidden = true;

    function mudar(o) { Object.assign(F, { pag: 1 }, o); desenhar(); }
    const base = () => mesas.filter(m => F.testes || !ehTeste(m.ap));
    const situacao = m => m.fim ? 'fim' : m.parada + (Date.now() - lidoEm) / 1000 < LIMITE ? 'viva' : 'parada';
    const conta = l => { const f = l.filter(m => m.fim), v = f.filter(m => m.venc === 1).length; return { n: f.length, v, d: f.length - v, paradas: l.filter(m => situacao(m) === 'parada').length, vivas: l.filter(m => situacao(m) === 'viva').length }; };
    const escolhida = v => F.versoes.includes(v), alternar = v => mudar({ versoes: escolhida(v) ? F.versoes.filter(x => x !== v) : F.versoes.concat(v).sort((a, b) => b - a) });

    async function lerLista() {
      if (lendo) return; lendo = true;
      try {
        const r = await Net.get('/api/mesas'); if (eu !== vez) return;
        atual = r.versao; noAr = r.noAr && r.noAr.length ? r.noAr : [atual]; LIMITE = r.limite || LIMITE; lidoEm = Date.now(); if (F.versoes == null) F.versoes = noAr.slice();
        mesas = r.mesas.map(([id, ap, mv, ts, fim, pa, pm, venc, maos, parada]) => ({ parada: parada == null ? (Date.now() - ts) / 1000 : parada, id, ap, mv, ts, fim: !!fim && venc != null, pa, pm, venc, maos }));
        desenhar();
      } catch (e) { if (eu === vez && !mesas.length) elResumo.replaceChildren(h('p', { class: 'sub' }, 'Não consegui ler o histórico. '), h('button', { class: 'btn', onclick: lerLista }, 'Tentar de novo')); }
      finally { lendo = false; }
    }

    function desenhar() {
      const todas = base(), versoes = [...new Set(todas.map(m => m.mv).concat(noAr))].sort((a, b) => b - a);
      const foco = document.activeElement && tela.contains(document.activeElement) ? document.activeElement.dataset.k : null, uma = F.versoes.length === 1 ? F.versoes[0] : null;
      const nosso = uma ? quem(uma) : F.versoes.length && !F.versoes.includes(ZAP) ? 'Mestre' : 'Nosso lado';
      const nome = !F.versoes.length ? 'Todas as versões' : uma ? rot(uma) : F.versoes.length <= 4 ? F.versoes.map(rot).join(' + ') : `${F.versoes.length} versões juntas`;
      nomeVersoes.textContent = nome + (uma != null && noAr.includes(uma) || F.versoes.length > 1 && F.versoes.length === noAr.length && F.versoes.every(v => noAr.includes(v)) ? ' (no ar)' : '');
      listaVersoes.replaceChildren(h('label', { class: 'op' }, h('input', { type: 'checkbox', 'data-k': 'm0', checked: !F.versoes.length, onchange: () => mudar({ versoes: F.versoes.length ? [] : noAr.slice() }) }), 'Todas as versões'),
        ...versoes.map(v => h('label', { class: 'op' }, h('input', { type: 'checkbox', 'data-k': 'm' + v, checked: escolhida(v), onchange: () => alternar(v) }), `${rot(v)}${noAr.includes(v) ? ' (no ar)' : ''}`)));
      const per = textoPeriodo(), noTempo = temPeriodo() ? todas.filter(m => noPeriodo(m.ts)) : todas; limpar.hidden = !per;
      const bus = F.busca.trim().toLowerCase(), daVersao = noTempo.filter(m => (!F.versoes.length || escolhida(m.mv)) && (!bus || (m.ap || '').toLowerCase().includes(bus) || m.id.includes(bus)));
      // comparativo
      const c = conta(daVersao), ic = margem(c.v, c.n);
      selSit.replaceChildren(...[['fim', `Terminadas (${c.n})`], ['viva', `Ao vivo (${c.vivas})`], ['parada', `Interrompidas (${c.paradas})`], ['todas', `Todas (${daVersao.length})`]].map(([k, t]) => h('option', { value: k, selected: F.sit === k }, t)));
      por(elResumo, h('h4', {}, `Vitórias · ${nome}${per ? ` · ${per}` : ''}${bus ? ` · busca “${F.busca.trim()}”` : ''}`),
        c.n ? h('div', {}, h('div', { class: 'duelo' },
          h('div', {}, h('span', {}, nosso), h('b', { class: 'win' }, pct(c.v / c.n, 1)), h('small', {}, `${c.v} ${c.v === 1 ? 'vitória' : 'vitórias'}`)),
          h('div', { class: 'dir' }, h('span', {}, 'Adversários'), h('b', { class: 'lose' }, pct(c.d / c.n, 1)), h('small', {}, `${c.d} ${c.d === 1 ? 'vitória' : 'vitórias'}`))),
          h('div', { class: 'bar duelo-barra' }, h('i', { style: `width:${100 * c.v / c.n}%` }), h('i', { style: `width:${100 * c.d / c.n}%` })))
          : h('p', { class: 'sub' }, F.de && F.ate && F.de > F.ate ? 'O dia inicial está depois do dia final.' : 'Nenhuma partida terminada com esse filtro ainda.'),
        h('p', { class: 'muted hist-nota' }, c.n ? `${c.n} ${c.n === 1 ? 'partida terminada' : 'partidas terminadas'}. Pela quantidade jogada, a taxa real deve estar entre ${pct(ic[0])} e ${pct(ic[1])}. ` : '',
          c.paradas ? `${c.paradas} ${c.paradas === 1 ? 'interrompida' : 'interrompidas'}, fora da conta.` : ''),
        uma != null && noAr.includes(uma) && !bus && !per ? h('div', { class: 'meta' }, h('span', {}, `Meta de ${META} partidas: ${Math.min(c.n, META)} de ${META}`), h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, 100 * c.n / META)}%` }))) : null);
      // versão a versão
      elVersoes.hidden = false;
      elVersoes.replaceChildren(h('summary', {}, 'Comparar versões' + (per ? ` · ${per}` : '')), h('p', { class: 'muted hist-dica' }, 'Marque duas ou mais para somar o resultado delas.'), h('div', { class: 'scroll' }, h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Somar', 'Versão', 'Partidas', 'Vitórias', 'Adversários', 'Faixa provável', 'Interrompidas'].map(x => h('th', {}, x)))),
        h('tbody', {}, versoes.filter(v => !per || escolhida(v) || noTempo.some(m => m.mv === v)).map(v => { const k = conta(noTempo.filter(m => m.mv === v)), i = margem(k.v, k.n), ir = () => mudar({ versoes: [v] });
          return h('tr', { class: 'click' + (escolhida(v) ? ' me' : '') + (k.n && k.n < 30 ? ' pouco' : ''), onclick: ir }, h('td', { class: 'marca', onclick: e => e.stopPropagation() }, h('label', {}, h('input', { type: 'checkbox', 'data-k': 't' + v, 'aria-label': `Somar: ${rot(v)}`, checked: escolhida(v), onchange: () => alternar(v) }))),
            h('td', {}, h('button', { class: 'elo', 'data-k': 'v' + v, onclick: e => { e.stopPropagation(); ir(); } }, rot(v)), noAr.includes(v) ? h('span', { class: 'pill humano' }, 'no ar') : null),
            h('td', {}, String(k.n)), h('td', { class: 'win' }, k.n ? `${pct(k.v / k.n)} (${k.v})` : '—'), h('td', { class: 'lose' }, k.n ? `${pct(k.d / k.n)} (${k.d})` : '—'), h('td', {}, i ? `${pct(i[0])} a ${pct(i[1])}` : '—'), h('td', {}, String(k.paradas))); })),
        F.versoes.length > 1 ? (() => { const k = conta(noTempo.filter(m => escolhida(m.mv))), i = margem(k.v, k.n); return h('tfoot', {}, h('tr', { class: 'juntas' }, h('td', {}, ''), h('td', {}, `Juntas (${F.versoes.length})`), h('td', {}, String(k.n)), h('td', { class: 'win' }, k.n ? `${pct(k.v / k.n)} (${k.v})` : '—'), h('td', { class: 'lose' }, k.n ? `${pct(k.d / k.n)} (${k.d})` : '—'), h('td', {}, i ? `${pct(i[0])} a ${pct(i[1])}` : '—'), h('td', {}, String(k.paradas)))); })() : null)),
        h('p', { class: 'muted hist-nota' }, 'Apagadas: menos de 30 partidas, a sorte ainda pesa muito.'));
      // lista
      const l = daVersao.filter(m => F.sit === 'todas' || F.sit === situacao(m)), vis = l.slice(0, F.pag * PAG);
      elLista.hidden = false;
      por(elLista, h('div', { class: 'row hist-topo' }, h('h4', {}, `Partidas (${l.length})`), h('button', { class: 'btn', onclick: exportar }, 'Exportar terminadas (.json)')),
        l.length ? h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Quando', 'Adversário', 'Resultado', 'Placar (nosso x adv.)', 'Mãos', 'Quem jogou', 'Mesa'].map(x => h('th', {}, x)))),
          h('tbody', {}, vis.map(m => { const ir = () => m.fim ? abrir(m.id) : seguir(m.id); return h('tr', { class: 'click', onclick: ir }, h('td', {}, when(m.ts)), h('td', {}, h('button', { class: 'elo', onclick: e => { e.stopPropagation(); ir(); } }, m.ap || 'sem apelido')),
            h('td', { class: !m.fim ? '' : m.venc === 1 ? 'win' : 'lose' }, !m.fim ? (situacao(m) === 'viva' ? 'ao vivo' : 'interrompida') : m.venc === 1 ? `${quem(m.mv)} venceu` : 'Adversário venceu'), h('td', {}, m.fim ? `${m.pm} x ${m.pa}` : '—'), h('td', {}, String(m.maos)), h('td', {}, rot(m.mv)), h('td', { class: 'mono' }, m.id)); })))) : h('p', { class: 'sub' }, 'Nenhuma partida com esse filtro.'),
        l.length > vis.length ? h('button', { class: 'btn', onclick: () => { F.pag++; desenhar(); } }, `Mostrar mais (${l.length - vis.length})`) : null);
      if (foco) { const e = tela.querySelector(`[data-k="${foco}"]`); if (e) e.focus({ preventScroll: true }); }
    }
    async function abrir(id) { try { const r = await Net.get('/api/mesas?partida=' + encodeURIComponent(id)); if (eu === vez) { vez++; X.abrir(r); } } catch (e) { alert('Não consegui abrir essa partida. Tente de novo.'); } }
    async function exportar(e) {
      const b = e.target, t = b.textContent; b.disabled = true; b.textContent = 'Preparando…';
      try {
        const ids = temPeriodo() ? new Set(mesas.filter(m => noPeriodo(m.ts)).map(m => 'mesa-' + m.id)) : null, vs = F.versoes.length ? F.versoes : [...new Set(mesas.map(m => m.mv))], out = []; for (const v of vs) out.push(...await Net.get('/api/mesas?exportar=' + v)); // uma versão por vez: a resposta do site tem limite de tamanho
        X.download(`truco-lab-api-${F.versoes.length ? 'v' + F.versoes.join('+') : 'todas'}${ids ? '-periodo' : ''}.json`, JSON.stringify(out.filter(r => (F.testes || !ehTeste(r.jogador)) && (!ids || ids.has(r.id))), null, 1), 'application/json');
      } catch (err) { alert('Não consegui exportar. Tente de novo.'); }
      b.disabled = false; b.textContent = t;
    }

    /* ---------- ao vivo ---------- */
    function seguir(id) { seguindo = seguindo === id ? null : id; assinatura = ''; if (seguindo) elVivo.scrollIntoView({ block: 'start' }); consultar(); }
    const vermelha = id => /[♦♥]$/.test(id);
    const mcarta = (id, cls = '') => h('span', { class: 'mc ' + (vermelha(id) ? 'red ' : '') + cls }, h('b', {}, id.slice(0, -1)), h('i', {}, id.slice(-1)));
    const verso = () => h('span', { class: 'mc verso', title: 'carta ainda não jogada' });
    const vaga = () => h('span', { class: 'mc vaga' });
    const jogada = (c, venceu) => !c ? vaga() : c.coberta ? h('span', { class: 'mc verso coberta', title: 'jogada coberta' }, 'cob.') : mcarta(c.carta, venceu ? 'venceu' : '');
    function cartao(m) {
      const seg = seguindo === m.id, viva = andando(m), nos = quem(m.versao), pessoa = m.apelido || 'Adversário';
      const vez = !viva || m.precisa === 'mao' ? null : 'pessoa'; // o nosso lado responde na hora: a espera é sempre pela outra pessoa
      const est = m.fim ? `Fim de jogo: ${m.vencedor === 'jogador' ? nos : pessoa} venceu` : !viva ? 'Partida parada' : m.precisa === 'mao' ? 'Esperando as cartas da próxima mão' : m.pedido ? (m.pedido.de === 'jogador' ? `${nos} pediu ${m.pedido.valor}: falta a resposta` : `${pessoa} pediu ${m.pedido.valor}`) : `Vez de ${pessoa}`;
      const lances = m.lances || [], ultimo = lances[lances.length - 1];
      const linhas = lances.map(l => h('div', { class: l.tipo === 'vaza' || l.tipo === 'mao' || l.tipo === 'fim' ? 'k' : '' }, l.texto));
      if (m.completo) { let no = 0; lances.forEach((l, i) => { if (l.mao !== no) { no = l.mao; linhas[i] = h('div', {}, h('b', { class: 'mao-no' }, `Mão ${no}`), linhas[i]); } }); }
      const vazas = [0, 1, 2].map(i => m.vazas[i] || {});
      const restam = m.vira && !m.fim ? Math.max(0, 3 - vazas.filter(v => v.adversario).length) : 0;
      const lado = (cls, nome, pontos, ativo, cartas) => h('div', { class: 'mm-lado ' + cls + (ativo ? ' vez' : '') },
        h('div', { class: 'mm-nome' }, h('b', {}, nome), h('span', { class: 'mm-pts', title: 'pontos na partida' }, String(pontos))),
        h('div', { class: 'mm-mao' }, cartas));
      return h('article', { class: 'viva' + (seg ? ' seg' : '') + (viva ? '' : ' parada'), 'data-mesa': m.id },
        h('header', {}, h('span', { class: 'pill' + (viva ? ' humano' : '') }, m.fim ? 'terminou' : viva ? 'ao vivo' : 'interrompida'), h('small', { class: 'mono' }, `mesa ${m.id} · ${curto(m.versao)} · ${tempo(m.parada)}`)),
        m.erro ? h('p', { class: 'lose' }, 'Não consegui refazer esta mesa: ' + m.erro) : null,
        h('div', { class: 'minimesa' },
          lado('cima', pessoa, m.placar.adversario, vez === 'pessoa', Array.from({ length: restam }, verso)),
          h('div', { class: 'mm-centro' },
            h('div', { class: 'mm-vira' }, h('small', {}, 'Vira'), m.vira ? mcarta(m.vira) : vaga()),
            h('div', { class: 'mm-vazas' }, vazas.map((v, i) => h('div', { class: 'mm-vaza' }, jogada(v.adversario, v.ganhou === 'adversario'), jogada(v.jogador, v.ganhou === 'jogador'),
              h('small', {}, v.ganhou === 'empate' ? 'empate' : `${i + 1}ª`)))),
            h('div', { class: 'mm-vale' }, h('small', {}, m.mao ? `Mão ${m.mao}` : 'Mão'), h('b', {}, String(m.vale)), h('small', {}, m.tipo === 'onze' ? 'mão de onze' : m.tipo === 'ferro' ? '11 × 11' : 'vale'))),
          lado('baixo', nos, m.placar.jogador, false, m.cartas.map(c => mcarta(c)))),
        h('p', { class: 'mm-estado' }, est),
        ultimo && !seg ? h('p', { class: 'mm-ultimo' }, h('small', {}, 'Último lance'), ultimo.texto) : null,
        seg ? h('div', { class: 'tl-list lances tudo' }, linhas) : null,
        h('button', { class: 'btn', 'data-seg': m.id, onclick: () => seguir(m.id) }, seg ? 'Fechar lances' : 'Ver todos os lances'));
    }
    function desenharVivo(l) {
      const ass = JSON.stringify([seguindo, l]).replace(/"parada":(\d+)/g, (_, s) => `"parada":${s < LIMITE ? 0 : 1}`);
      const horas = () => l.forEach(m => { const e = elVivo.querySelector(`[data-mesa="${m.id}"] header small`); if (e) e.textContent = `mesa ${m.id} · ${curto(m.versao)} · ${tempo(m.parada)}`; });
      if (ass === assinatura) return horas(); assinatura = ass; // sem lance novo: só o relógio muda, a tela não pisca
      const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.seg : null, cx = elVivo.querySelector('.lances.tudo'), rol = cx ? [cx.scrollTop, cx.scrollHeight - cx.scrollTop - cx.clientHeight < 30] : null;
      // interrompida ou com erro sai do ao vivo (fica na lista abaixo); só volta se você a abrir por lá
      l = l.filter(m => m.id === seguindo || m.fim || (andando(m) && !m.erro));
      const vivasAgora = l.filter(andando).length;
      por(elVivo, h('div', { class: 'vivo-topo' }, h('span', { class: 'ponto' + (vivasAgora ? ' on' : '') }), h('b', {}, vivasAgora ? `${vivasAgora} ${vivasAgora === 1 ? 'partida' : 'partidas'} ao vivo` : 'Nenhuma partida ao vivo'), h('small', {}, 'Atualiza sozinho a cada poucos segundos. Partida sem lance há mais de 3 minutos sai daqui e vai para a lista, em Interrompidas.')),
        l.length ? h('div', { class: 'vivas' }, l.map(cartao)) : '');
      const nx = elVivo.querySelector('.lances.tudo'); if (nx) nx.scrollTop = !rol || rol[1] ? nx.scrollHeight : rol[0]; // acompanha o fim, a menos que você tenha subido para ler
      if (foco) { const b = elVivo.querySelector(`[data-seg="${foco}"]`); if (b) b.focus({ preventScroll: true }); }
    }
    let falhas = 0, emVoo = false, ultimo = null; // última resposta completa, com a hora em que chegou
    /* nada mudou no servidor: reaproveita as mesas, só envelhecendo o tempo sem lance (e tirando a que terminou há mais de 90 s) */
    const envelhecer = () => { const s = (Date.now() - ultimo.em) / 1000; return { pulso: ultimo.pulso, terminadas: ultimo.terminadas, mesas: ultimo.mesas.map(m => Object.assign({}, m, { parada: Math.round(m.parada + s) })).filter(m => !m.fim || m.parada < 90 || m.id === seguindo) }; };
    async function consultar() {
      clearTimeout(relogio); if (!ativo() || emVoo) { if (emVoo && ativo()) relogio = setTimeout(consultar, 400); return; }
      if (document.hidden) return; // aba escondida: para de consultar; volta sozinha
      let prox = LENTO; emVoo = true; const pediu = seguindo;
      try {
        let r = await Net.get('/api/mesas?vivas=1' + (pediu ? '&ver=' + encodeURIComponent(pediu) : '') + (ultimo && ultimo.pulso ? '&pulso=' + encodeURIComponent(ultimo.pulso) : '')); if (!ativo()) return;
        if (r.igual && ultimo) r = envelhecer(); else ultimo = Object.assign({ em: Date.now() }, r);
        falhas = 0; const l = r.mesas.slice().sort((a, b) => (b.id === seguindo) - (a.id === seguindo) || quieta(a) - quieta(b) || a.criada - b.criada);
        if (pediu === seguindo) desenharVivo(l);
        if (l.some(m => !m.fim && m.parada < 300)) { ultimaViva = Date.now(); prox = RAPIDO; }
        const agora = l.filter(andando).map(m => m.id).sort().join(); // começou, terminou ou parou alguma: refaz as contas
        if (terminadas !== null && (r.terminadas !== terminadas || agora !== emJogo)) lerLista();
        terminadas = r.terminadas; emJogo = agora;
      } catch (e) { if (!ativo()) return; prox = Math.min(30000, RAPIDO * 2 ** ++falhas); if (falhas > 1) { assinatura = ''; elVivo.replaceChildren(h('div', { class: 'vivo-topo' }, h('span', { class: 'ponto' }), h('b', {}, 'Sem conexão com o ao vivo'), h('small', {}, 'Tentando de novo.'))); } }
      finally { emVoo = false; }
      if (Date.now() - ultimaViva > DESCANSO) { // muito tempo sem partida: para, para não gastar o banco à toa
        assinatura = ''; elVivo.replaceChildren(h('div', { class: 'vivo-topo' }, h('span', { class: 'ponto' }), h('b', {}, 'Ao vivo em pausa'), h('button', { class: 'btn', onclick: () => { ultimaViva = Date.now(); consultar(); } }, 'Voltar a acompanhar'))); return;
      }
      relogio = setTimeout(consultar, prox);
    }
    const volta = () => { if (!ativo()) return document.removeEventListener('visibilitychange', volta); if (!document.hidden) { ultimaViva = Date.now(); consultar(); } };
    document.addEventListener('visibilitychange', volta);
    lerLista(); consultar();
  }
  window.TrucoHistApi = { render };
})();
