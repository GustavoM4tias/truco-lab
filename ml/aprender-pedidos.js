/* Aprende, nas mesas reais, as três perguntas que decidem pedir e pagar truco, cada uma olhando a situação inteira
 * (plataforma/mestre.js, função situacao: chance nas cartas, vaza, carta na mesa, quem fez a 1ª, placar, quanto o
 * adversário pede e corre nesta partida):
 *   PAGAR  = chance de o Mestre ganhar a mão quando paga o truco do adversário
 *   CORRE  = chance de o adversário correr quando o Mestre pede truco
 *   PAGO   = chance de o Mestre ganhar quando o truco dele é pago
 *   SEM    = pontos que a mão rende, em média, quando o Mestre NÃO pede naquele momento
 * Confere cada resposta em mesas que ficaram de fora do aprendizado (5 partes) e grava dados/derivados/modelo-pedidos.json.
 * Uso: node ml/aprender-pedidos.js <arquivo de mesas.json> [--aplicar]   (--aplicar grava os números em plataforma/mestre.js)
 */
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
require(R + '/plataforma/mestre-tabela.js');
const M = require(R + '/plataforma/mestre.js'), Mesa = require(R + '/plataforma/mesa.js');
const arq = process.argv[2], APLICAR = process.argv.includes('--aplicar');
const NF = M.NOMES_SIT.length;

// ---------- 1. refaz as mesas e anota cada decisão com a situação e o que aconteceu ----------
const orig = M.decide; let cur = null;
M.decide = (view, rr, mem) => {
  const a = orig(view, rr, mem);
  const resp = view.phase === 'response' && !!view.pending;
  const turn = view.phase === 'turn' && view.canRaise;
  if ((resp || turn) && view.kind === 'normal') { const x = M.ultimaSituacao(); if (x) cur.push({ t: resp ? 'r' : 't', hn: view.handNo, x, act: a.type, lv: resp ? view.pending.level : 0, v: view.value, sc: [view.score[view.me], view.score[1 - view.me]] }); }
  return a;
};
const rows = []; let nm = 0;
for (const st of JSON.parse(fs.readFileSync(arq, 'utf8'))) {
  if (!st.maos || !st.maos.length || /^teste/i.test(st.apelido || '')) continue;
  cur = []; let m; try { m = Mesa.montar(st); } catch (e) { continue; }
  const hs = m.g.record.hands || [], mv = st.mv || 1, tabela = mv <= 14 || mv >= 18; nm++;
  for (const d of cur) { const h = hs.find(z => z.no === d.hn); if (!h || !h.how) continue; rows.push({ ...d, mesa: nm, tabela, win: h.winner === 1 ? 1 : 0, val: h.value, pts: h.winner === 1 ? h.value : -h.value }); }
}
M.decide = orig;

// ---------- 2. ajuste ----------
const dot = (w, x) => { let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * x[i]; return s; };
const sig = z => 1 / (1 + Math.exp(-z));
function logistica(X, y, l2) { // descida de gradiente com regularização (o termo base fica livre)
  const w = new Array(NF).fill(0), n = X.length; if (!n) return w;
  for (let it = 0; it < 4000; it++) {
    const g = new Array(NF).fill(0);
    for (let i = 0; i < n; i++) { const e = sig(dot(w, X[i])) - y[i]; for (let j = 0; j < NF; j++) g[j] += e * X[i][j]; }
    for (let j = 0; j < NF; j++) w[j] -= 0.5 * (g[j] / n + (j ? l2 * w[j] : 0));
  }
  return w;
}
function linear(X, y, l2) {
  const w = new Array(NF).fill(0), n = X.length; if (!n) return w;
  for (let it = 0; it < 6000; it++) {
    const g = new Array(NF).fill(0);
    for (let i = 0; i < n; i++) { const e = dot(w, X[i]) - y[i]; for (let j = 0; j < NF; j++) g[j] += e * X[i][j]; }
    for (let j = 0; j < NF; j++) w[j] -= 0.15 * (g[j] / n + (j ? l2 * w[j] : 0));
  }
  return w;
}
const L2 = 0.01;
const conj = {
  PAGAR: rows.filter(r => r.t === 'r' && r.act !== 'run'),
  CORRE: rows.filter(r => r.t === 't' && r.tabela && r.act === 'raise'),
  PAGO: rows.filter(r => r.t === 't' && r.tabela && r.act === 'raise' && r.val > r.v),
  SEM: rows.filter(r => r.t === 't' && r.tabela && r.act !== 'raise'),
  PEDE: rows.filter(r => r.t === 't' && r.tabela && r.act === 'raise'),
  SEM6: rows.filter(r => r.t === 't' && r.v > 1 && r.tabela && r.act !== 'raise'),
  PEDE6: rows.filter(r => r.t === 't' && r.v > 1 && r.tabela && r.act === 'raise'),
};
const alvo = { PAGAR: r => r.win, CORRE: r => (r.val === r.v && r.win ? 1 : 0), PAGO: r => r.win, SEM: r => Math.max(-4, Math.min(4, r.pts / r.v)), PEDE: r => Math.max(-4, Math.min(4, r.pts / r.v)) };
alvo.SEM6 = alvo.SEM; alvo.PEDE6 = alvo.PEDE;
const LIN = { SEM: 1, PEDE: 1, SEM6: 1, PEDE6: 1 };
const ajusta = (nome, rs) => (LIN[nome] ? linear : logistica)(rs.map(r => r.x), rs.map(alvo[nome]), L2);
const prev = (nome, w, x) => LIN[nome] ? dot(w, x) : sig(dot(w, x));

// ---------- 3. conferência em mesas que ficaram de fora (5 partes, por mesa) ----------
const K = 5, fora = {}; // fora[nome] = previsões feitas sem ter visto a mesa
for (let k = 0; k < K; k++) {
  const W = {}; for (const nome in conj) W[nome] = ajusta(nome, conj[nome].filter(r => r.mesa % K !== k));
  for (const r of rows) if (r.mesa % K === k) r.f = { PAGAR: prev('PAGAR', W.PAGAR, r.x), CORRE: prev('CORRE', W.CORRE, r.x), PAGO: prev('PAGO', W.PAGO, r.x), SEM: prev('SEM', W.SEM, r.x), PEDE: prev('PEDE', W.PEDE, r.x), SEM6: prev('SEM6', W.SEM6, r.x), PEDE6: prev('PEDE6', W.PEDE6, r.x) };
}
const pct = v => (100 * v).toFixed(0) + '%';
console.log(`mesas reais ${nm} · decisões anotadas ${rows.length}`);
for (const nome of ['PAGAR', 'CORRE', 'PAGO']) {
  const rs = conj[nome].slice().sort((a, b) => a.f[nome] - b.f[nome]), n = rs.length, q = 5; let erro = 0;
  console.log(`\n${nome}: ${n} casos reais. Previsto (sem ter visto a mesa) × acontecido, do menor para o maior:`);
  for (let i = 0; i < q; i++) { const p = rs.slice(Math.floor(i * n / q), Math.floor((i + 1) * n / q)); const a = p.reduce((s, r) => s + r.f[nome], 0) / p.length, b = p.reduce((s, r) => s + alvo[nome](r), 0) / p.length; erro += Math.abs(a - b) / q; console.log(`   previsto ${pct(a).padStart(4)}  aconteceu ${pct(b).padStart(4)}  (${p.length} casos)`); }
  console.log(`   erro médio ${pct(erro)}`);
}
// pagar: a escolha do modelo, conferida nos pedidos que o Mestre pagou de verdade (resultado conhecido), por tamanho da aposta
{
  const min = r => (r.lv - r.v) / (2 * r.lv); // chance mínima para pagar valer, na conta de pontos
  for (const [nome, f] of [['TRUCO (3)', r => r.lv === 3], ['6 OU MAIS', r => r.lv > 3]]) {
    const rs = conj.PAGAR.filter(f), g = { paga: [0, 0, 0, 0], corre: [0, 0, 0, 0] };
    for (const r of rs) { const k = r.f.PAGAR >= min(r) ? 'paga' : 'corre'; g[k][0]++; g[k][1] += r.win; g[k][2] += r.pts; g[k][3] -= r.v; }
    const todos = rows.filter(r => r.t === 'r' && f(r)); let pagaria = 0; for (const r of todos) if (r.f.PAGAR >= min(r)) pagaria++;
    console.log(`\nPAGAR ${nome}: recebidos ${todos.length}, a tabela pagou ${rs.length}, o modelo pagaria ${pagaria}. Conferido nos pagos de verdade:`);
    for (const k of ['paga', 'corre']) console.log(`   onde o modelo ${k === 'paga' ? 'pagaria: ' : 'correria:'} ${String(g[k][0]).padStart(4)} casos, Mestre ganhou ${pct(g[k][1] / Math.max(1, g[k][0]))}, fez ${g[k][2]} pontos (correndo de todos faria ${g[k][3]})`);
  }
}
// pedir: vantagem prevista de pedir, conferida no que aconteceu (pedidos e não pedidos reais)
{
  const ts = rows.filter(r => r.t === 't' && r.tabela);
  const prox = { 1: 3, 3: 6, 6: 9, 9: 12 };
  const van = r => r.v > 1 ? (r.f.PEDE6 - r.f.SEM6) * r.v : (r.f.PEDE - r.f.SEM) * r.v;
  const fx = [['truco, mão fraca (<50%)', r => r.v === 1 && r.x[1] < 0.5], ['truco, mão boa (50%+)', r => r.v === 1 && r.x[1] >= 0.5], ['6 ou mais, mão fraca', r => r.v > 1 && r.x[1] < 0.5], ['6 ou mais, mão boa', r => r.v > 1 && r.x[1] >= 0.5]];
  console.log('\nPEDIR, conferido no acontecido (pontos por mão):');
  for (const [nome, f] of fx) for (const [lado, g] of [['modelo pediria', r => van(r) > 0], ['modelo não pediria', r => van(r) <= 0]]) {
    const a = ts.filter(r => f(r) && g(r) && r.act === 'raise'), b = ts.filter(r => f(r) && g(r) && r.act !== 'raise');
    const md = z => z.length ? (z.reduce((s, r) => s + r.pts, 0) / z.length).toFixed(2) : '  - ';
    console.log(`   ${nome.padEnd(26)} ${lado.padEnd(19)} quando pediu: ${md(a).padStart(6)} (${String(a.length).padStart(4)})   quando não pediu: ${md(b).padStart(6)} (${String(b.length).padStart(5)})`);
  }
  const pediu = ts.filter(r => r.act === 'raise').length, pediria = ts.filter(r => van(r) > 0).length;
  console.log(`   momentos de decidir: ${ts.length} · a tabela pediu em ${pediu} · o modelo veria vantagem em ${pediria}`);
}

// ---------- 4. ajuste final com tudo e gravação ----------
const fim = {}; for (const nome in conj) fim[nome] = ajusta(nome, conj[nome]).map(v => +v.toFixed(4));
const erroDe = nome => { const rs = conj[nome]; return Math.sqrt(rs.reduce((s, r) => s + Math.pow(r.f[nome] - alvo[nome](r), 2), 0) / rs.length); };
const saida = { quando: new Date().toISOString(), mesas: nm, casos: { PAGAR: conj.PAGAR.length, CORRE: conj.CORRE.length, PAGO: conj.PAGO.length, SEM: conj.SEM.length }, nomes: M.NOMES_SIT, pesos: fim };
fs.mkdirSync(path.join(R, 'dados', 'derivados'), { recursive: true });
fs.writeFileSync(path.join(R, 'dados', 'derivados', 'modelo-pedidos.json'), JSON.stringify(saida, null, 1));
console.log('\npesos (o que puxa cada resposta para cima + ou para baixo -):');
for (const nome in fim) console.log('  ' + nome + ': ' + M.NOMES_SIT.map((n, i) => n + ' ' + fim[nome][i]).join(', '));
if (APLICAR) {
  const f = path.join(R, 'plataforma', 'mestre.js'); let s = fs.readFileSync(f, 'utf8');
  const bloco = '/*PEDIDOS*/' + JSON.stringify({ PAGAR: fim.PAGAR, PEDE6: fim.PEDE6, SEM6: fim.SEM6, _mesas: nm }) + '/*FIM-PEDIDOS*/';
  if (!/\/\*PEDIDOS\*\/[\s\S]*?\/\*FIM-PEDIDOS\*\//.test(s)) throw new Error('bloco PEDIDOS não encontrado em mestre.js');
  fs.writeFileSync(f, s.replace(/\/\*PEDIDOS\*\/[\s\S]*?\/\*FIM-PEDIDOS\*\//, bloco)); console.log('\nnúmeros gravados em plataforma/mestre.js');
}
