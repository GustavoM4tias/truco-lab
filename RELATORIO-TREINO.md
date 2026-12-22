# Relatório da bateria de treino 1 (15/12/2026)

Resultado: o bot **Mestre** está na plataforma (primeiro da lista) e passou nos três critérios do plano.

## 1. Resultado da prova final

99.000 partidas no motor real, cartas espelhadas (cada sorteio jogado duas vezes, com os lugares trocados).
Fonte: `node ml/prova.js 1500 7 mestre final-3` → `dados/treino-3/prova-final.json`.

| Adversário | Vitórias do Mestre | Intervalo de 95% |
|---|---|---|
| Geral (32 adversários) | **66,8%** | — |
| Clone do Gustavo | 66,5% | 64,8–68,2 |
| Clone do Gustavo que também desiste de mão fraca | 67,9% | 66,2–69,5 |
| Estrategista | 63,8% | 62,1–65,5 |
| Certinho | 64,9% | 63,2–66,6 |
| Blefador | 67,0% | 65,3–68,6 |
| Maluco | 70,8% | 69,2–72,4 |
| Medroso | 69,6% | 67,9–71,2 |
| Pior caso da grade 5×5 (A3·B1) | 63,7% | 62,0–65,4 |

Critérios fixados antes de rodar:
1. Zero erros de lógica: **passou** (0 em 99.000 partidas).
2. Ganhar de cada perfil com limite inferior acima de 50%: **passou** (o pior é 62,0%).
3. Ganhar do clone do Gustavo em 55% ou mais: **passou** (66,5%).

## 2. Como ler esses números

- O clone copia as suas **taxas** (quanto pede, corre, blefa), não o seu raciocínio. Contra você de verdade o número pode ser outro. Só partidas reais medem isso.
- Para confirmar que o Mestre ganha de você, 10 partidas não bastam: com 65% de chance por partida, ele ainda perde 4 ou mais em 10 com frequência. São necessárias 50 ou mais.
- A grade de perfis usa a mesma família de regras dos bots antigos. Um humano pode jogar de um jeito que nenhum deles representa.
- O truco tem sorte. Nenhum bot honesto (que não vê as suas cartas) chega perto de 90% contra um jogador razoável.

## 3. O que foi feito

| Etapa | O que rodou | Resultado |
|---|---|---|
| Treino 1 | 154,6 milhões de mãos, 15 min, 6 núcleos | 59,2% no geral; Certinho não passava |
| Leitura do adversário | Inclinar a estratégia conforme o adversário corre ou pede | Blefar mais **piorou** (até −4 pontos); "respeitar quem pede pouco" ajudou ~0,5 ponto e ficou |
| Treino 2 | Metade das mãos contra a população de perfis | **Descartado**: a tabela parou de mudar aos 5 min |
| Defeito achado | O gerador de números aleatórios do treino entrava em ciclo | Trocado pelo mesmo gerador do motor (sfc32) |
| Treino 3 | 184,9 milhões de mãos, 14 min, 7 núcleos, gerador corrigido | Vence a tabela do treino 1 em 57,5% dos duelos diretos; 67,6% no geral |

Total: cerca de 350 milhões de mãos de treino e 300 mil partidas de prova. Disco usado: cerca de 16 MB em `dados/`.

## 4. Como o Mestre decide

1. **Certezas.** Se dá para provar que ganha, pede (ou joga a menor carta que resolve). Se dá para provar que perde, não paga.
2. **Placar.** Não corre quando correr já entrega a partida; pede quando perder a mão já entregaria; mão de onze pela conta da partida.
3. **Tabela aprendida.** 67.271 situações, cada uma com a frequência de cada ação. Aprendida por CFR (minimização de arrependimento) em self-play.
4. **Leitura do adversário.** Se o adversário quase não pede, o Mestre respeita mais os pedidos dele; se pede toda hora, paga mais.

O Mestre só vê as próprias cartas, a vira e a mesa. As duas mãos foram usadas apenas no treino.

## 5. O que as suas 10 partidas mostram ao lado do Mestre

Fonte: `node ml/comparar.js`. De 316 decisões suas, 73 (23%) são jogadas que o Mestre faria em menos de 5% das vezes. Isso inclui cliques errados; não é uma lista de erros.

| Tipo de decisão | Quantas | O Mestre faria igual (média) |
|---|---|---|
| Correr de um pedido | 23 | 85% |
| Abrir a 3ª vaza | 19 | 86% |
| Responder na 2ª vaza | 31 | 67% |
| Responder na 1ª vaza | 57 | 68% |
| Aceitar um pedido | 14 | 60% |
| Pedir truco ou aumento | 33 | 53% |
| Abrir a 1ª vaza | 62 | 51% |
| Correr da mão na própria vez | 17 | 0% |

Três diferenças grandes:
- **Correr da mão sem pedido:** você fez 17 vezes e entregou 21 pontos. O Mestre nunca faz: jogar até o fim nunca custa mais que correr, e o adversário pode errar.
- **Abrir a 1ª vaza:** você abre com a maior em 82% das vezes. O Mestre muitas vezes abre com carta baixa ou média e guarda a manilha, para o adversário pedir truco em cima.
- **Mão forte na resposta:** com 3♦ A♣ 7♠ contra um 2 na mesa (vira 6, então o 7♠ é manilha), você só jogou; o Mestre pede truco em 96% das vezes.

## 6. Limites e próximos passos

- A tabela esquece as cartas já jogadas em vazas anteriores (só a camada de certezas usa essa informação).
- O treino maximiza pontos por mão, não a chance de ganhar a partida. Perto do fim do placar isso é corrigido por regras, não aprendido.
- Treinar contra a população de perfis (o treino 2) ainda não foi feito de forma válida. É o candidato a próxima bateria, junto com um treino mais longo.
- Falta medir o Mestre contra você: jogue uma série (sugestão: 20 partidas) e eu comparo com a previsão do clone.

## 7. Como repetir

```
node ml/cfr.js 14 7 dados/treino-3      # treino (minutos, núcleos, pasta)
node ml/prova.js 1500 7 mestre final-3  # prova contra os 33 adversários
node ml/duelo.js tabelaA.js tabelaB.js  # duelo direto entre duas tabelas
node ml/comparar.js                     # suas decisões vistas pela tabela
node ml/diagnostico.js                  # seu perfil e erros prováveis
```

O treino usa sorteio do sistema, então duas execuções não dão a mesma tabela byte a byte; a prova é reproduzível pela semente.

---

# Bateria 2 (15/12/2026, tarde): correções a partir das partidas reais

Origem: 5 partidas do Gustavo contra o Mestre (ele ganhou 3, perdeu 2; 52 × 47 pontos; 59 mãos) e 10 prints de jogadas estranhas.
Ferramenta: `node ml/auditoria.js` refaz cada decisão do Mestre e marca as suspeitas.

## Defeitos confirmados e o que mudou

| Defeito | Quantas vezes em 174 decisões | Causa | Correção |
|---|---|---|---|
| Correr de um pedido com a carta forte já na mesa (ex.: manilha, 91% de chance) | 5 | A tabela mandava 50% aceitar / 50% correr: é o equilíbrio teórico contra quem blefa na proporção exata | Conta de aposta: chance da carta ganhar × estimativa de quanto o adversário blefa (sobe quando ele é pego blefando) |
| Perder a vaza com carta alta tendo uma menor | 9 | Situações raras com poucas visitas no treino: frequências com ruído | Jogada proibida no treino e no bot |
| Abrir vaza com carta coberta | 3 | Mesma causa | Coberta só para descartar carta que já perde |
| Placar ignorado nas apostas | — | O treino conta pontos por mão, não chance de ganhar a partida | Tabela de chance de partida por placar (`ml/equidade.js`) pesa aceitar, pedir, blefar e a mão de onze |

## Risco pelo placar: exemplos

Chance mínima de ganhar a mão para valer a pena pagar um truco (na conta de pontos seria sempre 33%):

| Placar (meu × dele) | Chance mínima |
|---|---|
| 0×0 | 34% |
| 6×6 | 35% |
| 9×9 | 43% |
| 10×5 | 38% |
| 5×10 | 23% |

Mão de onze: o Mestre agora joga com cerca de 48% ou mais de chance (antes 45%) quando o adversário tem até 6 pontos, e com 64% quando o adversário tem 9.

## Resultado

Prova: 64.000 partidas, cartas espelhadas, semente `final-5` (`dados/treino-4/prova-final-v2-corrigido.json`).

| Versão | Geral contra os 32 perfis |
|---|---|
| Bateria 1 (manhã) | 66,8% |
| Com as correções, sem o risco pelo placar | 69,6% |
| Com as correções e o risco pelo placar | **70,6%** |

Pior caso: grade A3·B3, limite inferior 66,0%. Clone do Gustavo: 69,7%. Erros de lógica: 0.

O treino 4 (295 milhões de mãos, já sem as jogadas dominadas) empatou com a tabela anterior no duelo direto (50,2%) e ficou 1 ponto abaixo na prova (69,6%). A tabela em uso continua sendo a do treino 3. O ganho desta bateria veio das regras de decisão, não de mais treino.

## O que não foi mexido

- Frequência de blefe do Mestre com a mão já perdida (a tabela chega a 88% em algumas situações). O risco pelo placar já reduz o blefe perto do fim da partida; no começo ele continua blefando como antes.
- A memória do Mestre sobre o adversário vale só dentro de uma partida.

## Ajuste 3 (15/12/2026, sem treino) — após 11 partidas reais contra o Mestre

Placar real até aqui: Gustavo 7 × 4 Mestre. Vazamento medido: blefe com a mão já perdida e a carta do
adversário à mostra (5 blefes pagos = −15 pontos em 5 partidas; um deles valendo 9).

- **Teto de blefe com mão perdida** (`bc`, `bk`): a chance de blefar passa a ser limitada pela proporção de
  cartas que realmente ganhariam da carta dele na mesa e pelo tamanho da aposta; cai mais contra quem paga.
- **Ganhar a primeira vaza** (`fv`): podendo ganhar a 1ª e com o resto da mão abaixo de Q, não entrega.

Prova (96.000 partidas, mesma semente): geral 70,5% → 70,9%; clone do Gustavo 71,1% → 73,0%;
clone + desistências 70,5% → 71,9%; pior limite inferior 65,5% → 66,0%; 0 erros de lógica.

## Ajuste 4 (15/12/2026) — partidas do Taketa no site (3 partidas, Mestre 2 × 1)

Taketa pediu truco em quase toda mão e o Mestre correu de 16 pedidos. Dois eram blefe puro em que o Mestre
tinha um 3 na mesa depois de empatar a 1ª vaza (a vaza decidia a mão) e correu mesmo assim.
- **Carta decisiva na mesa** (`dv`): a conta exata de "ele ganha da minha carta?" + chance de blefe, que só valia na 3ª vaza,
  passa a valer sempre que a vaza em andamento decide a mão. Prova: 71,0% → 71,3%, 0 erros de lógica.

## Bateria 6 e ajustes 5–8 (15/12/2026, noite) — após 6 partidas novas do Gustavo (Mestre 4 × 2)

**Treino 6:** 90 min, 6 núcleos, 1,72 bilhão de mãos (9× o treino 3). Duelo contra a tabela atual: 50,1%.
Prova (96 mil partidas): atual 71,9% · nova 71,6% · combinada 71,8%. Empate: **a tabela do treino 3 continua instalada**.
Conclusão firme: mais treino bruto do mesmo desenho não rende. O ganho vem das regras por cima da tabela.

**Ajustes (todos em `plataforma/mestre.js`, constantes `TILT`):**
- `bf` — piso de blefe com mão perdida quando a carta do adversário na mesa é baixa (pedido do Gustavo). 71,2% → 71,5%.
- `pm`, `pl`, `pg` — pagar pedidos na vaza decisiva em frequência mista (em torno de 2V/(L+V)), mais com carta forte na mesa,
  e aprendendo com quantos dos pedidos pagos eram blefe. Motivo: Gustavo blefou em 5 de 12 pedidos e o Mestre correu de todos.
  Custa ~0,1 contra bots; contra quem blefa 40% rende ~0,5 ponto por pedido.
- `bl`, `bs`, `bmax` — o blefe de mão perdida pesa junto: carta dele na mesa, aposta, placar dos dois lados, leitura geral
  e se esse blefe já colou ou foi pago na partida; teto de 90%. Corrigido defeito antigo (com teto < 100% e tabela só com
  "pedir", ele nunca pedia). 71,3% → 71,5%.
- `mc` — **memória das cartas**: antes de consultar a tabela, cada carta é "promovida" à força que teria num baralho cheio
  com o mesmo número de cartas acima dela (as que já saíram não contam). 71,0% → 71,6% geral; clone 71,4% → 72,6%.

Prova final (96 mil partidas, semente aj-9): **71,9%**, pior limite inferior 68,0%, 0 erros de lógica.

## Comparativo das versões (15/12/2026, 21h) — `node ml/versoes.js`

Mesma prova (96 mil partidas, semente versoes-1) para as seis versões que foram ao ar no dia:
13h18 66,7% → 14h46 70,6% → 17h31 71,0% → 18h44 71,1% → 19h42 71,2% → atual 71,7% (pior caso 62,4% → 67,2%; 0 erros).
Duelo direto da atual contra cada antiga: 50,2% a 50,7% (empate). O ganho é em aproveitar adversários imperfeitos,
não em força "espelhada". Detalhe em `dados/versoes/comparativo.json`.
Treino 7 (20 min, 342 mi de mãos): duelo 49,9%, prova 71,1% contra 71,7% da atual. Tabela do treino 3 mantida.

## Estudo 16/12/2026 — sorte, pedidos e memória entre partidas (após 11 partidas novas: Mestre 7 × 4)

**Medição de sorte (`node ml/sorte.js`).** Para cada mão, quem levaria com as cartas abertas e os dois jogando perfeito.
Compara "% de mãos boas" com "% dos pontos feitos"; a diferença é o que veio de decisão.
Gustavo, 28 partidas: mãos boas 49%, pontos 50%. Ou seja, contra ele o Mestre está em empate técnico.
Blocos de 6 partidas: +1, +4, 0, −6, +7 (o bloco 0×6 teve só 43% de mãos boas; o 4×0 teve 56%).

**Pedidos do Mestre (`node ml/pedidos.js`).** Nas 11 partidas da versão atual: pedir com mão fraca rendeu +0,36 ponto
por pedido (ele correu de 63%); no histórico todo era −0,18. Exceção: mão fraca com o Mestre 3+ pontos na frente
(12 casos no total, ele correu de 25%, −1,2 por pedido). Regra testada para cortar esses blefes (`fa`): 72,3% → 72,1%
na prova, dentro do ruído. Ficou desligada (`fa: 1`); a leitura por jogador (`ma`) cobre o caso quando há dados.

**Memória entre partidas (`mp`, `ma`).** O que o Mestre observou de cada apelido (10 contadores: quanto corre e paga,
quanto pede, blefes pegos; nunca cartas não mostradas) fica na tabela `perfis` do banco e entra como ponto de partida
da partida seguinte, com peso limitado a 16 observações e esquecimento de 10% por partida. Apelido novo começa da
média de todos os jogadores, com peso menor. Prova com memória (`MESTRE_MEMORIA=1`): 71,7% → 72,2% (mp 8: 72,1%;
mp 30: 72,3%). O perfil é refeito no servidor a cada partida gravada; `node ml/memoria.js` refaz tudo do zero.
Limite: a prova usa bots de estilo fixo; gente muda de estilo, então o ganho real tende a ser menor.

## Apoio a deficientes visuais (16/12/2026) — em desenvolvimento
- **Leitura e narração** é uma opção de ligar ou não, na tela inicial do Jogar (fica guardada no aparelho). Ligada: o site narra vira, manilha, cartas, lances e placar; teclas 1 2 3 jogam a carta (1 = a mais forte), T truco, A aceita, C corre, B coberta, R repete, P placar, H ajuda. Dá para usar a voz do site ou o leitor de tela da pessoa.
- Conferido no navegador: liga, narra a mão, joga carta e pede truco pelo teclado, sem erro. Ainda não testado com áudio de verdade nem com TalkBack, VoiceOver ou NVDA.
- A API (`/api/mesa`) continua igual; documentação em `plataforma/API.md`.

## Memória entre partidas vira opção (16/12/2026)
- Dúvida do Gustavo: com a memória ligada, o resultado contra ele mede "o Mestre que já o conhece", não o Mestre contra um adversário novo, que é o objetivo do estudo.
- Na tela inicial do Jogar há a caixa "O Mestre lembra das minhas partidas anteriores". **Desligada por padrão.** A leitura durante a própria partida continua sempre ligada.
- Cada partida grava o campo `memoria`: `desligada`, `apelido` (usou o perfil do apelido), `geral` (perfil médio, jogador novo) ou `nenhuma` (ligada, mas sem perfil disponível). Partidas anteriores a esta data não têm o campo; de 15/12 à noite até aqui a memória estava ligada.
- Comparação a fazer: ~20 partidas de cada jeito no mesmo apelido.
- API da mesa: o lado da plataforma passou a se chamar `jogador` nos dados (antes `mestre`); segue sem memória entre partidas.
- API da mesa e aba Mesa: retirados `desfazer` e `revelar`. Regra dada pelo Gustavo: partida iniciada não volta (sem margem para erro do dealer) e carta do adversário que não foi jogada nunca é conhecida.

## Estudo das mesas da API (17/12/2026)

**Dados.** 58 mesas no banco, 45 delas com apelido de adversário real ("Adversário", "Adversário-teste-1/2"): 117 mãos completas, 8 partidas terminadas (Mestre 5 × 3). As 13 mesas "Teste" são a mesma mão repetida por script e ficaram fora da conta. Ferramentas novas: `ml/mesas.js` (baixa e lista cada mão) e `ml/mesa-audit.js` (olha cada decisão de aposta do Mestre e mostra o que a versão atual faria no lugar).

**O que apareceu.**
1. *Corre de quem pede truco toda hora.* Contra um adversário que pediu em 5 de 6 mãos, o Mestre correu segurando o 3 na última vaza (só manilha ganhava dele, 88% de chance). A leitura "ele pede muito" existia, mas demorava demais para fazer efeito.
2. *Paga sem chance.* Em situações raras a tabela manda pagar com carta que não ganha de nada (pagou truco na 3ª vaza com um 4; pagou com zap + 4 para blefar seis depois). É ruído da tabela em pontos pouco visitados no treino.
3. *Aumenta em cima do pedido do adversário com a mão morta.* Pediu seis depois do truco dele sem ter como ganhar; levou nove e correu (−6). Quem pediu quase nunca corre do próprio pedido.
4. Blefes de mão perdida com a carta dele à mostra: 7 vezes, 4 colaram e 3 foram pagos. No saldo de pontos dá lucro pequeno; ficou como está.
5. A mão de 12 pontos perdida (A A 3 contra 3 + manilha) foi azar: o Mestre tinha 93% de chance.

**Mudanças no Mestre** (`plataforma/mestre.js`, constantes `TILT`):
- `k5` 1,6 → 4 e `w2` 6 → 3: reage mais cedo e mais forte a quem pede muito (paga mais).
- `sf` 0,5: não paga pedido quando a chance, mesmo contra cartas ao acaso, é menos da metade do mínimo que a conta pede.
- `xb` 0,25: corta em 75% o aumento em cima do pedido do adversário quando a chance de ganhar é menor que 15%.

**Medição** (mesmas cartas antes e depois, lugares trocados):

| Prova | Antes | Depois |
|---|---|---|
| 32 perfis, semente estudo-17, 51 200 partidas | 71,6% | 72,2% |
| 37 adversários (32 + 5 estilos das mesas), semente confirma-b, 111 000 partidas | 72,4% | 73,0% |
| 37 adversários com memória entre partidas, 59 200 partidas | 73,2% | 73,7% |
| Só os 5 estilos das mesas, 25 000 partidas | 76,0% | 77,9% |

Os 5 estilos novos estão em `ml/perfis.js` (`exemplos()`): trucador, truca tudo, pagador, devolve, só valor. Entram na prova com `EXEMPLOS=1` (ou `EXEMPLOS=so` para rodar só eles).

**Limites.** 117 mãos é pouco: as falhas 1 a 3 foram vistas em poucos lances e confirmadas contra bots, não contra gente. O adversário das mesas não tem as cartas não jogadas registradas, então não dá para medir sorte nem blefe dele.

**Mesas antigas.** A mesa é refeita do zero a cada chamada, então mudar o Mestre quebraria mesas em andamento (5 das 58 quebrariam). Mesas criadas antes desta data são refeitas com os valores antigos (`ANTES` em `mestre.js`); as novas levam `mv: 2`.

## Segunda rodada com as mesas da API (17/12/2026, tarde)

**Dados.** 119 mesas no banco; fora as 17 de roteiro ("Teste"), são 393 mãos normais contra gente (33 partidas terminadas, Mestre 20 × 13). Contra os 19 apelidos com nome: 11 vitórias em 20.

**Estilo medido** (`node ml/estilo.js dados/partidas-mesa.jsonl --junto`), comparado com os simulados da prova:

| | Gente (393 mãos) | Simulados da grade |
|---|---|---|
| Adversário pede truco primeiro | 33% das mãos | 18% a 66% |
| Mestre corre do pedido | 60% | 48% a 72% |
| Pedido pago: adversário ganha | 50% | 31% a 69% |
| Adversário corre do pedido do Mestre | 59% | 66% a 90% |
| Adversário devolve (seis) | 10% | 1% a 17% |

A diferença grande: gente paga o truco do Mestre o dobro das vezes.

**Calibração** (`dados/derivados/mesa-decisoes.json`, gravado por `ml/mesa-audit.js`). Chance = contra cartas ao acaso.
- Mestre pagou truco com chance abaixo de 50%: 14 vezes, perdeu 13. Entre 50% e 60%: ganhou 3 de 7. Acima de 60%: ganhou 22 de 31. O truco de gente é quase sempre de verdade.
- Pedidos do Mestre com mão forte ou ganha (91): adversário correu em 61, pagou em 30 e perdeu 27. Com mão fraca (28): correu em 16, pagou e ganhou em 12. Saldo perto de zero, igual a não blefar.

**Mudança adotada** (`TILT` em `plataforma/mestre.js`):
- `sp` 1,8: contra quem não pede truco toda hora, só paga se a chance for pelo menos 1,8 vez a mínima da conta (perto de 60% num truco comum). Quem pede toda hora (`q > qHi`) continua sendo pago como antes.
- `qHi` 1,25 → 1,4.

**Testado e descartado:** pedir mais com mão muito forte (`vr`: 73,0 → 72,4 / 72,0) e pedir mais contra quem paga bastante (`fT` 0,7: 72,6); blefar menos com a mão perdida (`bc` 0,6: −0,5). O código dessas tentativas foi retirado.

**Medição** (40 adversários: 32 perfis + 5 estilos + 3 "reais"; 64 000 partidas; mesmas cartas antes e depois):

| Prova | Antes | Depois |
|---|---|---|
| semente base-18 | 73,0% | 75,0% |
| semente confirma-18 | 72,8% | 74,8% |
| confirma-18 com memória entre partidas | 73,5% | 75,4% |
| só os 3 "reais" (confirma-18) | 70,9% | 73,4% |

Pior adversário depois: 72,2% (antes 69,6%). Erros de lógica: 0.

**Adversários novos na prova** (`reais()` em `ml/perfis.js`, entram com `EXEMPLOS=1`): real médio, real firme, real solto, com as taxas acima. `EXEMPLOS=antes` roda sem eles (os 37 da rodada anterior).

**Limites.** O ganho foi medido contra simulados; contra gente só as próximas partidas dizem. A regra `sp` pode ser explorada por quem blefa pouco mas na hora certa; a leitura de frequência (`q`) é a única defesa hoje.

**Mesas antigas.** `ANTES` agora é por versão (`mv` 1, 2; atual 3). As 119 mesas guardadas refazem sem erro; 18 quebrariam sem a proteção.

## Terceira rodada: a 1ª vaza (17/12/2026, fim da tarde)

**Caso real** (mesa 2a5a448f67, 11 × 11, mão de ferro): vira Q♦, Mestre com J♦ (manilha) A♦ Q♠, adversário abriu com 2♠. A tabela mandou jogar a Q♠ e guardar a manilha. Conta exata das cartas: ganhar a 1ª com a manilha dá 80,7% de chance na mão, entregar dá 75,8%. Quem ganha a 1ª leva o desempate.

**Mudança** (`v1` 0,02 em `TILT`, função `vaza1` em `plataforma/mestre.js`): na 1ª vaza, respondendo a uma carta aberta, o Mestre calcula a chance de ganhar a mão com cada carta sua, contra todas as duplas de cartas que o adversário ainda pode ter, e tira do sorteio a jogada que fica mais de 2 pontos abaixo da melhor. A conta olha só as cartas (não a aposta).

**Medição** (40 adversários, semente base-18, 64 000 partidas): 74,98% → 75,33%. Margens 0,05 e 0,10 deram 75,26% e 75,17%. Erros de lógica: 0.

**Mesas antigas:** versão do Mestre agora 4 (`ANTES[3] = { v1: 0 }`). As 124 mesas guardadas refazem sem erro; 22 quebrariam sem a proteção.

**Aperto da regra (17/12/2026, noite).** Nas mãos sem aposta (mão de onze e mão de ferro) não existe motivo para armadilha: `v0` 1 faz o Mestre jogar só a carta de maior chance na 1ª vaza. Prova: 75,3% (igual). Margem zero também nas mãos com aposta foi medida: 75,2%, sem ganho; ficou a margem de 2 pontos (`v1` 0,02), que só deixa escolher entre jogadas praticamente empatadas. Versão do Mestre: 5.

## Quarta rodada: bateria da versão 5 (17/12/2026, noite)

**Dados.** 146 mesas; 566 mãos normais contra gente; 47 partidas terminadas, Mestre 27 × 20. Por versão do Mestre: v1 5 de 8, v2 15 de 25, v3 2 de 4, v5 5 de 10 (107 × 101 em pontos). Dez partidas não separam piora de variação.

**Calibração acumulada** (chance contra cartas ao acaso):
- Pagar truco: abaixo de 40%, 1 vitória em 9; 40–50%, 0 em 6; 50–60%, 4 em 8; 60–75%, 7 em 10; 75% ou mais, 22 em 33.
- Pedido do Mestre com mão fraca que ainda pode ganhar (chance < 50%): 45 pedidos, adversário correu de 24, pagou 21 e o Mestre ganhou 1. Sai pior do que não pedir. Com a mão já perdida (14): correu de 8; sai melhor do que perder 1 sempre.
- Mão de onze jogada com 50–70%: 5 vitórias em 10; com 70% ou mais: 11 em 14.

**Mudança adotada:** `fB` 0,7. Contra quem corre de menos de 70% dos pedidos, o Mestre pede menos com mão fraca que ainda pode ganhar (fator (f/0,7)²). Na prova: 75,01% → 74,99% (neutro); a razão é o dado real acima.

**Testado e não adotado:**
- `sp` 1,5 (pagar a partir de 50%, como os 4 em 8 sugerem): 75,01% → 74,64%. Fica 1,8; rever com mais mãos nessa faixa.
- "Sempre ganhar a 1ª vaza quando dá" (`fv` 99): 73,3% contra 75,0–75,3% da conta exata, em duas sementes. Sem regra de 1ª vaza: 74,5%.

**Caso conferido:** 4 × 1 contra jpmolesto, vira 2♠, Mestre com Q♥ 6♣ 3♦ (manilha), adversário abriu K♣ e o Mestre jogou o 6♣. Conta exata: 61% entregando, 57% ganhando com a manilha.

Versão do Mestre: 6. As 146 mesas guardadas refazem sem erro (34 quebrariam sem a proteção).

## Quinta rodada: mão de onze (17/12/2026, noite)

Pedido do Gustavo: o Mestre joga a mão de onze com mão fraca demais. Dados reais: 47 decisões; jogou 24 (16 vitórias). Com chance estimada de 50–70%: 5 vitórias em 10; com 70% ou mais: 11 em 14. Correu 23 vezes (todas com menos de 50%).

**Mudança:** `om` 0,06: só joga a mão de onze se a chance passar o mínimo da conta do placar em 6 pontos (na prática, de ~49% para ~55%). Prova (semente noite-2, 64 000 partidas): sem folga 75,06%; 0,05 → 75,07%; 0,10 → 74,90%; 0,15 → 74,67%. Folga maior custa vitórias contra os simulados; ficou no ponto em que ainda é de graça.

Versão do Mestre: 7. As 146 mesas guardadas refazem sem erro.

## Sexta rodada: 2ª vaza (17/12/2026, noite)

**Caso apontado pelo Gustavo:** 3 × 3, vira 2♦, Mestre com K♣ 6♣ 7♠. Perdeu a 1ª (K♣ contra A♣); o adversário abriu a 2ª com 4♣ e o Mestre ganhou com o 7♠, guardando o 6♣, que empatou com o 6♥ na 3ª e perdeu a mão. A tabela dava peso 0 ao 6 nesse ponto.

**Mudança:** `d2` 1: na 2ª vaza, respondendo a carta aberta, se as duas cartas ganham, só a menor é jogada (a maior fica para a 3ª). Prova (noite-2): 75,1% com e sem; o caso é raro.

**Testado e não adotado:** saída da 1ª vaza em mão sem aposta pela conta com cartas abertas dos dois lados: 75,1% → 73,7%. Caso conferido (11 × 9 contra, vira 4♣, Mestre com 7♣ 7♥ 2♠ abrindo): sair com o 7 ganha 26,2% das 7 140 mãos possíveis do adversário, sair com o 2 ganha 13,1%. A tabela estava certa.

Versão do Mestre: 8 (`ANTES[7] = { d2: 0 }`). As 179 mesas guardadas refazem sem erro.

## Sétima rodada: bateria das versões 7 e 8 (17/12/2026, noite)

**Dados.** Partidas terminadas por versão: v1 5 de 8, v2 15 de 25, v3 2 de 4, v5 5 de 10, v7 3 de 6, v8 14 de 18 (parte contra apelidos de teste).

**Versões 7 e 8, por decisão:** pedido com 75% ou mais: 74, saldo +132. Blefe com mão perdida: 5, correu dos 5. Pedido com menos de 30% e mão viva: 14, correu de 7, saldo −14. Mão de onze jogada: 7, ganhou 6.

**Testado e não adotado (noite-2, base 75,1%):** `fa` 0,5 → 74,9%; `fB` 0,85 → 74,7%. Não medido: `sp` 1,65.

**Próximo passo sugerido:** varrer a tabela atrás de jogadas dominadas (carta maior gasta sem necessidade), como a da sexta rodada. Sem mudança no Mestre: versão 8.

## Oitava rodada: versão 9, pedida para teste contra gente (18/12/2026)

**Dados.** 240 mesas. Versão 8: 31 vitórias em 46 partidas terminadas (28 novas na madrugada: 17).

**Reais, todas as versões.** Mão de onze jogada: 50–55% 2 de 3; 55–60% 1 de 8; 60–70% 3 de 5; 70%+ 26 de 31. Pagar truco: <50% 5 de 25 (−48); 50–60% 4 de 12 (−9); 60–70% 8 de 18 (−3); 70–80% 15 de 22 (+45); 80%+ 39 de 66 (+87). Pedido com menos de 30% e mão viva: 66, correram de 34, saldo −65.

**Mudanças (pedido do Gustavo: testar mesmo com queda na prova):** `om` 0,06 → 0,10 (mão de onze só com 10 pontos de folga sobre a conta do placar); `wb` 0,5 (metade dos pedidos com menos de 30% e mão viva). Pagar truco: sem mudança (`sp` 2,0 testado: 75,0%).

**Prova (noite-2):** 75,1% → 74,1% (`om` 0,10 sozinho: 74,9%). A queda vem dos adversários simulados, que correm mais do que as pessoas; a decisão é medir contra gente.

Mínimo da conta do placar para jogar a mão de onze, por pontos do adversário (antes da folga): 0–6: 47–51%; 7: 45%; 8: 42%; 9: 64%; 10: 50%.

Versão do Mestre: 9 (`ANTES[8] = { wb: 1, om: 0.06 }`). As 240 mesas guardadas refazem sem erro.

## Nona rodada: saída depois de empate na 1ª (18/12/2026)

**Caso apontado pelo Gustavo:** 9 × 8, vira A♣, Mestre com K♦ Q♥ 6♥. Saiu com K♦, o adversário empatou com K♣; abrindo a 2ª, o Mestre jogou o 6♥ (tabela: Q 75%, 6 18%, pedir 7%). Sair com a menor é dominado: o que perde para o 6 perde para o Q.

**Mudança:** `e2` 1: 1ª vaza empatada e o Mestre abre a 2ª com duas cartas diferentes: só a mais forte (pedir continua possível). Prova (noite-2): 74,1%, igual à versão 9.

Versão do Mestre: 10 (`ANTES[9] = { e2: 0 }`). As mesas guardadas refazem sem erro.

## Décima rodada: balanço do histórico e entrega da 2ª vaza (18/12/2026)

**Balanço contra gente:** 129 partidas terminadas, 79 vitórias (61%; margem 53–70%). Por versão: 1–7: 30/53; 8: 31/46; 9: 4/5; 10: 14/25 (cartas mais fracas na 10: força média 45% contra 50% na 8). Saldo por situação em 1.704 mãos: Mestre pede +529; adversário pede −225 (corre em 62%; só pagando ganha 37/121); sem aposta +53; onze +1; ferro +3. Mão de ferro: 41 jogadas conferidas na conta exata, nenhuma errada.

**Caso achado na conferência:** versão 10, 8 × 4, vira 6♦, 1ª perdida, adversário sai com Q♦, Mestre com 6♥ A♦ jogou o 6 (mão perdida na hora; o Ás levava para a 3ª, 21%).

**Mudança:** `g2` 1: respondendo, se alguma carta mantém a mão viva, a que perde a mão na hora fica de fora. Prova (noite-2): 74,8% (versão 10: 74,1%).

Versão do Mestre: 11 (`ANTES[10] = { g2: 0 }`). As mesas guardadas refazem sem erro. Combinado: congelar a 11 por ~100 partidas antes de novo ajuste.

## Versões 12 e 13 (19 e 20/12/2026) e volta à base da 12 na versão 14 (21/12/2026)

**Versão 12** (`oe`, `pk`, `l1`): 128 de 206 (62%), saldo +2,0 ponto por partida. **Versão 13** (`r6`, `rb`/`rl`, `pu` 0, `dc`): 60 de 117 (51%), saldo +0,8; cartas iguais às da 12 (força média 46%). Diferença com ~6% de chance de ser acaso.

**Leitura por situação (13 contra 12):** renda dos pedidos do Mestre caiu (pago em 18% dos pedidos, antes 26%); partidas por até 3 pontos 8/22 contra 27/47. Os trucos fracos tardios cortados pelo `rb` perdiam mais que não pedir na 12 (−1,24 e −1,78 contra −0,71 e −0,81 por mão), mas sem eles o Mestre passou a ser menos pago com mão boa. Pagar truco com 65–80%: ganha 31%, empata com correr; com a carta do Mestre na mesa ganhava 25% (regra `pk`+`pu` da 12, −70 pontos), o que justifica manter `pu` 0.

**Caso apontado pelo Gustavo (21/12):** 0 × 0, vira 7♥, 3ª vaza, Mestre com Q♥ (copas, 97%) pediu truco, adversário aumentou para 6 e o Mestre correu: a tabela dá 36% de correr nesse nó. Nas mesas reais, pagando 6+ com 80%+ o Mestre ganhou 33 de 48.

**Versão 14:** base da 12 (`r6` 0, `rb` 0) + `dc` + `pu` 0 + `p6` 0,8 (aumento para 6+ com 80%+ na conta de cartas não se corre). `ANTES[13] = { p6: 0, r6: 0.8, rb: 0.5 }`. As 753 mesas guardadas refazem idênticas, mão a mão, com o arquivo novo. A prova simulada não foi rodada: desde a versão 12 passa de 14 minutos.

## Versão 15: Mestre por conta, sem tabela e sem sorteio (21/12/2026)

**Motivo:** medição em 18.013 decisões reais mostrou o custo do sorteio da tabela: correu 124 vezes onde a tabela dava 60%+ para pagar (0,8 a 2,8 pontos piores por mão que pagando) e jogou carta fora da principal em 14,5% das vezes. Caso do dia: copas (97%) corrido de um aumento para 6. O Gustavo pediu o fim das correções pontuais: o Mestre deve evoluir pelo histórico.

**Motor (`plataforma/mestre-conta.js`, ligado por `ct` 1):** (1) todas as mãos que o adversário pode ter, com peso pelo que ele já fez na mão (carta que abriu, que respondeu, se pediu, se pagou); (2) chance de ganhar a mão para cada carta, com o adversário jogando como gente joga, sem ver as cartas do Mestre; (3) cada desfecho vira chance de partida pela tabela do placar (`WM`); (4) escolha fixa da melhor opção. Certezas e mão de onze continuam como eram. Blefe: no máximo 1 a cada 8 mãos, e para se for pago 2 vezes a mais do que colou. Abrindo a 1ª vaza não pede.

**Números (bloco APRENDIDO, de `node ml/aprender.js` em 619 mesas, 510 partidas):** abre a 1ª com manilha [menor 67%, meio 18%, maior 15%], sem manilha [32%, 16%, 52%]; entrega a 1ª podendo ganhar 29%; chance real ao pagar truco com a carta na mesa ~32% até a conta dar 28%, 43% em 66%, 56% em 82%; sem carta na mesa 26→30%, 47→48%, 59→59%, 71→65%, 82→70%, 92→83%; corre dos pedidos do Mestre em 66% (28% a 83% por situação), dos aumentos para 6+ em 27%.

**Conferências:** simulação 76,2% em 8.000 partidas (versão 14: 76,4% em 16.000), 0 erros de lógica; as 765 mesas guardadas refazem idênticas (`ANTES[1..14]` com `ct` 0); 2 ms por decisão. Contra gente: sem medida ainda.

**Ciclo combinado:** versão travada; quando o Gustavo pedir, `node ml/aprender.js --baixar` relê o histórico e mostra previsto x real; números novos só entram como versão nova, com aprovação dele.

## Versão 16: desempate a favor de ganhar a vaza (21/12/2026)

Na conferência da 15, mão de ferro com J♦ (manilha), A♦ e Q♠ contra 2♠ aberto: a conta dava 80,8% ganhando com a manilha e 80,6% entregando, e o desempate (menor carta dentro de 1,5 ponto) entregava a vaza. Na 16 (`cg` 1), com chance praticamente igual entre ganhar e entregar, o Mestre ganha com a menor carta que ganha; vale em qualquer mão, inclusive a de ferro. A vantagem de quem faz a 1ª no empate já entra na conta de cada carta. Quando a conta dá diferença clara ele ainda entrega: com 3, 7 e 5 contra um Ás aberto, jogar o 5 dá 47% e ganhar com o 3 dá 41% (sobrariam 7 e 5 para fazer mais uma vaza).

Conferências: simulação 76,0% em 8.000 partidas, 0 erros de lógica; 777 mesas guardadas (12 da versão 15) refazem idênticas (`ANTES[15]` com `cg` 0).

## Versão 17: o que acontece quando pagam o truco do Mestre (21/12/2026)

Na 16 o Mestre pedia truco com mão média e ruim (8 pedidos em 11 mãos numa partida perdida de 16 a 6). Conferência nos 1.876 pedidos do histórico: a previsão de corrida batia (68→67%, 63→66%, 66→60%, 69→70%), mas a chance de ganhar quando pagam estava alta demais: 24→6% (mão de 30 a 50%), 44→20% (50 a 70%), 71→58% (70 a 90%), 96→92% (90%+). Quem paga tem mão mais forte do que o modelo supunha e parte aumenta para 6.

`ml/aprender.js` passou a medir esse resultado (629 pedidos pagos, em pontos, já com o aumento dele): número `calP`, usado com `cp` 1. Nas situações do histórico os pedidos caem de 6.250 para 3.422 (o antigo pedia 1.876); com mão de 30 a 90% pede em 6 a 14% das vezes (antes 37 a 64%). Simulação 76,7% em 8.000 partidas, 0 erros de lógica; 794 mesas guardadas (17 da versão 16) refazem idênticas. `--aplicar` agora grava sempre o conjunto inteiro de números.

## Versão 18: volta para as regras da 14 (21/12/2026)

Resultado da 17 em partidas reais: 5 vitórias em 11 (2 em 8 na última bateria). Adversários pediram truco 49 vezes; o Mestre correu 37 e pagou 12, e em 26 das 37 corridas a conta deu o piso de 32% da calibração (trata todo pedido como a média do histórico, não vê que aquele adversário pede muito naquela partida). Correndo, entregou 45 dos 101 pontos deles.

Causa de fundo, do método: as versões 15, 16 e 17 foram conferidas só contra robôs simulados (todas ~76%, igual à 14), que não pedem nem punem como os jogadores reais. Nenhuma versão nova deve ser publicada sem um teste montado com o comportamento real dos adversários (proporções de pedir, pagar, correr e blefar das mesas guardadas) em que ela ganhe da 14.

A pedido do Gustavo, o Mestre voltou para as regras da 14 (tabela + `p6`), publicado como versão 18: `ct` 0 no `TILT`; `ANTES[15] = { ct: 1, cg: 0, cp: 0 }`, `ANTES[16] = { ct: 1, cp: 0 }`, `ANTES[17] = { ct: 1 }`. Conferências: 853 mesas guardadas refazem idênticas (12 da 15, 17 da 16, 59 da 17); as 12 mesas da 14 refeitas com o arquivo original da 14 e com o novo carimbadas como 18 dão o mesmo resultado; 640 partidas simuladas com a mesma semente (`volta-14`) saem iguais, linha a linha, no arquivo original da 14 e no novo. `mestre-conta.js` e `ml/aprender.js` ficam no projeto, sem uso nas mesas novas.

## Versão 19: aumento para 6 ou mais aprendido nas mesas reais (22/12/2026)

Base: a 18 (regras da 14), sem mexer em carta, truco e pagar truco. `ml/aprender-pedidos.js` refaz as mesas reais (684 com decisões, 17.349 decisões anotadas), descreve cada decisão pela situação inteira (`situacao` em `plataforma/mestre.js`: chance nas cartas, vaza, carta na mesa e força dela, quem fez a 1ª, placar, quanto o adversário pede e corre na partida, tamanho da aposta) e ajusta modelos conferidos em mesas que ficaram de fora (5 partes).

O que a conferência mostrou:
- **Aumentar para 6+ com mão fraca**: -8,3 pontos por tentativa em 33 casos (não aumentando, -2,6). O modelo próprio de 6+ (`PEDE6` contra `SEM6`) separa certo em mesas de fora: onde não aumentaria, 31 aumentos reais a -8,32; onde aumentaria com mão boa, 195 a +5,55. Dos 234 aumentos reais, os 29 que a 19 quase nunca faz perderam todos (-237 pontos); os 192 que mantém ganharam 97%.
- **Pagar 6+**: a tabela já paga bem (187 pagos, 63% ganhos); o modelo (`PAGAR`) só corta casos raros.
- **Pagar truco (3)**: onde o modelo correria, o Mestre fez -168 pontos em 177 casos contra -177 correndo. Sem ganho: não entrou.
- **Blefe de truco (vale 1)**: nenhum modelo separou, em mesas de fora, blefe que rende de blefe que não rende (a primeira fórmula, por chance de correr, erraria justamente no 6+). Não entrou; fica a tabela.

Na 19 (`ap` 0,1; `ANTES[1..18]` com `ap` 0): `pesoBlefe` multiplica a vontade da tabela de aumentar com vale 3+ (0 a 2, contínuo); `pesoPagar` reduz o pagar de pedidos de 6+ quando a chance aprendida fica abaixo do mínimo do placar. Números no bloco `/*PEDIDOS*/` de `mestre.js`: valem para a 19; reanálise nova = versão nova (não trocar os números com mesas da 19 em andamento).

Conferências: 903 mesas guardadas refazem idênticas (50 da 18); simulação com a mesma semente (`real-19`, 6.400 partidas): 18 = 75,7%, 19 = 76,1%, 0 erros de lógica. A simulação não é a prova (robôs não jogam como gente); a prova é a conferência nas mesas reais acima.

## Versão 20, a "2.0" (22/12/2026) — no ar desde 22/12/2026

### O que as versões anteriores mostram (550 partidas reais encerradas)
| Versão | Mudança principal | Vitórias |
|---|---|---|
| 2 / 5 | contra quem pede toda hora / ajustes até a 5ª rodada | 15 de 25 / 5 de 10 |
| 8 | 2ª vaza: com as duas ganhando, joga a menor | 31 de 46 (67%) |
| 10 | depois de empate, abre com a mais forte | 14 de 25 (56%) |
| 11 | não entrega a vaza que perde a mão | 31 de 58 (53%) |
| 12 | mão de onze pela conta, não corre com 65%+ | 128 de 206 (62%) |
| 13 | aumenta e blefa menos | 60 de 117 (51%) |
| 17 | por conta, sem tabela | 5 de 11 |
| 18 | volta às regras da 14 | 19 de 27 (70%) |

Versões 1, 3, 7, 9 e 16 têm 8 partidas ou menos. Todas juntas: 323 de 550 (58,7%, margem de 4 pontos).
Diferenças desse tamanho aparecem em 80% dos sorteios mesmo que todas as versões fossem iguais. Não dá para dizer que a 12 era melhor que a 13, nem que a 18 é a melhor.

### Onde se perdia
- Corre de cerca de 65% dos trucos; é a maior fonte de pontos perdidos. Parte dessas corridas é certa.
- Truco pedido com mão fraca e pago: perde de 1,3 a 2,8 pontos por mão. Só compensa porque a pessoa corre muito.
- As versões 1 a 19 usam a mesma tabela, treinada só contra ela mesma, com regras por cima.

### Como a 20 foi feita
- `ml/humano.js`: rede que imita as pessoas das mesas (19.752 decisões, 6 tipos de jogador), calibrada para a versão 12 ganhar cerca de 62%, como na vida real.
- `ml/cfr2.js`: treino novo. 45% das mãos contra essa rede, 20% contra robôs de estilos variados e 35% contra si mesma. O placar entra na situação e o prêmio é ganhar a partida.
- Situação pouco vista no treino, certeza e mão de onze: decide a versão 19.
- Lê se o adversário corre pouco e, nesse caso, pede menos com mão fraca. Ler o quanto ele pede piorou e ficou de fora.

### Provas (cartas espelhadas)
| Adversário | 19 | 20 |
|---|---|---|
| Pessoas simuladas, da metade das mesas que o treino não viu (1.800 partidas) | 63,8% ±1,8 | **68,4% ±1,9** |
| As mesmas, jogando mais firme | 54,8% ±1,8 | **62,9% ±1,8** |
| Zap v2 | 54,5% ±2,0 | 53,5% ±2,4 |
| Robô que paga muito | **77,6% ±2,5** | 70,6% ±2,4 |
| Robô que só pede com valor | 72,8% ±2,6 | 75,2% ±2,4 |
| Robô firme | 75,3% ±2,6 | 75,4% ±2,3 |

As duas primeiras linhas usam uma estratégia treinada só com a outra metade das mesas; as demais, a tabela final. Direto: 20 × 14 = 52,2% ±2,4 (dentro da margem); 20 × 12 = 53,0% ±2,3; 20 × 19 = 52,3% ±2,4.
Zap no lugar do Mestre: 60,3% e 60,8% contra as pessoas simuladas, onde a 19 fez 61,7% e 60,7%. Não compensa trocar.

Nas mesas reais fora do treino (`ml/conferir-real.js`), a 20 jogaria diferente em 31% das decisões. Os trucos que ela também pediria renderam +1,00 aposta por mão; os que ela não pediria, +0,23. Os que ela também pagaria, +0,67; os que não pagaria, −0,73. É um bom sinal, não prova: as cartas também eram melhores no primeiro grupo.

### Limites
- Simulação não é partida real. O ganho medido sobre a 19 foi de 3 a 5 pontos na simulação; 60–62% é uma expectativa, não garantia.
- Ponto fraco: quem paga muito. A 20 pede mais truco (44% contra 34%) e blefa mais.
- Com 300 partidas a margem ainda é de 5,5 pontos para mais ou para menos.
- Mesas antigas: as 920 refazem iguais ao código publicado.

### Repetir
`node ml/baixar-mesas.js` → `node ml/maos-extrair.js <mesas> <maos>` → `ml/humano-extrair.js` → `ml/humano-treinar.py` → `ROBOS=0.2 MINV=100 node ml/cfr2.js 9.5 6 <saida.bin> dados/v2/gente-ht.json 0.45` → `node ml/tabela2.js <saida.bin>`. Provas: `ml/arena.js`. Redes e estratégias em `dados/v2/`.
O Zap (github.com/AndreiLud/zap) precisa estar clonado e indicado em `ZAP_DIR`.

## Versão 20 nas primeiras 17 partidas reais (22/12/2026, parcial)
9 vitórias e 8 derrotas (52,9%; faixa de 95%: 31% a 74%), as 6 últimas perdidas em sequência. Dados: `dados/mesas-2026-12-22-v20a.json`; partidas narradas: `dados/derivados/v20-primeiras-17.txt`.
- **Plataforma:** 707 chamadas sem erro; as 17 partidas refeitas dão os mesmos lances; o site tem o mesmo código daqui.
- **Estilo mudou de verdade:** pede com menos de 30% de chance nas cartas 16,7 vezes por 100 mãos (v12: 4,9); nas mesmas situações a 19 blefaria cerca de 10 vezes, a 20 blefou 28. Com 30–60%, paga ou aumenta 9 de 14 trucos (v12: 19%).
- **Resultado até aqui:** dos 27 pedidos com menos de 30%, 19 fizeram o adversário correr; saldo +0,74 partida contra não pedir. Aceites com 30–60%: 3 ganhos em 9, saldo −0,21.
- **Sorte (estimativa por simulação):** cartas do Mestre valeram +0,58 partida nas 11 primeiras e −1,07 nas 6 últimas. Mãos com 80%+ de chance na saída: 1 perdida em 28 no começo, 4 em 11 no fim.
- **Defeito achado:** a tabela junta o placar do adversário 9, 10 e 11 na mesma faixa. Com 7x9 e a última carta à vista, pagar truco só compensa se for blefe em 43% das vezes; com 7x10 bastam 28%. Nas mesas antigas, com J/K/A à vista e o adversário com 9+, pagar truco ganhou 2 de 9. É o caso do valete (partida 17, mão 11): a 19 correria em 87%. Situação rara: 54 pedidos em 1.340 partidas simuladas.
- **Decisão:** nada mudou no Mestre. Alarme proposto: 24 vitórias ou menos em 50 partidas (cerca de 3% de chance se ele vale 62%).
- **Refazer:** `node ml/v20-narrar.js <mesas.json> <saida>`; depois `v20-medir.js <mesas.json>`, `v20-blocos.js <saida.json>`, `v20-sorte.js <saida.json> <parte 0-2> 110 <arquivo>`, `v20-contra-19.js <mesas.json>`, `v20-ultima-carta.js <semente> <arquivo>` (rodar da pasta do projeto).

## Versão 20.1 (22/12/2026) — publicada a pedido do Gustavo, para testar em jogo
- **Mudanças:** (1) o adversário com 9 pontos deixa de contar como 10; (2) as pessoas simuladas pagam blefe como as reais (com a mão perdida: reais 38%, antes 23%, agora 35%; `ml/calibrar-gente.js`, ajustes `tempR`, `bPaga`, `bFora` em `dados/v2/gente-*-201.json`).
- **Treino curto** (114 s, 4,2 mi de mãos, `dados/v2/estrategia-201-curta.bin`). **Não provou ser melhor que a 20:** contra gente da outra metade das mesas 69,0% ±2,5 x 70,5% ±2,4; robô que paga muito 70,8% x 69,4%; robô firme 73,8% x 76,2%. Usando esse treino só com o adversário em 9 ou 10 e a 20 no resto, partidas começadas em 9 ou 10: 31,9% x 33,6% (−1,6 ±1,0, pior).
- **Valete (7x9):** a 20 aumentava em 93%; a 20.1 corre.
- Mesas da 20 usam `mestre2-tabela.js`; da 20.1, `mestre2-tabela-201.js`. As 942 mesas refazem iguais. O treino completo, se for melhor, precisa entrar com outro número (20.2) e outro arquivo.

### Treino completo com as mesmas correções (candidata a 20.2, não publicada)
19 min por tabela, 35 mi de mãos: `dados/v2/estrategia-201.bin` (final) e `estrategia-201-metade1.bin` (só metade das mesas, para a prova justa).
- Gente da outra metade das mesas, 2.000 partidas cada, todas treinadas só com a primeira metade: 20 = 69,3%; 20.1 no ar = 67,9%; completa = 69,0% (±1,7 cada).
- Partidas começadas com o adversário em 9 ou 10, contra a 20: completa +0,1 ±1,4; 20.1 no ar −0,5 ±1,5.
- Robôs (800 cada, tabela final x 20): paga muito 70,9 x 68,4; firme 74,0 x 71,4; só valor 74,9 x 74,6 (±2,7).
- Conclusão: empate com a 20 em força; nenhuma diferença passa da margem. Continua pedindo truco em 45% das mãos.

## Versão 20.1 em jogo real e versão 21 (22/12/2026) — 21 NO AR desde 22/12/2026, com o OK do Gustavo (commit 1101ec3)
### O que aconteceu com a 20.1
11 mesas, 9 terminadas: 4 vitórias e 5 derrotas (20 + 20.1: 13 em 26). **As 5 derrotas saíram de uma única mão que subiu até 12.** Dados: `dados/mesas-2026-12-22-v201a.json`; medida: `ml/escalada.js` e `ml/escalada-ver.js`.
- Mãos em que o Mestre pediu 9 ou 12, por partida: v12 0,12; 20 0,12; 20.1 0,67 (ganhou 1 de 6).
- Aumentos para 6+ sem manilha, por partida: v12 0,05; 20.1 0,78 (7 aumentos, 0 ganhos).
- **Causa:** a estratégia 2.x é uma tabela média; não refaz a conta das cartas dele depois de um pedido ou aumento. No treino, aumentar sem manilha ganhava 37 a 43%; nas mesas antigas ganhou 3 de 26. O treino completo (candidata a 20.2) tem o mesmo defeito: descartado.
### O que a 21 faz (`plataforma/mestre3.js`)
1. Dá peso a cada mão possível do adversário pelo que ele fez na mão e pelo estilo mostrado na partida (`gente.js`, rede de pessoas das mesas reais, mais uma versão "paga tudo" e uma "firme").
2. Joga cada lance possível até o fim da mão, até 600 vezes, contra essas cartas, e escolhe pela chance de ganhar a partida (`ml/chance-partida.js`). Só pede ou aumenta com 2 pontos de vantagem na conta.
3. Cada lance do Mestre fica gravado na mesa (`eu`), então a mesa refaz igual mesmo que o motor mude depois.
### Provas (cartas espelhadas; chance de ganhar a partida)
| Adversário | 12 | 20 | 20.1 | 21 | partidas de cada |
|---|---|---|---|---|---|
| Gente simulada da metade das mesas que ele não viu | 62,3 | 69,4 | – | **77,8** (±2,9) | 648 |
| Zap v2 (não entrou em treino nem ajuste) | 54,5 | – | 51,4 | **56,9** | 1.386 |
| Robô que paga muito | **75,3** | 64,4 | – | 69,5 (±6,0) | 174 |
| Robô que truca tudo | 83,3 | 86,7 | – | 81,9 (±4,8) | 210 |
| Robô firme | 71,1 | 75,0 | – | 73,7 (±6,4) | 152 |
- Zap: 21 − 20.1 = +5,4 ±2,9 (fora da margem); 21 − 12 = +2,3 ±2,8 (empate técnico).
- Contra os robôs nenhuma diferença para a 12 passa da margem. Ponto fraco provável: quem paga muito.
- Os 77,8 são otimistas: o motor usa o mesmo tipo de modelo de pessoa que o adversário do teste, e os ajustes finos foram escolhidos contra esse adversário.
- **Mesas reais que a rede não viu (`ml/conferir3.js`, 8.804 decisões):** onde a 21 também pagaria o truco, pagar rendeu +9,5 ±2,5 pontos sobre correr (235 casos); onde ela correria, pagar custou 5,5 ±3,1 (175 casos).
- As mãos fatais da 20.1: em 4 das 5 a 21 faz outro lance no ponto do erro. Na de 0x0 com a 2ª maior manilha ela não pede o 6, mas, se o 9 chegasse, ainda aumentaria para 12.
- Mesas antigas: 954 refazem iguais. API simulada: 40 partidas, 1.076 chamadas, 0 erros, pior chamada 335 ms. Navegador: 6 partidas, 0 erros.
### Repetir
`node ml/prova3.js <heróis> <adversário> <semente> <segundos> <saida>` e `ml/prova3-ver.js`; `ZAP_DIR=<clone> node ml/prova3-zap.js 12,20.1,21 <semente> <segundos> <saida>`; `ml/conferir3.js`; dados do site: `ml/dados3.js` e `ml/tabela2.js dados/v2/estrategia-201.bin 21`.

## Versão 21 em jogo real e versão 21.1 (22/12/2026) — 21.1 NO AR, com o OK do Gustavo (commit 49a9f46)
**21 em jogo:** 9 partidas terminadas, 6 vitórias e 3 derrotas (dados: `dados/mesas-2026-12-22-v21f.json`). Nenhuma chamada do servidor passou de 0,8 s de cálculo nas mesas reais.
### Defeitos achados em mãos apontadas pelo Gustavo
1. **Dama no lugar do 4♥ (manilha), 5x6 contra luluzb:** na simulação, o resto da mão seguia a estratégia da 2.0, que pedia e pagava truco à toa. O 4♥ valia 37,6% na conta; o certo é 48,6%. Agora o resto da mão segue uma rede que aprendeu o jogo do próprio motor (`ml/eu-gerar.js`, `ml/eu-treinar.py`), sempre no melhor lance dela.
2. **Truco às cegas com mão fraca (7-6-5 em 7x8; Q-5-5 em 10x8):** nas mesas reais, com mão fraca, pedir em cima da carta dele mudou a chance de partida em −2,8 ±2,8; não pedir, −2,4 ±0,5 (`ml/blefe-real.js`). Abrir pedindo com mão fraca não aparece nas versões até a 19 (788 mãos). Agora o pedido precisa compensar o risco de ser pago, e esse peso cai a cada lance do adversário visto na mão.
3. **Trava furada:** a vantagem mínima de 2 pontos não valia quando a simulação descartava cedo os outros lances.
4. **Previsão de quem paga exagerada:** o ajuste de blefe criado para a 20.1 previa 40% de truco pago ou aumentado; real 33% (1.004 casos não vistos). Causa: só se veem as cartas do adversário quando ele paga. Sem o ajuste: 34%. Redes `gente-*-211.json`; conferência em `ml/conferir-reacao.js`.
### Prova (mesmas mãos, adversários não vistos; diferença por partida em pontos de chance de vitória; `ml/prova-mao.js`)
| | gente | Zap | robôs | tudo |
|---|---|---|---|---|
| 21.1 menos 21 | +0,7 ±2,1 | +1,1 ±2,1 | +0,3 ±3,4 | **+0,8 ±1,4** (20.628 mãos) |
Empate estatístico: corrige os defeitos sem perder força; ganho geral não provado. Descartado: planejamento da mão por árvore (`plano`), −2,3 ±2,2 contra o Zap.
### Demora
As funções rodavam em Washington (iad1) e o banco fica em São Paulo (sa-east-1). `vercel.json` passa a pedir `gru1`; o arquivo de 6,3 MB `mestre2-tabela-21.js` deixa de ser carregado. Medido no ar, por fora, em partidas de teste: resposta típica de 0,66 s para 0,15 a 0,21 s; a pior de 2,4 s para 0,66 s.
### Conferência
967 mesas antigas refazem iguais; API simulada: 36 partidas, 1.108 chamadas, 0 erros; navegador: 6 partidas, 0 erros.

### 21.1 em jogo: mãos para a próxima correção (juntar até 20 a 30 partidas)
- **Facão em cima do J♣ (chefinho07, 8x4, só o 4♠ na mão): jogada certa, deu errado.** Precisava que corressem 53%; nas mesas reais, com dama ou valete na mesa na última carta, correram 65% ±7 (156 casos). Facão puro na última carta: −2,2 ±2,0 na chance de partida pedindo (139 casos) x −5,7 ±0,3 sem pedir (175). `ml/facao-ultima.js`. Pela carta na mesa, correm: 4 a 7, 96%; dama ou valete, 65%; rei ou ás, 50%; 2 ou 3, 43%.
- **Pagou truco só com o 6♣ (mesma partida, 8x8): erro.** Ganhava em cerca de 16% e precisava de 22%. A simulação contava que, depois de pagar, ele aumentaria para 6 no blefe e o outro correria; o motor de verdade não faz isso, porque cobra risco e vantagem mínima. Causa: a rede da continuação (`ml/eu-gerar.js`) aprende sem o risco de pedir às cegas. Correção: gravar o valor do pedido já com esse risco e treinar de novo.
- A mesa b3161eae8a (chefinho07) aparece como 21, mas foi aberta 2 s antes da publicação: a maior parte dos lances é da 21.1.
- **Zap (7♣) matou o K♥ e pediu truco só com o 6♥ (Adversário, mesa fd0a63b07f, 4x8, 21.1):** o adversário correu. Observação do Gustavo: gastar carta fortíssima em carta fraca entrega que não há outra. Nas mesas reais, depois de manilha em cima de carta até o ás, correram 22 de 40 (55%); o motor previa 69% (`ml/sinal-forte.js`; diferença −14 ±15, indício, não prova). A rede de pessoas só sabe quem ganhou cada vaza, não com que carta. Correção: dar a ela a carta com que o Mestre ganhou as vazas anteriores, treinar de novo e conferir na outra metade das mesas.

## Análise das versões 21 e 21.1 juntas (22/12/2026, dados até 15h42): NÃO sai versão nova, a 21.1 fica
**Placar às 16h23:** 21 partidas terminadas, 14 vitórias e 7 derrotas (21: 11 a 4; 21.1: 3 a 3); às 15h42 eram 13 a 5. Nas derrotas novas (Fardin 8x15, mizu 7x14) nenhum lance das mãos que custaram 3 ou mais ficou mais de 1,3 ponto abaixo do melhor da conta. API da 21.1: 483 chamadas, metade até 98 ms, pior 351 ms, 0 erros. Há 18 mesas "Adversário" paradas na 1ª mão, abertas em lotes de 6 com as mesmas cartas (16h05, 16h11, 16h15): parecem teste automático de fora, não contam. A mesa b3161eae8a conta como 21, mas foi quase toda jogada pela 21.1.
### Duas correções ao que este relatório dizia
1. **Pagar com o 6♣ (chefinho07, 8x8) não foi erro.** Depois de pagar, o motor de verdade aumenta para 6 quando a pessoa mostra de 7 a rei, e as pessoas correm como ele prevê: de 4 a 7 na mesa, previsto 56%, real 64% (55 casos); dama ou valete, 47% e 44% (27); 2 ou 3, 15% e 8% (36). `ml/pediu-e-levou.js`. Pagar valia 49,6 e correr 45,2. A pessoa mostrou um 3 e ele perdeu.
2. **As metades de mesas "não vistas" estavam trocadas.** O treino separa pelo número da mesa e as conferências separavam pela posição na lista: só 271 de 633 coincidiam. Corrigido em `ml/conferir-reacao.js`, `ml/conferir3.js` e `ml/conferir-real.js`. Refeito com a divisão certa, a previsão da 21.1 continua batendo: truco, correm 66% ou 67% previsto e 66% real.
### O que as mesas reais dizem da 21.1 (mesas que a rede não viu, `ml/pedido-fraco.js` e `ml/conferir3.js`)
| pedidos de truco reais | a 21.1 também faria | a 21.1 não faria |
|---|---|---|
| carta fraca (até valete) | +5,4 ±1,8 (141) | −1,6 ±1,2 (391) |
| carta média | +3,6 ±0,9 (252) | −2,3 ±1,3 (441) |
| manilha | +3,3 ±1,0 (331) | −0,9 ±0,8 (657) |

Em pontos de chance de partida contra a conta do melhor lance sem pedir. Facão com a última carta da pessoa já na mesa rende (+5,5 ±1,7 em 119). Facão abrindo a 1ª ou a 2ª vaza quase não tem caso real para medir. Respostas a pedido que a 21.1 não daria: −7,7 ±1,3 (651).
### Candidatas testadas e reprovadas (guardadas em `dados/v2/candidata-212/`)
- **Sinal da carta forte** (a pessoa vê com que carta o Mestre ganhou as vazas anteriores): previsão da reação empatada com a 21.1 (−0,0015 ±0,0055); mão a mão, gente −1,1 ±2,7 e −2,1 ±2,6, Zap +1,8 ±1,8, robôs +1,6 ±2,5, **tudo +0,3 ±1,2** (23.364 mãos). No zap no rei jogaria o 6♥ em 22 de 30. Empate não basta para trocar.
- **Continuação treinada já com o risco do pedido:** não muda a mão do 6♣, e a premissa era errada (item 1). Não foi à prova de força.
### Para olhar com mais partidas
- Aumentar para 6 ou mais com carta fraca: prometia +9,2 e rendeu −2,6 ±4,8, mas são 11 casos.
- Refazer o sinal da carta forte quando houver mais pedidos depois de manilha (hoje são 84).

## Versão 21.2 (22/12/2026) — NO AR, com o OK do Gustavo (commit 312f144)
**Mudança única:** o risco cobrado do pedido sem leitura (`cego`, em `mestre3.js`) passa de 0,3 para 0,6. O padrão visto: facão sem carta logo depois de ganhar ou empatar uma vaza, saindo na frente. No histórico, com até 7 na mão depois de ganhar a vaza: −2,2 ±2,2 (158 casos).
- **Prova (mesmas mãos):** 21.2 menos 21.1: gente −0,3 ±1,2, Zap +0,2 ±0,9, robôs +0,6 ±1,5, **tudo +0,1 ±0,7** (12.356 mãos). Empate: tira blefe às cegas sem perder força; ganho de vitórias não provado.
- **Por que 0,6 e não mais:** de 0,6 para 1 cortaria 36 pedidos do histórico que renderam +5,3 ±3,4.
- **Nas mesas da 21 e 21.1:** dos 91 pedidos feitos, deixa de fazer 6 a mais que a 21.1 (resultado deles: −15 pontos na soma, 12 deles numa mão só).
- **Mãos apontadas, quantas vezes ainda blefa (21.1 → 21.2, em 60):** empate com 4-6 em 7x8: 54 → 2; 4♠ sobre o valete: 42 → 13; zap no rei: 59 → 31; 5♣ em 8x8: 60 → 40. O facão com leitura no 5x8 fica (60).
- **Sinal da carta forte + 0,6:** −0,3 ±1,6, e cortaria também pedidos que deram +9, +6 e +6. Ficou fora.
- **Conferência:** 1.014 mesas antigas iguais; API simulada 733 chamadas, 0 erros; no ar, 2 partidas "teste-v21.2", 66 chamadas, 0 erros, resposta típica 0,14 a 0,18 s.

### Primeira partida da 21.2 (22/12/2026, mizu, mesa bbfba829bb, 5x14)
- **Mão 6 (2x5, vira A♠, tinha 3♥ Q♥ 4♥; ele abriu 5♦):** matou com o 3♥. Conta: 3♥ 43,0%, Q♥ 41,5% a 41,8%. Diferença pequena. Nas mesas (`ml/primeira-morte.js`), as outras versões quase sempre matam com a menor que ganha, então não há amostra para dizer qual é melhor.
- **Mão 12 (5x8, vira 3♣, sobrou o 7♣):** perdeu a 1ª, ganhou a 2ª, pediu truco; ele aumentou e o Mestre correu (−3). Conta: pedir 38,5%, jogar 29,3%, contando que ele correria em 65%. **O risco de 0,6 quase não age aqui:** é dividido por 1 + lances vistos, e duas cartas jogadas já contam como leitura (sobra 0,06 de folga).
- **Histórico dessa situação (perdeu a 1ª, ganhou a 2ª, resta até 7):** pedir −7,8 ±3,4 em 84 casos; jogar −5,5 ±0,5 em 370. Correm 46% ±10 (92 pedidos, previsto 53%); só empata com cerca de 53%. Sinal contra o pedido, ainda não provado. Candidato para a próxima análise: carta jogada não valer como leitura inteira.
- **Mão 13 (mão de onze dele, vira K♦, tinha A♥ J♦ 2♥):** abriu J♦. Conta: 2♥ 26,4%, J♦ 26,2%, A♥ 17,0% (empate). Ele tinha o zap (A♣).

### Ajuste "carta jogada não vale como leitura inteira": TESTADO E REPROVADO (22/12/2026)
- **De onde saiu o "corre 65%" da mão 12:** pelo 3♥ e J♥ já jogados, 69% de chance de a última carta dele ser de 5 a J, e com essas a pessoa corre 69% a 85%; com K ou A, 54% a 59%; com 3, 27%; com manilha, menos de 10%.
- **Mesas reais:** dos 866 pedidos do histórico que a 21.2 ainda faria, o ajuste cortaria 35 (peso 0,5) a 76 (peso 0). Esses pedidos renderam +5,6 ±3,5 e +6,4 ±2,4 acima de não pedir: cortar piora.
- **Contra a rede de pessoas (992 mãos):** peso 0,33: −1,5 ±1,0; peso 0: −2,6 ±1,7. Robôs (502 mãos): +0,1 ±1,0 e −1,2 ±2,5. Contra o Zap não foi medido.
- **Correção da leitura anterior:** o "pedir −7,8" (perdeu a 1ª, ganhou a 2ª, resta até 7) é quase todo de versões antigas; daqueles pedidos, a 21.2 só faria 4.
- **Decisão:** fica a 21.2, sem mudança.

## Versão 21.3 (22/12/2026) — NO AR, a pedido do Gustavo (commit 31fc1a2)
- **Defeito (desde a 21):** na simulação, o adversário com a carta que ganha a mão muitas vezes jogava a outra e perdia. Por isso subir para 6 e pagar 9 pareciam bons (pagar 9 valia 77%; corrigido, 13%). Custou 9 pontos contra gado (M4), tchelinho (M6) e andrescalco (M6).
- **Por que passou:** o adversário "gente" das provas usava a mesma rede com o mesmo erro. O sinal existia (subir para 6 com carta fraca prometia +9,2 e rendia −2,6) e ficou só anotado.
- **Correção:** `tolos` em `gente.js`, usada na rede de pessoas, na crença e na continuação do Mestre: quem tem a carta que ganha a joga, não esconde e não corre.
- **Força contra a 21.2 (796 mãos, prova curta):** gente +9,2 ±7,5, Zap +3,9 ±6,6, robôs +0,5 ±6,9, tudo +5,4 ±4,3.
- **Não muda:** 5♥ (copas) contra o zap (mesa 27b8f0d6ab M1) ainda paga 6.
- **Pendente:** a rede `eu` (continuação do Mestre) foi treinada com o defeito; retreinar. Refazer a prova com mais mãos.

### 21.3 x v12 (22/12/2026, 17h53)
- **Correção da força da 21.3:** com 2.376 mãos novas, 21.2 menos 21.3 = +1,1 ±2,8. O "+5,4" da prova curta não se confirmou: é empate.
- **v12 menos 21.3, mesmas mãos:** gente −13,5 ±6,2, Zap −7,2 ±8,9, tudo −11,0 ±5,1 (simulação).
- **Partidas reais:** v12 128/206 = 62% (55 a 68); 21 a 21.3 juntas 21/34 = 62% (45 a 76); só 21.3: 2 em 4.
- **Pedido com até J na mão:** v12 6,2 por 100 mãos, −3,2 ±2,2; 21.x 7,1 por 100 mãos, −4,1 ±4,5.

## Análise da 21.3 com 24 partidas (22/12/2026, noite)

- Placar: 21.3 12/24 = 50% (31–69); 21 a 21.3 31/54 = 57% (44–70); v12 128/206 = 62% (55–68). Uma mesa ficou sem terminar em 2x11.
- Mestre pede primeiro: v12 31% das mãos, 21/21.1 28%, 21.2 e 21.3 17%. Pontos por o adversário correr de um truco simples: 17,8% das mãos na v12, 7,7% na 21.3.
- Mãos com manilha e outra carta boa: +9,4±1,2 de chance de partida por mão na v12, +4,7±3,8 na 21.3 (43 mãos; diferença no limite do acaso). Nas mãos fracas, igual à v12.
- Descontada a sorte da carta: v12 +0,17±0,43 e 21.3 −0,15±1,20 por mão: não separa. Paga e ganha: v12 130/311, 21.3 18/36.
- Causa: a margem fixa de 2 pontos (`pen` 0,02) somada ao risco da 21.2 (`cego` 0,6).
- Candidata `pen: 0` (`ml/prova-mao.js`, duas rodadas, por partida): gente +3,0±2,2 e +2,3±1,6; Zap +1,3±3,1 e −0,3±2,3. Nas mãos reais da 21.3 (274): pedidos com mão forte 23→32 de 43, com mão sem nada 4→9 de 65.
- Reprovada `pen: 0, cego: 0,3`: gente +5,0 e +3,6, mas Zap −0,3 e −2,3, e blefe sem nada 4→18.
- Nada publicado. Programas: `ml/situacoes-versoes.js`, `ml/maos-por-forca.js` (leem dados/mesas-2026-12-22-v213b.json).
