# Truco Lab — plano de coleta e análise de dados

Objetivo: aprender, na prática, como se monta um estudo de aprendizado de máquina, criando um bot de truco paulista 1x1 que ganhe a maioria das partidas. O truco é o exemplo; o método é o mesmo de qualquer estudo com dados (seção 8).

O bot treina e joga **só no Truco Lab**. Nenhum programa roda dentro da Naipe (ver `ANALISE-NAIPE.md`).

## 1. Onde fica cada coisa

| Caminho | O que é | Quem escreve |
|---|---|---|
| `REGRAS.md` | Especificação das regras | nós |
| `plataforma/engine.js` | Motor: aplica as regras, sorteia pela semente, registra tudo | código |
| `plataforma/bots.js` | Bots de perfil fixo (adversários de treino e linha de base) | código |
| `plataforma/analise.js` | Do registro bruto à tabela de decisões e aos perfis | código |
| `servidor.js` + `Iniciar Truco Lab.bat` | Abre a plataforma e grava as partidas em disco | código |
| `dados/partidas.jsonl` | **Bruto**: partidas suas e partidas assistidas, uma por linha | a plataforma |
| `dados/selfplay/*.jsonl` | **Bruto**: partidas simuladas bot × bot | simulação |
| `dados/derivados/` | **Derivado**: `decisoes.csv` e `RELATORIO.md` | `ml/relatorio.js` |
| `ml/torneio.js` | Todos os bots contra todos | código |

Regra de ouro: o **bruto nunca é editado**. Tudo em `derivados/` pode ser apagado e gerado de novo.

## 2. O caminho do dado

```
partida jogada ─► registro bruto ─► limpeza ─► tabela de decisões ─► perfis ─► modelo ─► avaliação
   (motor)        (.jsonl)        (replay)        (.csv)          (análise)   (treino)   (torneio)
```

1. **Registro bruto.** Cada partida guarda: semente e compromisso, versão das regras, quem jogou (humano ou qual bot e qual versão dos parâmetros), e, por mão, as cartas dos dois lados, a vira e cada evento em ordem (carta jogada, coberta ou não, pedido, aceite, corrida, tempo da decisão, se foi o relógio).
2. **Limpeza.** Cada partida é **refeita no motor**, lance por lance. Se um lance gravado for ilegal ou o resultado não bater, a partida é marcada como corrompida e fica de fora. Também saem as repetidas (mesmo id). As partidas das regras antigas (v1) ficam separadas, porque foram jogadas com outras regras. As abandonadas entram nas decisões, mas não na conta de vitórias.
3. **Tabela de decisões.** Uma linha por decisão (seção 3).
4. **Perfis.** Estatísticas por jogador calculadas sobre a tabela (seção 4).
5. **Modelo e avaliação.** Seções 6 e 7.

## 3. A tabela de decisões (`decisoes.csv`)

Cada linha responde: *o que o jogador sabia, o que ele fez, e o que aconteceu depois*.

| Grupo | Colunas | Uso |
|---|---|---|
| Identificação | `partida`, `regras`, `origem`, `mao_no`, `seq`, `jogador`, `quem`, `tipo_jogador`, `adversario` | filtrar e agrupar; nunca entram no modelo |
| **Atributos** (o que ele sabia) | `fase`, `especial`, `placar_eu`, `placar_adv`, `sou_mao`, `vaza`, `abre_vaza`, `res_vazas`, `vale`, `pedido`, `pode_pedir`, `c1` `c2` `c3`, `n_manilhas`, `p_ganhar`, `carta_adv` | **entrada** do modelo |
| **Ação** (o que ele fez) | `acao`, `carta`, `carta_pos`, `coberta` | o que o modelo aprende a escolher |
| Contexto da ação | `ms`, `auto` | qualidade do dado (relógio, demora) |
| **Rótulos** (o que aconteceu depois) | `ganhou_mao`, `pontos_mao`, `ganhou_partida` | o que queremos maximizar |
| **Oculto** | `oculto_adv_c1..c3` | só para análise. Usar como entrada seria **vazamento**: o modelo aprenderia com o que não vai ter na hora do jogo |

Notas:
- Força das cartas: 0 a 9 para 4, 5, 6, 7, Q, J, K, A, 2, 3; 10 a 13 para as manilhas (♦ ♠ ♥ ♣). `carta_adv = -1` é carta coberta.
- `p_ganhar` é a chance de ganhar a mão, estimada só com as cartas do jogador e a mesa. É um **atributo construído**: resume as cartas num número.
- `res_vazas`: V (ganhei), D (perdi), E (empate), na ordem das vazas já jogadas.

## 4. Perfis: comportamento medido, não rótulo

Um perfil não é um nome ("blefador"). É um conjunto de taxas medidas:

| Medida | Pergunta |
|---|---|
| Pede truco | Das vezes em que podia pedir, quantas pediu? |
| Blefe | Dos pedidos, quantos com menos de 40% de chance de ganhar? |
| Pede com mão forte | Com 70% ou mais, quantas vezes pediu? |
| Aceita / corre / aumenta | Como responde a um pedido? |
| Abre com a maior | Na 1ª vaza, garante com a carta mais forte? |
| Armadilha | Com mão forte, entrega a 1ª vaza de propósito? |
| Coberta | Da 2ª vaza em diante, esconde a carta? |
| Joga a mão de onze | Com 11 pontos, joga ou corre? |

Próximos passos nos perfis: (a) abrir cada taxa por situação (placar na frente ou atrás, vaza, valor da mão); (b) agrupar jogadores parecidos (clusterização) quando houver vários humanos ou muitos bots; (c) usar o perfil do adversário como atributo do modelo.

**Outliers.** A aba Dados lista os lances que contrariam a força da mão (aceitar com mão muito fraca, correr com mão forte, demora fora do normal, lance do relógio). Um outlier pode ser blefe, erro ou clique errado. Ele não é apagado: fica marcado, e a decisão de excluir é tomada por regra escrita, antes de olhar o resultado.

## 5. Fontes de dados

| Fonte | Volume | Para que serve | Cuidado |
|---|---|---|---|
| Você × bots | dezenas a centenas de partidas | o seu perfil; teste final do modelo | pouco dado: os intervalos são largos |
| Self-play (bot × bot) | milhares por minuto | treinar e comparar | os bots de hoje têm números inventados; o modelo aprende o mundo deles |
| Pedido LGPD à Naipe | as suas partidas reais | checar o sorteio; seu perfil contra pessoas | pode vir sem as cartas dos adversários; regras de mesa 2x2 não servem para o 1x1 |

## 6. Etapas do estudo

| Etapa | O que fazemos | Pronto quando |
|---|---|---|
| **E0. Base** (feita) | Motor v2, semente conferível, registro bruto, tabela de decisões, perfis, relatório | testes do motor, dos bots e da análise passam |
| **E1. Coleta** | Você joga 30+ partidas contra bots variados; torneio de self-play com 1.000+ por confronto | o seu perfil aparece com intervalos úteis |
| **E2. Perfis** | Taxas por situação; comparar você com os bots; calibrar os bots para se parecerem com jogadores reais | cada perfil é distinguível dos outros pelos dados |
| **E3. Primeiro modelo (supervisionado)** | Prever uma decisão só: "aceitar ou correr de um truco?". Regressão logística e árvore, com treino e teste separados **por partida** | acerta mais que a regra fixa do bot e sabemos por quê |
| **E4. Modelo que joga (self-play)** | O modelo joga contra si mesmo e contra os perfis e melhora por repetição (aprendizado por reforço ou CFR, o método do pôquer) | ganha de todos os perfis com intervalo acima de 50% |
| **E5. Adaptação** | O modelo estima o perfil do adversário durante a partida e ajusta a resposta | ganha mais de um perfil conhecido do que o modelo sem adaptação |
| **E6. Teste contra você** | Série longa, com o número de partidas definido antes | resultado com intervalo de confiança, sem "só mais uma" |

## 7. Como saber se um bot é melhor

- **Nunca por uma partida.** O truco tem muita sorte. Use o intervalo de confiança de 95%: se ele cruza 50%, não dá para dizer quem é melhor.
- Com 200 partidas o intervalo tem cerca de ±7 pontos; com 1.000, ±3; com 5.000, ±1,4.
- **Mesmas cartas para os dois.** Como as cartas saem da semente, dá para repetir as mesmas mãos trocando os jogadores de cadeira. Isso tira boa parte da sorte da comparação. (A fazer no `torneio.js`.)
- **Treino e teste separados.** O modelo é avaliado em partidas que nunca viu, com sementes novas.
- **Linha de base.** Todo modelo novo é comparado com o melhor bot atual.
- **Regra escrita antes.** Quantas partidas, qual medida e qual limiar são decididos antes de rodar.


## 8. O mesmo método em outro tema (ex.: clínica médica)

| No truco | Num estudo clínico |
|---|---|
| Partida / mão | Paciente / atendimento |
| Registro bruto dos eventos | Prontuário como foi escrito |
| Replay no motor para validar | Checagem de consistência (datas, unidades, valores impossíveis) |
| Versão das regras (v1 × v2) | Versão do protocolo ou do critério diagnóstico |
| Atributos no momento da decisão | Sinais, sintomas e exames disponíveis na hora da conduta |
| Rótulo (ganhou a mão) | Desfecho confirmado depois |
| Colunas `oculto_*` (vazamento) | Exame pedido **por causa** do diagnóstico, usado para "prever" o diagnóstico |
| Outlier (blefe ou erro?) | Valor extremo: caso raro ou erro de digitação? |
| Treino e teste separados por partida | Separados por paciente, nunca por consulta |
| Intervalo de confiança da vitória | Intervalo de sensibilidade e especificidade |
| Linha de base (melhor bot atual) | Prevalência e o critério clínico atual |

## 9. O que ainda é palpite

- Os números dos perfis em `bots.js` (`perfis-v0.2`).
- Os cortes de 40% (blefe) e 70% (mão forte).
- `p_ganhar` supõe que os dois jogam "a maior para abrir, a menor que ganha para responder". É uma medida de força da mão, não a jogada ótima.
- Regras marcadas como "a validar" e "(inferência)" no `REGRAS.md`.

## 10. Coleta 1: dez partidas do Gustavo (roteiro)

Configuração igual em todas: sem relógio, velocidade normal, jogar até o fim (sem abandonar).

| # | Adversário | Quem é mão na primeira |
|---|---|---|
| 1 | Estrategista | Você |
| 2 | Certinho | Bot |
| 3 | Blefador | Você |
| 4 | Maluco | Bot |
| 5 | Medroso | Você |
| 6 | Medroso | Bot |
| 7 | Maluco | Você |
| 8 | Blefador | Bot |
| 9 | Certinho | Você |
| 10 | Estrategista | Bot |

- Dois jogos contra cada perfil, um abrindo e um não, na ordem espelhada: assim o cansaço e o aprendizado ao longo da série não pesam mais sobre um bot do que sobre outro.
- Limite conhecido: você vê o nome do bot e pode ajustar o jogo por isso. Numa coleta futura, vale um modo "adversário surpresa".
- Depois da série: `node ml/relatorio.js` (ou a aba Dados) para o seu perfil, e `node ml/torneio.js 1000` para os bots entre si.
