# Truco Lab — API do jogador

Serve para um programa ou pessoa de fora jogar truco paulista 1x1 com o jogador da plataforma. Quem chama cuida do baralho e informa os lances do adversário; a API diz o que o jogador faz.

**Quem é quem neste documento:**
- **Jogador** é o lado da plataforma, o que a API controla.
- **Adversário** é quem está do outro lado da mesa.

Nos dados que vão e voltam, os nomes são os mesmos: `jogador` e `adversario`.

- **Endereço:** `https://truco-lab-production.up.railway.app/api/mesa`
- **Formato:** HTTP com JSON. Não precisa de senha nem de chave.
- **Uso:** treino, estudo e baralho físico. Narração de partidas e acessibilidade.

## O que se precisa fazer
1. Embaralhar e dar as cartas: 1 vira, 3 para o adversário, 3 para o jogador.
2. Avisar a API da vira e das 3 cartas **do jogador**. As cartas do adversário nunca são enviadas antes de serem jogadas.
3. A cada lance do adversário, avisar a API. A resposta já traz o que o jogador fez.
4. Repetir a partir do passo 1 a cada mão, até a resposta vir com `"fim": true`.

## Como escrever as cartas
Valor + naipe, sem espaço. Valores: `4 5 6 7 Q J K A 2 3`. Naipes: `o` ouros, `e` espadas, `c` copas, `p` paus.
Exemplos: `7c` (sete de copas), `Ap` (ás de paus), `3o` (três de ouros), `Qe` (dama de espadas).
Nas respostas as cartas voltam com o símbolo do naipe: `7♥`, `A♣`, `3♦`, `Q♠`.

## Chamadas
Todas são `POST` com `content-type: application/json`. Todas levam o `id` da mesa, menos a primeira.

| Quando | Corpo |
|---|---|
| Começar uma partida | `{"acao":"nova","apelido":"Ana","jogador":"Gustavo","comeca":"adversario"}` (`apelido`: nome do adversário; `jogador`: nome do jogador nos textos, opcional; `comeca`: quem é mão na 1ª mão, `adversario` ou `jogador`) |
| Começar cada mão | `{"id":"...","acao":"mao","vira":"7c","cartas":["3p","ae","4o"]}` (as 3 do jogador) |
| Adversário jogou uma carta | `{"id":"...","acao":"carta","carta":"2c"}` |
| Adversário jogou coberta | `{"id":"...","acao":"carta","coberta":true}` (com `"carta"` junto, se quiser guardar qual era) |
| Adversário pediu truco, seis, nove ou doze | `{"id":"...","acao":"truco"}` |
| Adversário aceitou o pedido do jogador | `{"id":"...","acao":"aceito"}` |
| Adversário correu do pedido | `{"id":"...","acao":"corro"}` |
| Adversário desistiu da mão | `{"id":"...","acao":"desisto"}` |
| Adversário vai jogar a mão de onze | `{"id":"...","acao":"vou"}` |

Para só consultar a mesa, sem mudar nada: `GET /api/mesa?id=<id>`.

## O que volta
Sempre o mesmo objeto, com o estado da partida. Os campos que importam:

| Campo | O que é |
|---|---|
| `id` | Número da mesa. Guarde e mande em todas as chamadas seguintes. |
| `precisa` | O que a API espera agora: `mao` (mande a vira e as cartas da próxima mão), `jogada` (é a vez do adversário) ou `fim`. |
| `novidades` | O que aconteceu desde a última chamada, em ordem. É o que o programa deve falar. |
| `opcoes` | O que o adversário pode fazer agora: `carta`, `coberta`, `truco`, `aceito`, `corro`, `desisto`, `vou`. |
| `placar` | `{"adversario": 0, "jogador": 0}` |
| `vale` | Quanto a mão vale neste momento. |
| `pedido` | Pedido esperando resposta, se houver: `{"de":"jogador","valor":3}`. |
| `proximoPedido` | Para quanto o adversário pode subir (3, 6, 9 ou 12), ou `null`. |
| `vira`, `manilha` | Vira da mão e o valor que virou manilha. |
| `vazas` | Cartas jogadas em cada vaza e quem ganhou. |
| `cartasDoJogador` | Cartas que o jogador ainda tem na mão. |
| `proximaMao` | Aparece entre as mãos: número da próxima e quem é mão. |
| `fim`, `vencedor` | `true` e `jogador` ou `adversario` quando a partida acaba. |

Cada item de `novidades` tem:
- `quem`: `jogador`, `adversario` ou `null` (resultado de vaza, de mão ou da partida);
- `tipo`: `ordem` (lance do jogador), `info` (lance do adversário), `vaza`, `mao`, `fim`;
- `texto`: frase pronta em português;
- `carta` e `coberta`: só quando o jogador joga uma carta.

O `texto` dos lances do jogador vem como instrução para quem segura as cartas dele ("Jogue o 3♣", "Peça truco!"). Para narrar a partida, use `quem`, `tipo` e `carta` e monte a frase do seu jeito ("O jogador jogou três de paus").

## Exemplo: uma mão inteira
Gustavo é o jogador e Ana é a adversária. A vira é o 5 de ouros, então a manilha é o 6. Gustavo recebeu 3 de espadas, 6 de paus e rei de copas.
Abaixo, só os campos principais de cada resposta.

**1. Começa a partida. Ana é mão.**
```
Envia:  {"acao":"nova","apelido":"Ana","jogador":"Gustavo","comeca":"adversario"}
Volta:  {"id":"a1b2c3d4e5","precisa":"mao","placar":{"adversario":0,"jogador":0}}
```

**2. Cartas dadas: informa a vira e as 3 de Gustavo.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"mao","vira":"5o","cartas":["3e","6p","kc"]}
Volta:  {"precisa":"jogada","vale":1,"opcoes":["carta","truco","desisto"]}
```

**3. Ana joga o ás de espadas.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"carta","carta":"ae"}
Volta:  {"precisa":"jogada","vale":1,"opcoes":["carta","coberta","truco","desisto"],
         "novidades":["Ana jogou A♠","Jogue o K♥","1ª vaza: Ana"]}
```
Gustavo respondeu com o rei de copas e perdeu a primeira vaza.

**4. Ana pede truco.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"truco"}
Volta:  {"precisa":"jogada","vale":3,"opcoes":["carta","coberta","desisto"],
         "novidades":["Ana pediu TRUCO","Aceite — a mão vale 3"]}
```
Gustavo aceitou.

**5. Ana joga o dois de paus.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"carta","carta":"2p"}
Volta:  {"precisa":"jogada","vale":3,"pedido":{"de":"jogador","valor":6},
         "opcoes":["truco","aceito","corro"],
         "novidades":["Ana jogou 2♣","Peça SEIS! (vale 6)"]}
```
Antes de responder à carta, Gustavo pediu seis. Ana precisa decidir.

**6. Ana aceita.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"aceito"}
Volta:  {"precisa":"jogada","vale":6,"opcoes":["carta","coberta","truco","desisto"],
         "novidades":["Ana aceitou — vale 6","Jogue o 3♠","2ª vaza: Gustavo","Jogue o 6♣"]}
```
Gustavo ganhou a segunda vaza com o três e já abriu a terceira com o 6 de paus, que é o zap.

**7. Ana joga o valete de ouros.**
```
Envia:  {"id":"a1b2c3d4e5","acao":"carta","carta":"jo"}
Volta:  {"precisa":"mao","placar":{"adversario":0,"jogador":6},
         "proximaMao":{"numero":2,"quemEMao":"jogador"},
         "novidades":["Ana jogou J♦","3ª vaza: Gustavo","Gustavo levou 6 pontos · placar Ana 0 × 6 Gustavo"]}
```
A mão acabou: 6 pontos para Gustavo.

**8. Próxima mão.** `precisa` voltou a ser `mao`: dá as cartas de novo e repete a partir do passo 2. Segue assim até a resposta vir com `"fim": true` e o `vencedor`.

Regra prática: olhe sempre o `precisa` e o `opcoes` da última resposta. Eles dizem o que enviar em seguida.

(Nas respostas de verdade, cada item de `novidades` vem completo, com `quem`, `tipo` e `texto`; aqui aparece só o texto.)

## Erros
A resposta vem com `{"erro":"..."}` e nada é gravado. Os comuns:
- `400`: lance que não vale agora, carta repetida ou escrita errada. A mensagem diz o motivo e, quando dá, as opções válidas.
- `404`: mesa não encontrada (`id` errado).
- `503`: banco fora do ar. Tente de novo.

## Bom saber
- A partida fica gravada no site com o apelido informado e entra no estudo da plataforma.
- O jogador lê o comportamento do adversário só durante a própria partida; não traz nada de partidas anteriores.
- Lance informado vale: não existe desfazer. Confira antes de enviar.
- As cartas do adversário só entram quando são jogadas na mesa. As que ele não jogou nunca são informadas.
