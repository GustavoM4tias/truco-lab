/* Prova de um bot contra todos os perfis, no MOTOR REAL (mesmas regras da plataforma).
 * Uso: node ml/prova.js [pares=1500] [núcleos=6] [bot=mestre] [semente=prova-1]
 * Cada "par" são 2 partidas com as MESMAS cartas e os lugares trocados (tira a sorte da conta).
 * Adversários: grade 5x5 (agressividade x blefe), clone do Gustavo, e os 5 perfis antigos.
 * Saída: tabela no console + dados/treino-1/prova-<bot>.json (+ amostra de partidas em .jsonl).
 */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const E = require('../plataforma/engine.js');
const B = require('../plataforma/bots.js');
const M = require(process.env.MESTRE_CODIGO || '../plataforma/mestre.js'); // MESTRE_CODIGO: testar outra versão do código

const PF = require('./perfis.js');
const opponents = () => process.env.EXEMPLOS === 'so' ? PF.exemplos() : process.env.EXEMPLOS ? PF.opponents().concat(PF.exemplos()) : PF.opponents(); // EXEMPLOS=1 soma os estilos das mesas; EXEMPLOS=so roda só eles
function makeBot(spec, rng) { return spec.P ? B.createBotFromParams(spec.P, rng, spec.name) : B.createBot(spec.id, rng); }

function wilson(k, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}

if (isMainThread) {
  try { const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { } // cede a vez aos outros programas
  const pairs = parseInt(process.argv[2] || '1500', 10), cores = parseInt(process.argv[3] || '6', 10);
  const hero = process.argv[4] || 'mestre', seed = process.argv[5] || 'prova-1';
  const outDir = path.join(__dirname, '..', 'dados', 'treino-1');
  fs.mkdirSync(outDir, { recursive: true });
  const ops = opponents(), results = new Array(ops.length);
  const sample = fs.createWriteStream(path.join(outDir, `amostra-${hero}.jsonl`));
  let next = 0, alive = 0;
  const t0 = Date.now();
  const finish = () => {
    sample.end();
    let W = 0, N = 0, erros = 0, piorLo = 1, pior = '';
    console.log(`\n== ${hero} × ${ops.length} adversários · ${pairs * 2} partidas cada · semente ${seed} ==`);
    for (const r of results) {
      const [lo, hi] = wilson(r.wins, r.n);
      W += r.wins; N += r.n; erros += r.erros;
      if (lo < piorLo) { piorLo = lo; pior = r.name; }
      console.log(`${r.name.padEnd(18)} ${(100 * r.wins / r.n).toFixed(1).padStart(5)}%  [${(100 * lo).toFixed(1)}–${(100 * hi).toFixed(1)}]  pontos/mão ${(r.pts / r.hands).toFixed(3).padStart(6)}${lo <= 0.5 ? '   <-- não passou' : ''}`);
    }
    console.log(`\nGERAL ${(100 * W / N).toFixed(1)}% em ${N} partidas · pior caso: ${pior} (limite inferior ${(100 * piorLo).toFixed(1)}%) · erros de lógica: ${erros} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    fs.writeFileSync(path.join(outDir, `prova-${hero}.json`), JSON.stringify({ hero, seed, pairs, quando: new Date().toISOString(), tabela: M.tableSize(), geral: W / N, erros, results }, null, 1));
  };
  for (let i = 0; i < cores; i++) {
    const w = new Worker(__filename, { workerData: { pairs, hero, seed } });
    alive++;
    const give = () => { if (next < ops.length) w.postMessage({ i: next, spec: ops[next++] }); else w.postMessage(null); };
    w.on('message', m => { results[m.i] = m.r; for (const l of m.recs) sample.write(l + '\n'); give(); });
    w.on('error', e => { console.error(e); process.exitCode = 1; });
    w.on('exit', () => { if (--alive === 0) finish(); });
    give();
  }
} else {
  const { pairs, hero, seed } = workerData, MEMO = !!process.env.MESTRE_MEMORIA && hero === 'mestre';
  function play(spec, s, heroSeat) {
    const rh = E.rngFrom(E.sha256(s + ':hero')), ro = E.rngFrom(E.sha256(s + ':opp'));
    const hb = B.createBot(hero, rh), ob = makeBot(spec, ro);
    const names = heroSeat === 0 ? [hb.name, spec.name] : [spec.name, hb.name];
    const meta = [{ type: 'bot', id: hero }, { type: 'bot', id: spec.id || spec.name }];
    const g = new E.Game({ names, seed: s, players: heroSeat === 0 ? meta : meta.reverse() }).start();
    let guard = 0, erros = 0;
    while (!g.over && guard++ < 5000) {
      if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
      const p = g.h.turn, v = g.viewFor(p);
      let a = (p === heroSeat ? hb : ob).decide(v);
      if (!g.isLegal(p, a)) a = g.legal(p)[0];
      if (p === heroSeat && (v.phase === 'turn' || v.phase === 'response')) {
        const c = M.certainty(v);
        if (c.win && (a.type === 'run' || a.type === 'fold' || (a.type !== 'raise' && v.legal.some(x => x.type === 'raise')))) erros++;
        if (c.lose && v.phase === 'response' && a.type !== 'run' && v.score[1 - p] + v.value < v.target) erros++;
      }
      g.act(p, a);
    }
    return { g, erros };
  }
  parentPort.on('message', job => {
    if (!job) return process.exit(0);
    const r = { name: job.spec.name, n: 0, wins: 0, pts: 0, hands: 0, erros: 0 }, recs = [];
    let perfil = null; // MESTRE_MEMORIA=1: o herói leva de uma partida para a outra o que observou deste adversário
    for (let k = 0; k < pairs; k++) {
      for (const seat of [0, 1]) {
        if (MEMO) M.setPrior(perfil);
        const { g, erros } = play(job.spec, `${seed}:${job.i}:${k}`, seat);
        if (MEMO && M.ultimaMem()) perfil = M.juntar(perfil, M.contadores(M.ultimaMem()), 0.9);
        r.n++; r.erros += erros; r.hands += g.record.hands.length;
        if (g.matchWinner === seat) r.wins++;
        r.pts += g.score[seat] - g.score[1 - seat];
        if (k < 25) { g.record.kind = 'selfplay'; g.record.id = 'pv-' + hero + '-' + job.i + '-' + k + '-' + seat; recs.push(JSON.stringify(g.record)); }
      }
    }
    parentPort.postMessage({ i: job.i, r, recs });
  });
}
