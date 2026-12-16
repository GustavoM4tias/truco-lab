# Truco Lab — API do Mestre

Serve para um programa de fora jogar truco paulista 1x1 contra o Mestre. O programa cuida do baralho e conversa com o jogador (por voz, por exemplo); a API só diz o que o Mestre faz.

- **Endereço:** `https://truco-lab.vercel.app/api/mesa`
- **Formato:** HTTP com JSON. Não precisa de senha nem de chave.
- **Tempo de resposta:** cerca de 0,6 segundo por chamada. A primeira depois de um tempo parado pode levar uns 6 segundos.
- **Uso:** treino, estudo e baralho físico. Não é para consulta durante partida online contra outras pessoas.

## O que o seu programa precisa fazer
1. Embaralhar e dar as cartas: 1 vira, 3 para o jogador, 3 para o Mestre.
2. Avisar a API da vira e das 3 cartas **do Mestre**. As cartas do jogador nunca são enviadas antes de serem jogadas.
3. A cada lance do jogador, avisar a API. A resposta já traz o que o Mestre fez.
4. Repetir a partir do passo 1 a cada mão, até a resposta vir com `"fim": true`.

## Como escrever as cartas
Valor + naipe, sem espaço. Valores: `4 5 6 7 Q J K A 2 3`. Naipes: `o` ouros, `e` espadas, `c` copas, `p` paus.
Exemplos: `7c` (sete de copas), `Ap` (ás de paus), `3o` (três de ouros), `Qe` (dama de espadas).
Nas respostas as cartas voltam com o símbolo do naipe: `7♥`, `A♣`, `3♦`, `Q♠`.

## Chamadas
Todas são `POST` com `content-type: application/json`. Todas levam o `id` da mesa, menos a primeira.

| Quando | Corpo |
|---|---|
| Começar uma partida | `{"acao":"nova","apelido":"Fulano","comeca":"adversario"}` (`comeca`: quem é mão na 1ª mão, `adversario` ou `mestre`) |
| Começar cada mão | `{"id":"...","acao":"mao","vira":"7c","cartas":["3p","ae","4o"]}` (as 3 do Mestre) |
| Jogador jogou uma carta | `{"id":"...","acao":"carta","carta":"2c"}` |
| Jogador jogou coberta | `{"id":"...","acao":"carta","coberta":true}` (com `"carta"` junto, se quiser guardar qual era) |
| Jogador pediu truco, seis, nove ou doze | `{"id":"...","acao":"truco"}` |
| Jogador aceitou o pedido do Mestre | `{"id":"...","acao":"aceito"}` |
| Jogador correu do pedido | `{"id":"...","acao":"corro"}` |
| Jogador desistiu da mão | `{"id":"...","acao":"desisto"}` |
| Jogador vai jogar a mão de onze | `{"id":"...","acao":"vou"}` |
| Voltar o último lance | `{"id":"...","acao":"desfazer"}` |
| Contar cartas que o jogador não chegou a jogar (opcional, depois da mão) | `{"id":"...","acao":"revelar","cartas":["4p","5o"]}` |

Para só consultar a mesa, sem mudar nada: `GET /api/mesa?id=<id>`.

## O que volta
Sempre o mesmo objeto, com o estado da partida. Os campos que importam:

| Campo | O que é |
|---|---|
| `id` | Número da mesa. Guarde e mande em todas as chamadas seguintes. |
| `precisa` | O que a API espera agora: `mao` (mande a vira e as cartas da próxima mão), `jogada` (é a vez do jogador) ou `fim`. |
| `novidades` | O que aconteceu desde a última chamada, em ordem. É o que o programa deve falar. |
| `opcoes` | O que o jogador pode fazer agora: `carta`, `coberta`, `truco`, `aceito`, `corro`, `desisto`, `vou`. |
| `placar` | `{"adversario": 0, "mestre": 0}` |
| `vale` | Quanto a mão vale neste momento. |
| `pedido` | Pedido esperando resposta, se houver: `{"de":"mestre","valor":3}`. |
| `proximoPedido` | Para quanto o jogador pode subir (3, 6, 9 ou 12), ou `null`. |
| `vira`, `manilha` | Vira da mão e o valor que virou manilha. |
| `vazas` | Cartas jogadas em cada vaza e quem ganhou. |
| `proximaMao` | Aparece entre as mãos: número da próxima e quem é mão. |
| `fim`, `vencedor` | `true` e `mestre` ou `adversario` quando a partida acaba. |

Cada item de `novidades` tem:
- `quem`: `mestre`, `adversario` ou `null` (resultado de vaza, de mão ou da partida);
- `tipo`: `ordem` (lance do Mestre), `info` (lance do jogador), `vaza`, `mao`, `fim`;
- `texto`: frase pronta em português;
- `carta` e `coberta`: só quando o Mestre joga uma carta.

O `texto` dos lances do Mestre vem como instrução para quem segura as cartas dele ("Jogue o 3♣", "Peça truco!"). Para narrar a um jogador, use `quem`, `tipo` e `carta` e monte a frase do seu jeito ("Mestre jogou três de paus").

## Exemplo
Começa a partida:
```
POST /api/mesa
{"acao":"nova","apelido":"Exemplo","comeca":"adversario"}
```
```
{"id":"3243d3ae03","placar":{"adversario":0,"mestre":0},"precisa":"mao","fim":false,
 "proximaMao":{"numero":1,"quemEMao":"adversario"}}
```
Dá as cartas da mão:
```
{"id":"3243d3ae03","acao":"mao","vira":"7c","cartas":["3p","ae","4o"]}
```
```
{"precisa":"jogada","vira":"7♥","manilha":"Q","vale":1,"opcoes":["carta","truco","desisto"],"novidades":[]}
```
O jogador joga o dois de copas:
```
{"id":"3243d3ae03","acao":"carta","carta":"2c"}
```
```
{"precisa":"jogada","opcoes":["carta","coberta","truco","desisto"],
 "novidades":[
  {"quem":"adversario","tipo":"info","texto":"Exemplo jogou 2♥"},
  {"quem":"mestre","tipo":"ordem","carta":"3♣","coberta":false,"texto":"Jogue o 3♣"},
  {"quem":null,"tipo":"vaza","texto":"1ª vaza: Mestre"},
  {"quem":"mestre","tipo":"ordem","carta":"A♠","coberta":false,"texto":"Jogue o A♠"}]}
```
(As respostas acima estão encurtadas; a de verdade traz todos os campos da tabela.)

## Erros
A resposta vem com `{"erro":"..."}` e nada é gravado. Os comuns:
- `400`: lance que não vale agora, carta repetida ou escrita errada. A mensagem diz o motivo e, quando dá, as opções válidas.
- `404`: mesa não encontrada (`id` errado).
- `503`: banco fora do ar. Tente de novo.

## Bom saber
- A partida fica gravada no site com o apelido informado e entra no estudo do Mestre.
- Nesta API o Mestre não usa a memória de partidas anteriores do jogador; no site, usa.
- Jogando direto no site com a opção "Leitura e narração" ligada, nada disso é necessário: o Mestre roda no próprio navegador e responde na hora.
