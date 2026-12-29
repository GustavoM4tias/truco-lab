/* Painel das mesas (Histórico via API): monta o retrato de uma mesa em andamento. Só lê, nunca muda a mesa.
 * Usado por api/mesas.js (site) e servidor.js (local). */
const Mesa = require('./mesa.js'), Z = require('./zap.js');
const quem = st => st.mv === Z.VERSAO ? Z.NOME : 'Mestre';
const JANELA = 3 * 60e3;    // sem lance há mais de 3 minutos = interrompida: sai do ao vivo (nas partidas terminadas a maior pausa foi de 28 s). Se voltar a jogar, volta a ser ao vivo
const RECENTE = 90e3;       // a que acabou de terminar ainda aparece por 90 segundos
const feitas = new Map();   // refazer a partida custa conta: a mesma mesa sem lance novo não é refeita
function retrato(st, chave) {
  const g = feitas.get(st.id);
  if (g && g.chave === chave) return g.foto;
  let f; try { if (!Mesa.conhecida(st.mv)) throw new Error('feita com a versão ' + st.mv + ' do Mestre, que saiu do ar'); f = Mesa.foto(Object.assign({}, st, { jogador: quem(st) })).foto; } catch (e) { f = { id: st.id, apelido: st.apelido, erro: String(e.message || e), historico: [], placar: { adversario: 0, jogador: 0 } }; }
  if (feitas.size > 200) feitas.clear();
  feitas.set(st.id, { chave, foto: f }); return f;
}
/* a mesa fala em ordens para quem segura as cartas ("Jogue o 3♣"); aqui quem lê está só assistindo */
const conta = t => t.replace(/^Jogue o (\S+) virado para baixo \(coberta\)$/, 'Mestre jogou $1 coberta').replace(/^Jogue a mão de onze/, 'Mestre decidiu jogar a mão de onze').replace(/^Jogue o /, 'Mestre jogou ')
  .replace(/^Peça (.+)! \(vale \d+\)$/, 'Mestre pediu $1').replace(/^Aceite — a mão vale/, 'Mestre aceitou — vale').replace(/^Corra do pedido$/, 'Mestre correu')
  .replace(/^Não jogue esta mão \(corra\)$/, 'Mestre não jogou a mão de onze').replace(/^Desista da mão$/, 'Mestre desistiu da mão');
/* i = { criada, atualizada (ms), parada (segundos sem lance), ver (id da mesa que está sendo acompanhada) } */
function viva(st, i) {
  const f = retrato(st, i.atualizada), h = f.historico || [], tudo = i.ver === st.id, agora = h.filter(x => x.mao === f.mao);
  return { id: st.id, apelido: st.apelido || null, versao: st.mv || 1, criada: i.criada, parada: Math.max(0, Math.round(i.parada)), placar: f.placar, mao: f.mao || 0, precisa: f.precisa, fim: !!f.fim, vencedor: f.vencedor || null,
    vira: f.vira || null, manilha: f.manilha || null, vale: f.vale || 1, tipo: f.tipo || null, pedido: f.pedido || null, vazas: f.vazas || [], cartas: f.cartasDoJogador || [], erro: f.erro || null,
    lances: (tudo ? h : agora.length ? agora.slice(-4) : h.slice(-1)).map(x => ({ mao: x.mao, quem: x.quem, tipo: x.tipo, texto: x.quem === 'jogador' ? conta(x.texto).replace(/^Mestre/, quem(st)) : x.texto })), completo: tudo };
}
module.exports = { viva, JANELA, RECENTE, VERSAO: Mesa.VERSAO, NO_AR: Mesa.NO_AR }; // NO_AR: as versões que recebem mesa nova (duas enquanto durar o sorteio)
