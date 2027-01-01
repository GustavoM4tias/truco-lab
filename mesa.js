/* Truco Lab — Modo Mesa: o Mestre joga com um baralho de verdade.
 * Quem está na mesa informa a vira, as 3 cartas do Mestre e cada lance do adversário; o Mestre responde.
 * As cartas do adversário NUNCA são informadas antes de serem jogadas: o Mestre só sabe o que veria na mesa.
 *
 * O estado é só a lista do que foi informado; a partida inteira é refeita a cada chamada (determinístico),
 * então o mesmo estado sempre dá as mesmas respostas. Navegador: window.TrucoMesa. Node: module.exports.
 *
 * Protocolo (um objeto por chamada; `id` em todas menos na primeira):
 *   { acao:'nova', apelido:'Fulano', comeca:'adversario'|'jogador', jogador:'Nome' }   (jogador: opcional, nome do lado da plataforma nos textos)     quem é o mão na 1ª mão
 *   { acao:'mao', vira:'7c', cartas:['3p','ae','4o'] }                  cartas do Mestre nesta mão
 *   { acao:'carta', carta:'2c' }  ou  { acao:'carta', coberta:true }    lance do adversário
 *   { acao:'truco' } { acao:'aceito' } { acao:'corro' } { acao:'desisto' } { acao:'vou' }
 * Nas respostas, o lado da plataforma (o Mestre) aparece como `jogador` e quem está do outro lado como `adversario`.
 * Lance informado não volta: não há desfazer. Carta do adversário só entra quando é jogada na mesa.
 * Cartas: valor (4 5 6 7 Q J K A 2 3) + naipe (o=ouros e=espadas c=copas p=paus, ou o símbolo). */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const E = NODE ? require('./engine.js') : root.TrucoEngine;
  const M = NODE ? require('./mestre.js') : root.TrucoMestre;
  const Z = NODE ? require('./zap.js') : null; // o Zap jogou a API em 23/12/2026; as mesas dele (mv 102) continuam com ele. Mesas novas: o Mestre 21.4
  const V3 = NODE ? require('./mestre3.js') : null; // versões 21.4, 21.5 e 21.6: as mesas da API. As da 12.1 e do Zap seguem com quem começou
  const doZap = st => !!Z && st.mv === Z.VERSAO, do3 = st => !!V3 && V3.VERSOES.indexOf(st.mv) >= 0;
  const NOVAS = 21.8; // 01/01/2027: mesas novas voltam para a 21.8, a de melhor resultado nas partidas reais (74 em 105). A 21.9 e a 22 seguem aqui para as mesas delas
  /* Mesa nova: vai para a 21.8 (NOVAS): a 21.4 com parte dos dezessete ajustes de jogada e de pagamento de truco (lista em mestre3.js). A 21.4, a 21.5, a 21.6, a 21.7, a 21.9 e a 22 ficam guardadas aqui para as mesas delas. PARTE = fração das mesas novas que vai para a 21.8; sem a variável vale 1, todas
   * (0 = todas na 21.4, 1 = todas na 21.8; a variável TRUCO_PARTE_NOVA troca sem mexer no código). O sorteio sai do código da mesa, então dá para conferir depois.
   * Para desistir de uma versão depois de publicada: PARTE 0, nunca voltar ao código antigo (ele não conhece as mesas dela e as que estivessem em andamento cairiam).
   * Valor que não dá para entender ("off", "30") vira 0: na dúvida, tudo na versão já provada. */
  const lerParte = x => { const s = String(x == null ? '' : x).trim().replace(',', '.'); if (!s) return 1; const n = +s; return n >= 0 && n <= 1 ? n : 0; };
  const PARTE = lerParte(NODE ? process.env.TRUCO_PARTE_NOVA : undefined);
  const sortear = (id, parte) => !V3 ? M.VERSAO : parseInt(E.sha256('sorteio:' + id).slice(0, 8), 16) / 4294967296 < (parte === undefined ? PARTE : parte) ? NOVAS : V3.ANTERIOR;
  /* a mão anterior inteira, como o jogador p a viu (a carta coberta do outro não aparece): só a 21.5 recebe */
  const maoAntes = (g, p) => { const hs = g.record.hands, r = hs[hs.length - 2]; return r && r.no === g.h.no - 1 ? { no: r.no, ev: r.events.map(e => e.t === 'play' && e.cov && e.p !== p ? Object.assign({}, e, { c: null }) : e) } : null; };
  const { RANKS, SUITS, LEVEL_NAME, cardFromId, makeDeck, manilhaRank } = E;
  const NAIPE = { o: '♦', e: '♠', c: '♥', p: '♣', '♦': '♦', '♠': '♠', '♥': '♥', '♣': '♣' };
  const ORD = ['1ª', '2ª', '3ª'];

  function carta(x) {
    const s = String(x == null ? '' : x).trim();
    const r = s.slice(0, -1).toUpperCase(), n = NAIPE[s.slice(-1).toLowerCase()];
    if (!n || RANKS.indexOf(r) < 0) throw new Error('carta inválida: "' + s + '" (use valor + naipe, ex.: 7c, Ap, 3o, Qe)');
    return r + n;
  }
  const novoId = () => E.randomSeed().slice(0, 10);

  /* Refaz a partida a partir do estado. Devolve o jogo e o que falta informar. */
  function montar(st) { // mesa criada antes de 17/12/2026 (sem st.mv) é refeita com o Mestre daquela época, senão os lances informados deixam de encaixar
    const ant = M.ANTES && M.ANTES[st.mv || 1];                 // mv = versão do Mestre quando a mesa foi criada
    if (!ant) return montar0(st);
    const agora = {}; for (const k in ant) { agora[k] = M.TILT[k]; M.TILT[k] = ant[k]; }
    try { return montar0(st); } finally { for (const k in agora) M.TILT[k] = agora[k]; }
  }
  function montar0(st) {
    const maos = st.maos, nomes = [st.apelido || 'Adversário', doZap(st) ? Z.NOME : 'Mestre'];
    const g = new E.Game({
      names: nomes, firstMao: st.comeca ? 1 : 0, seed: 'mesa:' + st.id,
      players: [{ type: 'humano', id: 'mesa', apelido: st.apelido || null }, { type: 'bot', id: doZap(st) ? 'zap' : 'mestre' }],
      dealFn: no => {
        const m = maos[no - 1], usados = new Set([m.vira].concat(m.cartas));
        return { hands: [makeDeck().map(c => c.id).filter(id => !usados.has(id)).slice(0, 3), m.cartas], vira: m.vira };
      }
    });
    const rng = E.rngFrom(E.sha256('mesa:' + st.id + ':mestre')), mem = M.newMem(null); // sem memória de outras partidas: a mesa é refeita do zero a cada lance e precisa dar sempre o mesmo resultado
    const zap = doZap(st) ? Z.criar(g, rng) : null, modo = do3(st) ? V3.modo(st.mv) : null;
    const feed = [];
    let corte = 0, hi = 0, ai = 0, ei = 0, precisa = 'mao';
    g.on(ev => { const t = texto(ev, [nomes[0], st.jogador || 'Jogador'], g); if (t) feed.push(Object.assign({ mao: g.handNo, quem: ev.p == null ? null : ev.p === 1 ? 'jogador' : 'adversario' }, t)); });
    const fecharMao = () => { // troca as cartas de enfeite do adversário pelo que realmente se viu
      const rec = g.h.rec, m = maos[hi];
      const vistas = rec.events.filter(e => e.t === 'play' && e.p === 0 && e.c).map(e => e.c);
      const extra = (m.reveladas || []).filter(c => vistas.indexOf(c) < 0);
      rec.start[0] = vistas.concat(extra).concat([null, null, null]).slice(0, 3);
      rec.mesa = true;
    };
    if (!maos.length) return { g, feed, corte, precisa, nomes };
    g.start();
    for (let guard = 0; guard < 5000; guard++) {
      const h = g.h;
      if (g.over) { fecharMao(); precisa = 'fim'; break; }
      if (h.phase === 'handover') {
        fecharMao();
        if (ai < maos[hi].acts.length) throw new Error('há lances informados depois do fim da mão ' + (hi + 1));
        if (hi + 1 >= maos.length) { precisa = 'mao'; break; }
        g.act(0, { type: 'next' }); hi++; ai = 0; ei = 0; continue;
      }
      if (h.phase === 'reveal') { g.act(h.turn, { type: 'hide' }); continue; }
      if (h.turn === 1) {
        const v = g.viewFor(1), eu = do3(st) ? (maos[hi].eu = maos[hi].eu || []) : null, ja = eu && eu[ei]; if (modo && modo.fim) v.antes = maoAntes(g, 1); // 21.4 e 21.5: cada lance do Mestre fica gravado na mesa (eu), então ela refaz igual mesmo que o motor mude
        let a = null;
        if (ja) { a = { type: ja[0] }; if (ja[0] === 'play') { a.index = v.hand.findIndex(c => c.id === ja[1]); if (ja[2]) a.cov = true; } V3.observar(v, mem, modo); }
        else if (eu) { const r3 = E.rngFrom(E.sha256('mesa:' + st.id + ':' + hi + ':' + ei)); try { a = V3.decide(v, r3, mem, modo); } catch (e) { a = null; } if (!a) a = M.decide(v, r3, M.newMem(null)); } // se o motor novo falhar, a 12.1 responde
        else a = zap ? zap(v) : M.decide(v, rng, mem);
        if (!g.isLegal(1, a)) a = g.legal(1)[0];
        if (eu && !ja) eu.push(a.type === 'play' ? [a.type, v.hand[a.index].id].concat(a.cov ? [1] : []) : [a.type]);
        ei++; g.act(1, a); continue;
      }
      const acts = maos[hi].acts;
      if (ai >= acts.length) { precisa = 'jogada'; break; }
      corte = feed.length;
      lance(g, acts[ai++], maos[hi]);
    }
    return { g, feed, corte, precisa, nomes };
  }

  function lance(g, a, m) {
    const h = g.h, leg = g.legal(0), tem = t => leg.some(x => x.type === t);
    const map = { truco: 'raise', aceito: 'accept', corro: 'run', desisto: 'fold', vou: 'go' };
    if (a.t === 'carta') {
      if (!tem('play')) throw new Error('agora não é hora de jogar carta');
      if (a.cov && !g.canCover()) throw new Error('carta coberta só da 2ª vaza em diante');
      let idx = 0;
      if (a.c) {
        const usadas = new Set([m.vira].concat(m.cartas));
        h.rec.events.forEach(e => { if (e.t === 'play' && e.p === 0 && e.c) usadas.add(e.c); });
        if (usadas.has(a.c)) throw new Error('a carta ' + a.c + ' já apareceu nesta mão (vira, mão do jogador ou já jogada)');
        const j = h.hands[0].findIndex(c => c.id === a.c);
        if (j >= 0) idx = j; else h.hands[0][0] = cardFromId(a.c);
      } else if (!a.cov) throw new Error('faltou dizer qual carta');
      g.act(0, { type: 'play', index: idx, cov: !!a.cov });
      if (!a.c) { const ev = h.rec.events.filter(e => e.t === 'play' && e.p === 0).pop(); ev.c = null; }
      return;
    }
    const tipo = map[a.t];
    if (!tipo) throw new Error('lance desconhecido: ' + a.t);
    if (!tem(tipo)) throw new Error('"' + a.t + '" não vale agora. Opções: ' + (opcoes(g).join(', ') || 'nenhuma'));
    g.act(0, { type: tipo });
  }

  function opcoes(g) {
    const leg = g.legal(0), out = [], tem = t => leg.some(x => x.type === t);
    if (tem('play')) { out.push('carta'); if (g.canCover()) out.push('coberta'); }
    if (tem('raise')) out.push('truco');
    if (tem('accept')) out.push('aceito');
    if (tem('run')) out.push('corro');
    if (tem('fold')) out.push('desisto');
    if (tem('go')) out.push('vou');
    return out;
  }

  /* o que mostrar para cada acontecimento; para o Mestre, vem como ORDEM para quem segura as cartas dele */
  function texto(ev, nomes, g) {
    const eu = ev.p === 1, adv = nomes[0];
    switch (ev.t) {
      case 'deal': return null;
      case 'play':
        if (eu) return { tipo: 'ordem', carta: ev.c, coberta: !!ev.cov, texto: ev.cov ? `Jogue o ${ev.c} virado para baixo (coberta)` : `Jogue o ${ev.c}` };
        return { tipo: 'info', texto: ev.c ? `${adv} jogou ${ev.c}${ev.cov ? ' coberta' : ''}` : `${adv} jogou uma carta coberta` };
      case 'raise': return eu ? { tipo: 'ordem', texto: `Peça ${LEVEL_NAME[ev.level]}! (vale ${ev.level})` } : { tipo: 'info', texto: `${adv} pediu ${LEVEL_NAME[ev.level]}` };
      case 'accept': return eu ? { tipo: 'ordem', texto: `Aceite — a mão vale ${ev.value}` } : { tipo: 'info', texto: `${adv} aceitou — vale ${ev.value}` };
      case 'run': return eu ? { tipo: 'ordem', texto: 'Corra do pedido' } : { tipo: 'info', texto: `${adv} correu` };
      case 'fold': return eu ? { tipo: 'ordem', texto: g.h.phase === 'onze' ? 'Não jogue esta mão (corra)' : 'Desista da mão' } : { tipo: 'info', texto: `${adv} desistiu da mão` };
      case 'go': return eu ? { tipo: 'ordem', texto: 'Jogue a mão de onze — vale 3' } : { tipo: 'info', texto: `${adv} decidiu jogar a mão de onze — vale 3` };
      case 'round': return { tipo: 'vaza', texto: ev.w === 't' ? `${ORD[ev.r]} vaza: empate` : `${ORD[ev.r]} vaza: ${nomes[ev.w]}` };
      case 'hand': return { tipo: 'mao', texto: ev.w == null ? 'Mão empatada: ninguém marca' : `${nomes[ev.w]} levou ${ev.points} ${ev.points === 1 ? 'ponto' : 'pontos'} · placar ${adv} ${ev.score[0]} × ${ev.score[1]} ${nomes[1]}` };
      case 'match': return { tipo: 'fim', texto: `Fim de jogo — ${nomes[ev.w]} venceu` };
    }
    return null;
  }

  /* fotografia do jogo: tudo o que a tela (ou quem chama a API) precisa */
  /* Memória curta das últimas mesas: a resposta depende só do estado, então consulta sem lance novo e a conferência antes de
   * cada lance reaproveitam a conta já feita. A chave é o estado inteiro (o banco devolve os campos em outra ordem, daí o ordenar). */
  const GUARDA = 24, prontas = new Map();
  const ordenar = x => Array.isArray(x) ? x.map(ordenar) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => { o[k] = ordenar(x[k]); return o; }, {}) : x;
  const chaveDe = st => JSON.stringify(ordenar(st));
  function foto(st) {
    if (!NODE) return fotoNova(st);
    const ja = prontas.get(chaveDe(st)); if (ja) return JSON.parse(ja);
    const r = fotoNova(st); // grava os lances do Mestre em st (eu): a chave é a do estado já completo, o que vai para o banco
    prontas.set(chaveDe(st), JSON.stringify(r)); if (prontas.size > GUARDA) prontas.delete(prontas.keys().next().value);
    return r;
  }
  function fotoNova(st) {
    const r = montar(st), g = r.g, h = g.h;
    const s = {
      id: st.id, apelido: st.apelido || null, placar: { adversario: g.score[0], jogador: g.score[1] },
      precisa: r.precisa, mao: st.maos.length, novidades: r.feed.slice(r.corte), historico: r.feed,
      fim: g.over, vencedor: g.over ? (g.matchWinner === 1 ? 'jogador' : 'adversario') : null
    };
    if (h) {
      const viva = r.precisa === 'jogada';
      Object.assign(s, {
        vira: h.vira.id, manilha: RANKS[h.mr], tipo: h.kind, vale: h.value, quemEMao: h.mao === 1 ? 'jogador' : 'adversario',
        pedido: h.pending ? { de: h.pending.by === 1 ? 'jogador' : 'adversario', valor: h.pending.level } : null,
        cartasDoJogador: viva ? h.hands[1].map(c => c.id) : [],
        vazas: h.rounds.map(rd => ({ adversario: jog(rd.plays[0]), jogador: jog(rd.plays[1]), ganhou: rd.winner == null ? null : rd.winner === 't' ? 'empate' : rd.winner === 1 ? 'jogador' : 'adversario' })),
        opcoes: viva ? opcoes(g) : [], proximoPedido: viva && g.legal(0).some(x => x.type === 'raise') ? g.legal(0).find(x => x.type === 'raise').level : null,
        usadas: viva ? usadasNaMao(h, st.maos[st.maos.length - 1]) : []
      });
    }
    if (r.precisa === 'mao' && !g.over) {
      const mao = g.handNo === 0 ? (st.comeca ? 1 : 0) : g.dealer; // o mão alterna a cada mão
      s.proximaMao = { numero: st.maos.length + 1, quemEMao: mao === 1 ? 'jogador' : 'adversario' };
    }
    return { foto: s, registro: g.over ? registro(st, g) : null };
  }
  const jog = pl => !pl ? null : pl.cov ? { coberta: true, carta: null } : { carta: pl.c.id };
  function usadasNaMao(h, m) {
    const u = [m.vira].concat(m.cartas);
    h.rec.events.forEach(e => { if (e.t === 'play' && e.p === 0 && e.c) u.push(e.c); });
    return u;
  }
  function registro(st, g) {
    const rec = JSON.parse(JSON.stringify(g.record));
    rec.id = 'mesa-' + st.id; rec.kind = 'mesa'; rec.ts = st.ts || Date.now(); rec.jogador = st.apelido || null;
    return rec;
  }

  /* aplica uma chamada do protocolo. st = estado atual (ou null para 'nova'). Devolve { estado, foto, registro }. */
  function aplicar(st, b) {
    b = b || {};
    const acao = String(b.acao || '').toLowerCase();
    if (acao === 'nova') {
      const c = String(b.comeca || 'adversario').toLowerCase();
      const id = novoId(); st = { v: 1, mv: sortear(id), id, apelido: String(b.apelido || '').trim().slice(0, 24) || null, jogador: String(b.jogador || '').trim().slice(0, 24) || null, comeca: c.startsWith('j') || c.startsWith('m') ? 1 : 0, maos: [], ts: Date.now() };
      return Object.assign({ estado: st }, foto(st));
    }
    if (!st) throw new Error('mesa não encontrada');
    const novo = JSON.parse(JSON.stringify(st));
    const antes = foto(st).foto;
    const ultima = novo.maos[novo.maos.length - 1];
    if (acao === 'mao') {
      if (antes.fim) throw new Error('a partida já acabou');
      if (antes.precisa !== 'mao') throw new Error('a mão atual ainda não terminou');
      const vira = carta(b.vira), cartas = (b.cartas || []).map(carta);
      if (cartas.length !== 3 || new Set(cartas.concat([vira])).size !== 4) throw new Error('informe a vira e 3 cartas diferentes para o jogador');
      novo.maos.push({ vira, cartas, acts: [] });
    } else {
      if (antes.precisa !== 'jogada') throw new Error(antes.fim ? 'a partida já acabou' : 'antes informe a vira e as cartas do jogador (acao "mao")');
      if (acao === 'carta' || acao === 'coberta') {
        const cov = acao === 'coberta' || !!b.coberta;
        ultima.acts.push({ t: 'carta', c: b.carta ? carta(b.carta) : null, cov });
      } else if (['truco', 'aceito', 'corro', 'desisto', 'vou'].indexOf(acao) >= 0) ultima.acts.push({ t: acao });
      else throw new Error('ação desconhecida: "' + acao + '"');
    }
    return Object.assign({ estado: novo }, foto(novo)); // se o lance for inválido, foto() lança e nada é gravado
  }

  const conhecida = mv => !(mv > M.VERSAO) || (!!Z && mv === Z.VERSAO) || (!!V3 && V3.VERSOES.indexOf(mv) >= 0); // versões 13 a 21.3: o motor delas não está mais aqui
  const api = { VERSAO: V3 ? NOVAS : M.VERSAO, conhecida, aplicar, foto, carta, NAIPE, opcoes, montar, sortear, lerParte, PARTE, NO_AR: V3 ? (PARTE <= 0 ? [V3.ANTERIOR] : PARTE >= 1 ? [NOVAS] : [V3.ANTERIOR, NOVAS]) : [M.VERSAO] }; // montar: usado pelo estudo (ml/mesas.js)
  if (NODE) module.exports = api; else root.TrucoMesa = api;
})(typeof window !== 'undefined' ? window : globalThis);
