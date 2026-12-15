# Truco Paulista 1x1 — Regras do simulador (v2.1)

Fonte: página oficial de regras da Naipe (https://naipe.com.br/regras/truco, relida por inteiro em 15/12/2026), Termos 2.0 (cláusula 8) e o que o Gustavo confirmou.
Itens marcados **(inferência)** não estão escritos nas fontes.
Este arquivo é a **especificação de regras**. `plataforma/engine.js` implementa esta versão (ver "Estado do código").

## Baralho e força das cartas
- 40 cartas: sem 8, 9, 10 e coringas. 3 cartas por jogador.
- Cartas comuns (fraca → forte), o naipe não importa: 4, 5, 6, 7, Q, J, K, A, 2, 3. Iguais empatam.
- **Vira**: vira-se uma carta; a **manilha** é a seguinte na ordem acima (vira 3 → manilha 4). Muda a cada mão.
- Manilhas ganham de todas. Entre elas, o naipe desempata: ♦ ouros < ♠ espadas < ♥ copas < ♣ zap.
- Nomes: "espadilha" (A♠) e "pica-fumo" (7♦) a página usa só no Mineiro.

## Mão e vazas
- Mão = melhor de 3 vazas (rodadas). A carta mais forte leva a vaza.
- Empates:
  - 1ª empatou: leva quem ganhar a 2ª.
  - 1ª e 2ª empataram: leva quem ganhar a 3ª.
  - Outra empatou (2ª ou 3ª): leva quem ganhou a 1ª.
  - Tudo empatou: **ninguém marca**.
- Quem abre: a cada mão, abre o jogador seguinte (alterna). Quem ganha a vaza abre a próxima; se empatar, abre de novo quem abriu. Quem abre a 1ª mão da partida não está definido; o simulador sorteia **(inferência)**.
- Partida: vence quem chegar a **12 pontos**.

## Apostas (truco)
- A mão começa valendo 1. Escada: **3 → 6 → 9 → 12**.
- Só se pede truco **na sua vez**. Quem foi desafiado escolhe:
  - **Aceitar**: a mão passa a valer o novo valor.
  - **Aumentar**: aceita e já pede o próximo; agora o outro lado decide.
  - **Correr**: desiste; quem pediu marca o que a mão valia **antes** do pedido.
- O mesmo lado não pede duas vezes seguidas.
- **Correr da mão sem pedido pendente**: na sua vez, dá para correr; o outro lado marca o que a mão vale (NOVO na v2).

## Mão de onze (um lado com 11, o outro com menos)
- O lado que chegou olha as cartas antes de jogar e decide **jogar ou correr**.
- Jogar vale **3**; correr dá **1** ao adversário.
- Nessa mão **ninguém pede truco**. (NOVO na v2; a v1 dizia "sem regra especial".)

## 11 × 11 ("mão decisiva" dos dois lados)
- Cada um vê a própria mão e joga normalmente. **Sem truco e sem correr.**
- Vale 1; quem ganhar a mão leva a partida.
- Se a mão empatar tudo, ninguém marca e **a próxima também é decisiva**. (NOVO na v2.)
- Nota: o cliente da Naipe tem um texto "Mão de ferro: todos jogam sem ver as cartas"; a página de regras diz que cada um vê a própria mão. Seguir a página de regras.

## Carta coberta (virada)
- Da **2ª vaza em diante** dá para jogar a carta virada para baixo. Ela **não ganha** a vaza.
- Vale para qualquer carta, inclusive manilha: coberta, ela perde a força **(inferência)**.
- Se todas as cartas da vaza vierem cobertas, a vaza empata. (NOVO na v2; a v1 não tinha.)

## Tempo (opcional no simulador)
- Se o tempo acabar, o servidor joga a **menor carta**; com pedido de truco pendente ou na mão de onze, ele **corre** por você.
- Estouros seguidos contam como W.O.; reconexão esgotada tira o jogador (W.O. ou outra pessoa assume a cadeira).
- Os Termos (8.3) preveem, conforme a mesa: Automático na cadeira do ausente, W.O. ou votação por substituto.
- Sair por vontade própria é W.O.
- Duração do relógio, reserva de reconexão e número de estouros: as fontes não dizem; aparecem na mesa. Definir no simulador.

## Informação
- Cada jogador vê só as próprias cartas, a vira e as cartas abertas na mesa (e, no 2x2, as do parceiro quando as regras da mesa preveem).
- Cartas cobertas: o adversário não vê o valor **(inferência)**.

## Fora do escopo agora
- 2x2 (duplas), sinais entre parceiros, Truco Mineiro (manilhas fixas 4♣, 7♥, A♠, 7♦; mão vale 2; pedidos 4, 8, 10, 12; mão de dez).

## A validar
- **Mostrar a mão depois que o adversário corre** (o Gustavo descreveu; a página de regras não cita; o cliente tem o evento `show-cards`). Manter como opção, só para quem ganhou.
- **Mão de onze: o adversário (com menos de 11) pode correr na própria vez?** A página não trata o caso. A regra geral permite correr na própria vez e só o 11 × 11 a exclui, então a leitura mais provável é que pode, e o outro lado marca 3.

## Estado do código (15/12/2026)
`plataforma/engine.js` (`paulista-1x1-v2.1`) implementa, com testes em `plataforma/teste.js`:
1. Mão de onze: quem tem 11 decide antes de qualquer carta; jogar vale 3, correr dá 1, sem truco.
2. 11 × 11: sem truco e sem correr; empate total repete a decisiva.
3. Correr na própria vez, sem pedido pendente (inclusive na mão de onze, valendo 3).
4. Carta coberta a partir da 2ª vaza; o adversário não vê o valor; duas cobertas empatam.
5. Relógio por jogada (opcional, só para o humano): menor carta, ou correr com pedido pendente e na decisão da mão de onze. O lance fica marcado como automático.
6. Semente com compromisso: as cartas de todas as mãos saem da semente, revelada e conferida no fim.

Não implementado: W.O. por estouros seguidos; cadeira assumida por outra pessoa; 2x2; Mineiro.
Decisões do simulador: quem ganhou uma mão sem mostrar as cartas (o outro correu) pode mostrar a mão; depois da decisão da mão de onze, abre quem era mão.
Partidas gravadas na v1 continuam legíveis (o motor tem um modo `legacy` só para o replay).
