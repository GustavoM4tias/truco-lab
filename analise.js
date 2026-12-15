/* Truco Lab — do registro bruto à tabela de decisões e aos perfis.
 * Navegador: window.TrucoAnalise. Node: module.exports. Usado pela aba "Dados" e por ../ml/*.js.
 *
 * Ideia central (vale para qualquer estudo de ML):
 *   1. REGISTRO BRUTO  = o que aconteceu (partida, mãos, eventos). Nunca é editado.
 *   2. TABELA DE DECISÕES = uma linha por decisão, derivada do bruto por REPLAY no motor:
 *        - atributos  : só o que o jogador sabia NAQUELE momento (entrada do modelo);
 *        - ação       : o que ele fez (o que o modelo aprende a prever/escolher);
 *        - rótulos    : o que aconteceu DEPOIS (ganhou a mão? a partida?);
 *        - oculto_*   : o que ele NÃO sabia (mão do adversário). Serve para análise,
 *                       nunca como entrada do modelo: seria vazamento de informação.
 *   3. PERFIS = estatísticas por jogador calculadas sobre a tabela.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.TrucoEngine;
  const B = node ? require('./bots.js') : root.TrucoBots;

  const BLEFE_MAX = 0.40, FORTE_MIN = 0.70;

  /* força 0–9 (4..3) e 10–13 para as manilhas (♦ ♠ ♥ ♣) */
  function code(c, mr) { const s = E.strength(c, mr); return s >= 100 ? 10 + (s - 100) : s; }

  /* Aceita o formato antigo do localStorage ({record:{...}}) e o atual (plano). */
  function normalize(m) {
    if (m && m.schema >= 2 && m.hands) return m;
    const r = m.record || m;
    const botIds = m.botIds || [null, null];
    return {
      schema: 1, rules: E.RULES_LEGACY, id: String(m.id || m.ts || Date.now()), ts: m.ts || null, kind: m.kind || 'humano',
      names: m.names || r.names, target: 12, firstMao: r.hands && r.hands[0] ? r.hands[0].mao : 0,
      players: [0, 1].map(p => botIds[p] ? { type: 'bot', id: botIds[p], params: 'perfis-v0.1' } : { type: 'humano', id: 'humano' }),
      hands: r.hands, final: m.score || r.final, winner: m.winner != null ? m.winner : r.winner
    };
  }
  function playerKey(rec, p) {
    const pl = rec.players && rec.players[p];
    if (pl) return pl.type === 'humano' ? 'humano' : pl.id;
    return rec.names[p];
  }
  const finished = rec => rec.winner === 0 || rec.winner === 1;

  const COLS = ['partida', 'regras', 'origem', 'mao_no', 'seq', 'jogador', 'quem', 'tipo_jogador', 'adversario',
    'fase', 'especial', 'placar_eu', 'placar_adv', 'sou_mao', 'vaza', 'abre_vaza', 'res_vazas', 'vale', 'pedido', 'pode_pedir',
    'c1', 'c2', 'c3', 'n_manilhas', 'p_ganhar', 'carta_adv',
    'acao', 'carta', 'carta_pos', 'coberta', 'ms', 'auto',
    'ganhou_mao', 'pontos_mao', 'ganhou_partida',
    'oculto_adv_c1', 'oculto_adv_c2', 'oculto_adv_c3'];
  const ACAO = { play: 'jogar', accept: 'aceitar', run: 'correr', go: 'jogar_onze', show: 'mostrar', hide: 'esconder' };

  /* Refaz a partida no motor e devolve uma linha por decisão. */
  function extractDecisions(recIn, opts = {}) {
    const rec = normalize(recIn);
    const N = opts.samples || 120;
    const rows = [];
    let seq = 0;
    const res = E.replay(rec, (g, p, a, ev, hd) => {
      const v = g.viewFor(p), h = g.h, mr = h.mr, opp = 1 - p;
      const mine = v.hand.map(c => code(c, mr)).sort((x, y) => y - x);
      const theirs = h.hands[opp].map(c => code(c, mr)).sort((x, y) => y - x);
      const cur = v.rounds[v.roundIdx], op = cur.plays[opp];
      const judged = v.phase !== 'reveal';
      const row = {
        partida: rec.id, regras: rec.rules, origem: rec.kind || '', mao_no: hd.no, seq: seq++, jogador: p,
        quem: playerKey(rec, p), tipo_jogador: rec.players && rec.players[p] ? rec.players[p].type : '', adversario: playerKey(rec, opp),
        fase: v.phase, especial: h.kind, placar_eu: g.score[p], placar_adv: g.score[opp], sou_mao: h.mao === p ? 1 : 0,
        vaza: v.roundIdx + 1, abre_vaza: v.phase === 'turn' && !op ? 1 : 0,
        res_vazas: v.results.map(w => w === 't' ? 'E' : w === p ? 'V' : 'D').join(''),
        vale: v.value, pedido: v.pending ? v.pending.level : 0, pode_pedir: v.canRaise ? 1 : 0,
        c1: mine[0] != null ? mine[0] : '', c2: mine[1] != null ? mine[1] : '', c3: mine[2] != null ? mine[2] : '',
        n_manilhas: mine.filter(x => x >= 10).length,
        p_ganhar: judged ? +B.estimate(v, E.rngFrom(E.sha256(rec.id + ':' + hd.no + ':' + seq)), N).win.toFixed(3) : '',
        carta_adv: !op ? '' : op.cov ? -1 : code(op.c, mr),
        acao: a.type === 'raise' ? (v.phase === 'response' ? 'aumentar' : 'pedir') : a.type === 'fold' ? (v.phase === 'onze' ? 'correr_onze' : 'desistir') : ACAO[a.type],
        carta: '', carta_pos: '', coberta: a.cov ? 1 : 0, ms: ev.ms != null ? ev.ms : '', auto: ev.auto ? 1 : 0,
        ganhou_mao: '', pontos_mao: '', ganhou_partida: finished(rec) ? (rec.winner === p ? 1 : 0) : '',
        oculto_adv_c1: theirs[0] != null ? theirs[0] : '', oculto_adv_c2: theirs[1] != null ? theirs[1] : '', oculto_adv_c3: theirs[2] != null ? theirs[2] : ''
      };
      if (a.type === 'play') {
        const c = code(v.hand[a.index], mr);
        row.carta = c;
        row.carta_pos = mine.length === 1 ? 'unica' : c === mine[0] ? 'alta' : c === mine[mine.length - 1] ? 'baixa' : 'media';
      }
      if (hd.how) { // rótulos: só existem depois que a mão acaba
        row.ganhou_mao = hd.winner == null ? '' : hd.winner === p ? 1 : 0;
        row.pontos_mao = hd.winner == null ? 0 : hd.winner === p ? hd.points : -hd.points;
      }
      rows.push(row);
    });
    return { ok: res.ok, error: res.error || null, rows, rec };
  }

  function toCSV(rows) {
    const esc = v => { const s = String(v == null ? '' : v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [COLS.join(',')].concat(rows.map(r => COLS.map(c => esc(r[c])).join(','))).join('\n');
  }

  /* intervalo de confiança de 95% de uma proporção (Wilson) */
  function wilson(k, n, z = 1.96) {
    if (!n) return { p: null, lo: null, hi: null, n: 0 };
    const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return { p, lo: Math.max(0, (c - m) / d), hi: Math.min(1, (c + m) / d), n };
  }
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /* Perfil de comportamento por jogador ("quem"). */
  function profiles(recordsIn, rows) {
    const P = {};
    const get = k => P[k] || (P[k] = {
      quem: k, partidas: 0, vitorias: 0, maos: 0, maosGanhas: 0, pontos: 0, decisoes: 0,
      trucoOp: 0, trucoPed: 0, blefes: 0, forteOp: 0, fortePed: 0,
      resp: 0, aceitou: 0, correu: 0, aumentou: 0, pAceitou: [], pCorreu: [],
      abre1: 0, abre1Alta: 0, trapOp: 0, trap: 0, cobOp: 0, cob: 0, desist: 0, onzeN: 0, onzeJogou: 0, ms: [], autos: 0
    });
    for (const m of recordsIn) {
      const rec = normalize(m);
      for (const p of [0, 1]) {
        const s = get(playerKey(rec, p));
        if (finished(rec) && !rec.abandoned) { s.partidas++; if (rec.winner === p) s.vitorias++; }
        for (const hd of rec.hands) {
          if (!hd.how) continue;
          s.maos++;
          if (hd.winner === p) { s.maosGanhas++; s.pontos += hd.points; } else if (hd.winner === 1 - p) s.pontos -= hd.points;
        }
      }
    }
    for (const r of rows) {
      const s = get(r.quem);
      s.decisoes++;
      if (r.auto) s.autos++;
      if (r.ms !== '' && r.tipo_jogador === 'humano' && !r.auto) s.ms.push(r.ms);
      const p = r.p_ganhar;
      if (r.fase === 'turn') {
        if (r.pode_pedir) {
          s.trucoOp++;
          if (p >= FORTE_MIN) s.forteOp++;
          if (r.acao === 'pedir') { s.trucoPed++; if (p < BLEFE_MAX) s.blefes++; if (p >= FORTE_MIN) s.fortePed++; }
        }
        if (r.acao === 'jogar' || r.acao === 'desistir') {
          if (r.vaza === 1 && r.abre_vaza && r.acao === 'jogar') {
            s.abre1++;
            if (r.carta_pos === 'alta') s.abre1Alta++;
            if (p >= FORTE_MIN) { s.trapOp++; if (r.carta_pos === 'baixa') s.trap++; }
          }
          if (r.vaza >= 2 && r.regras !== E.RULES_LEGACY && r.acao === 'jogar') { s.cobOp++; if (r.coberta) s.cob++; }
          if (r.acao === 'desistir') s.desist++;
        }
      } else if (r.fase === 'response') {
        s.resp++;
        if (r.acao === 'aceitar') { s.aceitou++; s.pAceitou.push(p); }
        else if (r.acao === 'correr') { s.correu++; s.pCorreu.push(p); }
        else if (r.acao === 'aumentar') s.aumentou++;
      } else if (r.fase === 'onze') {
        s.onzeN++;
        if (r.acao === 'jogar_onze') s.onzeJogou++;
      }
    }
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const rate = (k, n) => n ? k / n : null;
    return Object.values(P).map(s => ({
      quem: s.quem, partidas: s.partidas, vitorias: s.vitorias, vitoria: wilson(s.vitorias, s.partidas),
      maos: s.maos, maoGanha: rate(s.maosGanhas, s.maos), pontosPorMao: rate(s.pontos, s.maos), decisoes: s.decisoes,
      truco: rate(s.trucoPed, s.trucoOp), trucoOp: s.trucoOp, trucoPed: s.trucoPed,
      blefe: rate(s.blefes, s.trucoPed), trucoForte: rate(s.fortePed, s.forteOp),
      resp: s.resp, aceita: rate(s.aceitou, s.resp), corre: rate(s.correu, s.resp), aumenta: rate(s.aumentou, s.resp),
      pAceitou: avg(s.pAceitou), pCorreu: avg(s.pCorreu),
      abreAlta: rate(s.abre1Alta, s.abre1), abre1: s.abre1, armadilha: rate(s.trap, s.trapOp), trapOp: s.trapOp,
      coberta: rate(s.cob, s.cobOp), desist: s.desist, onzeN: s.onzeN, onzeJoga: rate(s.onzeJogou, s.onzeN),
      msMediana: median(s.ms), autos: s.autos
    })).sort((a, b) => (a.quem === 'humano' ? -1 : b.quem === 'humano' ? 1 : b.decisoes - a.decisoes));
  }

  /* Decisões que contrariam a força da mão: blefe, erro, clique errado ou relógio.
   * Não são apagadas: são marcadas para alguém olhar (é assim que se trata um outlier). */
  function atypical(rows, limit = 40) {
    const out = [];
    const msBy = {};
    for (const r of rows) if (r.tipo_jogador === 'humano' && r.ms !== '' && !r.auto) (msBy[r.quem] = msBy[r.quem] || []).push(r.ms);
    const cut = {};
    for (const k in msBy) {
      const s = msBy[k].slice().sort((a, b) => a - b), q = f => s[Math.min(s.length - 1, Math.floor(f * s.length))];
      cut[k] = s.length >= 20 ? q(0.75) + 3 * (q(0.75) - q(0.25)) : Infinity;
    }
    for (const r of rows) {
      const p = r.p_ganhar;
      let why = null;
      if (r.auto) why = 'o relógio jogou no lugar do jogador';
      else if ((r.acao === 'aceitar' || r.acao === 'aumentar') && p < 0.15) why = 'aceitou/aumentou com mão muito fraca';
      else if (r.acao === 'correr' && p > 0.75) why = 'correu com mão forte';
      else if (r.acao === 'pedir' && p < 0.12) why = 'pediu com mão muito fraca (blefe extremo)';
      else if (r.acao === 'desistir' && p > 0.5) why = 'desistiu da mão com chance boa';
      else if (r.acao === 'correr_onze' && p > 0.7) why = 'correu da mão de onze com mão forte';
      else if (r.ms !== '' && r.ms > (cut[r.quem] || Infinity)) why = 'demorou muito mais que o normal (' + (r.ms / 1000).toFixed(0) + ' s)';
      if (why) out.push({ partida: r.partida, mao_no: r.mao_no, quem: r.quem, acao: r.acao, p_ganhar: p, vale: r.pedido || r.vale, motivo: why });
    }
    return out.slice(-limit).reverse();
  }

  /* O sorteio parece justo? Frequência de cada valor de carta e de manilhas por jogador. */
  function deckCheck(recordsIn) {
    const rank = new Array(10).fill(0);
    const man = {};
    let cards = 0, hands = 0, seedOk = 0, seedBad = 0, noSeed = 0;
    for (const m of recordsIn) {
      const rec = normalize(m);
      if (rec.schema >= 2 && rec.seed) { E.verifyRecord(rec).ok ? seedOk++ : seedBad++; } else noSeed++;
      for (const hd of rec.hands) {
        hands++;
        const mr = E.manilhaRank(E.cardFromId(hd.vira));
        for (const p of [0, 1]) {
          const k = playerKey(rec, p), s = man[k] || (man[k] = { quem: k, maos: 0, manilhas: 0 });
          s.maos++;
          for (const id of hd.start[p]) { const c = E.cardFromId(id); rank[c.r]++; cards++; if (c.r === mr) s.manilhas++; }
        }
      }
    }
    const exp = cards / 10;
    const chi2 = exp ? rank.reduce((a, o) => a + (o - exp) * (o - exp) / exp, 0) : 0;
    const EXPM = 12 / 39, VARM = 3 * (4 / 39) * (35 / 39) * (36 / 38); // hipergeométrica: 3 cartas, 4 manilhas em 39
    return {
      hands, cards, rank: rank.map((n, r) => ({ carta: E.RANKS[r], n, esperado: exp })),
      chi2, gl: 9, limite5: 16.92, suspeito: chi2 > 16.92,
      manilhas: Object.values(man).map(s => ({ ...s, media: s.maos ? s.manilhas / s.maos : null, esperado: EXPM, z: s.maos ? (s.manilhas / s.maos - EXPM) / Math.sqrt(VARM / s.maos) : null })),
      seedOk, seedBad, noSeed
    };
  }

  /* Confrontos: vitórias de A sobre B com intervalo de confiança. */
  function matchTable(recordsIn) {
    const T = {};
    for (const m of recordsIn) {
      const rec = normalize(m);
      if (!finished(rec) || rec.abandoned) continue;
      const a = playerKey(rec, 0), b = playerKey(rec, 1);
      if (a === b) continue;
      const [x, y] = a < b ? [a, b] : [b, a];
      const t = T[x + '|' + y] || (T[x + '|' + y] = { a: x, b: y, n: 0, winsA: 0 });
      t.n++;
      if (playerKey(rec, rec.winner) === x) t.winsA++;
    }
    return Object.values(T).map(t => ({ ...t, ic: wilson(t.winsA, t.n) })).sort((p, q) => q.n - p.n);
  }

  /* Tudo de uma vez: limpeza + tabela + perfis. */
  function analyze(recordsIn, opts = {}) {
    const seen = new Set();
    const quality = { total: 0, duplicadas: 0, corrompidas: 0, abandonadas: 0, regrasAntigas: 0, usadas: 0, erros: [] };
    const used = [], rows = [];
    for (const m of recordsIn) {
      quality.total++;
      const rec = normalize(m);
      if (seen.has(rec.id)) { quality.duplicadas++; continue; }
      seen.add(rec.id);
      const legacy = rec.rules === E.RULES_LEGACY;
      if (legacy) quality.regrasAntigas++;
      if (legacy && !opts.incluirAntigas) continue;
      const ex = extractDecisions(rec, opts);
      if (!ex.ok) { quality.corrompidas++; quality.erros.push({ partida: rec.id, erro: ex.error }); continue; }
      if (rec.abandoned || !finished(rec)) quality.abandonadas++;
      quality.usadas++;
      used.push(rec);
      for (const r of ex.rows) rows.push(r);
    }
    return { quality, records: used, rows, profiles: profiles(used, rows), atypical: atypical(rows), deck: deckCheck(used), matches: matchTable(used) };
  }

  const api = { COLS, BLEFE_MAX, FORTE_MIN, normalize, playerKey, extractDecisions, toCSV, wilson, profiles, atypical, deckCheck, matchTable, analyze };
  if (node) module.exports = api;
  else root.TrucoAnalise = api;
})(typeof window !== 'undefined' ? window : globalThis);
