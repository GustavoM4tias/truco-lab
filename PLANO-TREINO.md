# Plano da bateria de treino 1 (executado em 15/12/2026 — resultado em RELATORIO-TREINO.md)

Meta: um bot ("Mestre") que ganhe da maioria dos perfis e que você sinta dificuldade de vencer.
Nada aqui roda antes do seu OK. Tudo roda só neste computador.

## 1. O que as suas 10 partidas mostraram (15/12/2026, 137 mãos, 738 decisões)

Fonte: `node ml/diagnostico.js`.

| Medida | Você | Leitura |
|---|---|---|
| Partidas | 6 de 10 | 117 pontos contra 91 |
| Pede truco | 13% das chances (33 de 248) | pede pouco |
| Pede com mão forte (70%+) | 33% | costuma esconder a mão boa |
| Blefe (pedido com menos de 40%) | 18% dos pedidos | blefa pouco |
| Resposta a pedido (41) | aceita 34%, corre 59%, aumenta 7% | aceita com 75% de chance em média |
| Abre a 1ª vaza com a maior | 82% | garante a primeira |
| Correu da mão sem pedido | 17 vezes | larga mão fraca cedo |
| Mão de onze | jogou 5 de 17 (29%) | muito cauteloso com 11 |
| Tempo por decisão | 1,4 s (mediana) | joga rápido |

O que os bots fizeram de errado:
1. **Correm demais.** De 36 pedidos seus, correram de 28. Com 40% a 60% de chance de ganhar, correram 6 de 8 vezes. A conta diz outra coisa: correr de um truco custa 1 ponto certo; aceitar arrisca 3 para ganhar 3. Vale aceitar a partir de **33%** de chance. Você fez 27 pontos só com bot correndo.
2. **São previsíveis.** Abrem sempre com a maior carta e quase nunca armam armadilha.
3. **Erro provável de lógica:** 1 caso em que o bot tinha a vitória garantida na 3ª vaza e não pediu (Certinho, mão 6).
4. O caso "joguei um 4 e ele correu" não apareceu na forma estrita (correr de um pedido tendo carta que ganhava da carta na mesa: 0 em 36). Se você lembrar da partida, eu olho a mão exata no Histórico.

## 2. Como as cartas dos dois lados entram

- **No treino e na análise**, eu uso as duas mãos: para saber quem ganharia, se um pedido era blefe e quanto cada escolha rendeu. É o "gabarito".
- **Na hora de jogar**, o bot recebe só as cartas dele, a vira e a mesa. Isso é garantido pelo motor (`viewFor`), não por promessa.

## 3. As três camadas do bot novo

| Camada | O que é | Aprende com dados? |
|---|---|---|
| **1. Certezas** | Quando dá para provar o resultado (vitória ou derrota garantida), a jogada é calculada, não adivinhada: nunca corre com vitória certa, sempre pede com vitória certa, nunca paga com derrota certa. | Não. É aritmética. |
| **2. Conta da aposta** | Compara o risco com o ganho de cada pedido (aceitar truco a partir de 33%, seis a partir de ~38%, e assim por diante) e considera o placar da partida. | Não, mas usa a chance estimada. |
| **3. Estratégia aprendida** | Para o resto (quando blefar, quando esconder mão forte, que carta abrir), o bot aprende jogando contra si mesmo. | Sim. É o treino. |

## 4. O treino (camada 3): arrependimento por repetição

Método: **CFR** (minimização de arrependimento), o mesmo das IAs de pôquer.
1. O bot joga uma mão contra si mesmo.
2. Em cada decisão, ele calcula quanto cada ação alternativa teria rendido a mais ou a menos (o "arrependimento"). Aqui entram as cartas dos dois lados.
3. Ele passa a escolher com mais frequência as ações de que mais se arrependeu de não ter feito.
4. Repete milhões de vezes. A média das escolhas converge para uma estratégia que **não pode ser explorada**: inclui blefar na frequência certa e pagar na frequência certa.

O resultado é uma tabela: "nesta situação, peça truco 22% das vezes e jogue a maior 78%". As situações são agrupadas por força das cartas, vaza, quem abriu, resultado das vazas e estado da aposta.

**Plano B, garantido:** em paralelo, uma busca evolutiva ajusta os 9 números do bot atual (já com as camadas 1 e 2). A cada geração, os melhores contra a população sobrevivem e geram variações. É mais simples e sempre melhora, mas fica limitada ao molde do bot atual.

## 5. Contra quem ele treina e é medido

- **Grade de perfis:** 25 bots (5 níveis de agressividade × 5 de blefe), mais variações de cautela e armadilha.
- **Clone do Gustavo:** um bot com as suas taxas medidas (seção 1). É uma referência humana, não o alvo único.
- **Os 5 bots antigos**, como linha de base.

O seu perfil entra como **um** adversário entre ~30. Assim o bot não aprende a ganhar só de você.

## 6. A bateria de 1 hora

| Fase | Tempo | O que roda | Volume estimado |
|---|---|---|---|
| A. Mapa dos perfis | 8 min | Todos contra todos na grade + clone | ~900 mil partidas |
| B1. CFR | 35 min | Self-play com arrependimento | ~50 a 100 milhões de mãos |
| B2. Evolução (plano B) | os mesmos 35 min, em 2 núcleos | ~40 gerações | ~1,5 milhão de partidas |
| C. Prova final | 12 min | Candidatos × todos os perfis, sementes novas, cartas espelhadas | ~1 milhão de partidas |
| D. Relatório | 5 min | Tabelas e leitura | — |

- **Máquina:** 8 núcleos; uso 6 e deixo 2 livres. Velocidade medida: 330 partidas/s por núcleo.
- **Disco:** gravo só contadores, as tabelas de estratégia e uma amostra de 20 mil partidas. Teto de **500 MB** (há 80 GB livres). Gravar tudo daria ~40 GB, por isso não gravo.
- **Memória:** há pouca livre (2,9 GB). Cada processo fica abaixo de 300 MB.
- A pasta fica em `dados/treino-1/`. Pode ser apagada e refeita com a mesma semente.

## 7. Como saber se deu certo

Critérios escritos antes de rodar:
1. **Zero erros de lógica** na prova final (camada 1).
2. Ganha de **cada um** dos ~30 perfis com o limite inferior do intervalo de 95% acima de 50%.
3. Ganha do clone do Gustavo em pelo menos 55% das partidas.
4. Só o bot que passar nos três vira o "Mestre" na plataforma. Se o CFR não passar, entra o do plano B; se nenhum passar, eu digo isso e mostro onde falhou.

## 8. O que esperar contra você

- O truco tem muita sorte. Um bot claramente melhor ganha algo como **55% a 65%** das partidas de um bom jogador, não 90%.
- Em 10 partidas você ainda pode ganhar 5 ou 6. Para provar que ele é melhor que você, são necessárias 50 a 100 partidas.
- O que deve mudar na sensação: ele para de correr de graça, paga blefe, blefa de volta e não erra conta.

## 9. Fora desta bateria

- Adaptação ao adversário durante a partida (identificar o perfil e ajustar): bateria 2, depois de existir um bot base forte.
- Layout, inclusive no celular: depois dos testes, como combinado.
