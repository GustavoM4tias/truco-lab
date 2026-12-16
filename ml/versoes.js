/* Comparativo das versões do Mestre ao longo do projeto: cada versão (commit da plataforma) joga a MESMA prova
 * (mesmas cartas, mesmos 32 adversários) e depois enfrenta a versão atual em duelo direto, com cartas espelhadas.
 * Uso: node ml/versoes.js [pares-prova=1500] [núcleos=3] [pares-duelo=3000] */
const { execSync, execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const PL = path.join(__dirname, '..', 'plataforma'), OUT = path.join(__dirname, '..', 'dados', 'versoes');
const E = require('../plataforma/engine.js');
const VERS = [
  ['742f934', '13h18', 'Primeiro Mestre (só a tabela + leitura básica)'],
  ['b2fadcc', '14h46', '+ sem jogadas dominadas, risco pelo placar'],
  ['95fcb74', '17h31', '+ teto de blefe, ganhar a 1ª vaza'],
  ['d9c2b98', '18h44', '+ carta decisiva na mesa (Taketa)'],
  ['767ca9c', '19h42', '+ blefe com carta baixa na mesa, pagar em frequência mista'],
  ['ATUAL', 'agora', '+ condições juntas no blefe, memória das cartas']
];
const pares = process.argv[2] || '1500', nuc = process.argv[3] || '3', dPares = parseInt(process.argv[4] || '3000', 10);
fs.mkdirSync(OUT, { recursive: true });
const arq = v => v === 'ATUAL' ? { cod: path.join(PL, 'mestre.js'), tab: path.join(PL, 'mestre-tabela.js') }
  : { cod: path.join(PL, `_cmp-${v}.js`), tab: path.join(OUT, `tabela-${v}.js`) };
for (const [v] of VERS) if (v !== 'ATUAL') {
  const a = arq(v);
  fs.writeFileSync(a.cod, execSync(`git show ${v}:mestre.js`, { cwd: PL, maxBuffer: 1e8 }));
  fs.writeFileSync(a.tab, execSync(`git show ${v}:mestre-tabela.js`, { cwd: PL, maxBuffer: 1e8 }));
}
function carregar(v) {
  const a = arq(v);
  process.env.MESTRE_TABELA = a.tab;
  delete require.cache[require.resolve(a.cod)];
  const m = require(a.cod); m.tableSize();
  return m;
}
function duelo(MA, MB, n) {
  let w = 0, t = 0;
  for (let k = 0; k < n; k++) for (const seat of [0, 1]) {
    const s = 'versoes:' + k, rA = E.rngFrom(E.sha256(s + 'a')), rB = E.rngFrom(E.sha256(s + 'b'));
    const mA = MA.newMem ? MA.newMem() : null, mB = MB.newMem ? MB.newMem() : null;
    const g = new E.Game({ seed: s }).start();
    let guard = 0;
    while (!g.over && guard++ < 5000) {
      if (g.h.phase === 'handover') { g.act(0, { type: 'next' }); continue; }
      const p = g.h.turn, v = g.viewFor(p);
      let a = p === seat ? MA.decide(v, rA, mA) : MB.decide(v, rB, mB);
      if (!g.isLegal(p, a)) a = g.legal(p)[0];
      g.act(p, a);
    }
    t++; if (g.matchWinner === seat) w++;
  }
  const p = w / t, m = 1.96 * Math.sqrt(p * (1 - p) / t);
  return { p, lo: p - m, hi: p + m, n: t };
}
const res = [];
const atual = carregar('ATUAL');
for (const [v, hora, desc] of VERS) {
  const a = arq(v);
  const out = execFileSync('node', [path.join(__dirname, 'prova.js'), pares, nuc, 'mestre', 'versoes-1'], { env: Object.assign({}, process.env, { MESTRE_CODIGO: a.cod, MESTRE_TABELA: a.tab }), maxBuffer: 1e8 }).toString();
  const pega = re => { const m = out.match(re); return m ? parseFloat(m[1]) : null; };
  const r = { v, hora, desc, geral: pega(/GERAL ([\d.]+)%/), pior: pega(/limite inferior ([\d.]+)%/), clone: pega(/clone do Gustavo\s+([\d.]+)%/), cloneD: pega(/clone \+ desistências\s+([\d.]+)%/),
    estrategista: pega(/estrategista\s+([\d.]+)%/), certinho: pega(/certinho\s+([\d.]+)%/), blefador: pega(/blefador\s+([\d.]+)%/), erros: pega(/erros de lógica: (\d+)/) };
  if (v !== 'ATUAL') { const d = duelo(atual, carregar(v), dPares); r.duelo = +(100 * d.p).toFixed(1); r.dueloLo = +(100 * d.lo).toFixed(1); r.dueloHi = +(100 * d.hi).toFixed(1); }
  res.push(r);
  console.log(JSON.stringify(r));
}
fs.writeFileSync(path.join(OUT, 'comparativo.json'), JSON.stringify({ quando: new Date().toISOString(), pares: +pares, dPares, res }, null, 1));
for (const [v] of VERS) if (v !== 'ATUAL') fs.unlinkSync(arq(v).cod);
