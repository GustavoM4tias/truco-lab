/* Lista as 3ªs vazas (ou vazas decisivas) em que o humano abriu, com o que o Mestre fez.
 * Uso: node ml/vaza3.js <arquivo.jsonl> */
const fs = require('fs'), E = require('../plataforma/engine.js');
const L = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse);
const S = c => { const k = E.cardFromId(c); return k; };
L.forEach((m, mi) => m.hands.forEach(h => {
  const mr = E.manilhaRank(E.cardFromId(h.vira)), st = c => E.strength(E.cardFromId(c), mr);
  const ev = h.events; let res = [], played = [[], []];
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.t === 'round') res.push(e.w);
    if (e.t === 'play') {
      played[e.p].push(e.c);
      // humano abriu uma vaza que decide a mão para os dois lados
      const dec = E.resolveResults(res.concat([0])).done && E.resolveResults(res.concat([1])).done;
      if (e.p === 0 && dec && played[0].length === played[1].length + 1) {
        const rest = h.start[1].filter(c => !played[1].includes(c));
        const seq = ev.slice(i + 1).filter(x => x.t !== 'round' && x.t !== 'match').map(x => x.t + (x.p != null ? x.p : '') + (x.c ? ':' + x.c : '') + (x.cov ? '(cob)' : '') + (x.level ? ':' + x.level : '')).join(' ');
        const beats = rest.filter(c => st(c) > st(e.c)).length, low = st(e.c) <= 2 && !e.cov;
        console.log(`${low ? 'BAIXA ' : '      '}P${mi + 1} m${h.no} ${h.scoreBefore.join('x')} vale${'?'} vira ${h.vira} vazas[${res}] | Você abriu ${e.c}${e.cov ? '(cob)' : ''} | Mestre tinha [${rest}] ganha? ${beats ? 'SIM' : 'não'} | depois: ${seq}`);
      }
    }
  }
}));
