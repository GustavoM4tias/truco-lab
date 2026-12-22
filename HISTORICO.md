# Truco Lab: histórico e métricas

Resumo de tudo o que foi feito no Mestre, de 15 a 22/12/2026. **No ar: versão 12.1** (a 12 com dois acertos), desde 22/12/2026, 20h18. A 12 exata está na etiqueta `mestre-12`.

## Resultado por versão (partidas reais pela API)

Só partidas terminadas, sem as mesas de teste. "Faixa provável" é onde o aproveitamento verdadeiro deve estar (95%): com poucas partidas ela é larga e o número engana. As versões 4, 6, 14, 15 e 19 não têm partida real terminada.

| Versão | Partidas | Vitórias | % | Faixa provável | Mãos | Pede truco | Correm dele | Ganha quando pagam | Corre do truco | Ganha quando paga | Saldo em mãos de 6+ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 3 | 60% | 23–88 | 47 | 45% | 62% | 63% | 43% | 50% | -12 |
| 2 | 25 | 15 | 60% | 41–77 | 286 | 28% | 63% | 62% | 60% | 49% | +63 |
| 3 | 4 | 2 | 50% | 15–85 | 65 | 25% | 69% | 60% | 55% | 60% | 0 |
| 5 | 10 | 5 | 50% | 24–76 | 128 | 34% | 68% | 43% | 73% | 56% | +3 |
| 7 | 6 | 3 | 50% | 19–81 | 65 | 22% | 64% | 80% | 72% | 60% | +21 |
| 8 | 46 | 31 | 67% | 53–79 | 573 | 35% | 68% | 61% | 58% | 46% | +93 |
| 9 | 5 | 4 | 80% | 38–96 | 54 | 31% | 41% | 70% | 79% | 75% | +27 |
| 10 | 25 | 14 | 56% | 37–73 | 332 | 26% | 61% | 71% | 66% | 47% | +3 |
| 11 | 58 | 31 | 53% | 41–66 | 768 | 26% | 65% | 56% | 72% | 51% | +6 |
| 12 | 206 | 128 | 62% | 55–68 | 2595 | 27% | 65% | 66% | 63% | 42% | +336 |
| 13 | 117 | 60 | 51% | 42–60 | 1526 | 25% | 72% | 67% | 66% | 44% | +132 |
| 16 | 2 | 1 | 50% | 9–91 | 24 | 83% | 75% | 20% | 67% | 0% | -6 |
| 17 | 11 | 5 | 45% | 21–72 | 140 | 32% | 60% | 44% | 79% | 64% | 0 |
| 18 | 27 | 19 | 70% | 52–84 | 298 | 30% | 62% | 68% | 57% | 54% | +108 |
| 20 | 17 | 9 | 53% | 31–74 | 182 | 42% | 59% | 58% | 51% | 39% | -21 |
| 20.1 | 9 | 4 | 44% | 19–73 | 72 | 36% | 69% | 63% | 42% | 43% | -39 |
| 21 | 15 | 11 | 73% | 48–89 | 186 | 30% | 56% | 67% | 74% | 57% | +21 |
| 21.1 | 6 | 3 | 50% | 19–81 | 78 | 17% | 69% | 75% | 73% | 43% | +12 |
| 21.2 | 9 | 5 | 56% | 27–81 | 80 | 15% | 58% | 60% | 52% | 50% | -15 |
| 21.3 | 24 | 12 | 50% | 31–69 | 304 | 15% | 52% | 82% | 67% | 50% | +42 |

As mesmas contas, com mais campos, ficam em `metricas-versoes.json`. Para atualizar: `node ml/metricas.js`. A 12.1 aparece em linha própria.

## O que mudou em cada versão

| Versão | Data | O que mudou | Desfecho |
|---|---|---|---|
| 1 a 11 | 15 a 18/12 | Tabela de estratégia treinada jogando contra si mesma, mais regras tiradas das partidas reais | Base da 12 |
| **12** | 19/12 | Mão de onze pela conta das cartas, não corre de truco com 65% ou mais, saída da 1ª vaza pela conta | **62% em 206 partidas** |
| 13 | 20/12 | Só aumenta para 6 ou mais com mão forte, menos truco fraco | Caiu para 51% em 117 partidas |
| 14 | 21/12 | Base da 12, sem correr de aumento com mão forte | Trocada no mesmo dia |
| 15 a 17 | 21/12 | Mestre por conta, sem tabela e sem sorteio | Pouco resultado, retiradas |
| 18 | 21/12 | Volta às regras da 14 | 70%, mas só 27 partidas |
| 19 | 22/12 | Aumento para 6 ou mais aprendido nas mesas reais | Trocada antes de ter partidas |
| 20 e 20.1 | 22/12 | Estratégia nova, treinada contra pessoas simuladas | 13 em 26, com perdas grandes em mãos de 6 ou mais |
| **12.1** | 22/12 | A 12 com dois acertos medidos em mãos reais | **No ar** |
| 21 a 21.3 | 22/12 | Motor novo: estima as cartas do adversário e simula cada lance | 31 em 54; a 21.3 fez 12 em 24 |

## Versão 12.1: como foi testada

Sem adversário simulado: só mãos reais já gravadas. A primeira metade das partidas da 12 serviu para descobrir; a segunda metade e as versões de mesma lógica (1 a 14, 18 e 19), para conferir. Critério fixado antes: ajudar nos dois grupos, margem de erro do total sem cruzar o zero e 20 casos ou mais. Números em pontos de chance de ganhar a partida, por caso.

| Situação | Descoberta | Conferência | Total | Decisão |
|---|---|---|---|---|
| Pagar truco com a última carta na mesa, conta de 65% a 80%, contra correr | −8,8 ±3,5 | −2,3 ±3,9 | −3,9 ±3,1 (96 casos) | Entrou (`pm3`): paga menos |
| O mesmo, com 80% ou mais | +1,0 ±12,8 | +2,4 ±6,2 | +2,2 ±5,6 (50) | Fica como era |
| Pagar aumento para 6+ com conta de 80% ou mais, contra correr | +30,8 ±16,9 | +27,1 ±10,0 | +27,9 ±8,6 (74) | Entrou (`p6`): não corre mais |
| Truco abrindo a 3ª vaza com conta abaixo de 50%, contra não pedir | −2,3 ±8,1 | −0,4 ±3,7 | −0,9 ±3,6 (82) | Não provado, não entrou |
| Truco com a mão já perdida, contra perder a mão | +3,3 ±4,4 | +5,2 ±2,4 | +4,8 ±2,1 (121) | Dá lucro, fica |
| Aumentar para 6+ com conta abaixo de 50% | – | – | só 5 casos | Sem dados, não entrou |

**Ressalva:** no primeiro item, a conferência sozinha aponta para o mesmo lado, mas não basta para provar.

**Resto igual:** 29.468 comparações nas partidas da 12, 86 diferenças, todas dos dois tipos acima; dá cerca de 1 decisão a cada 10 partidas. Ganho esperado: perto de 1 ponto de aproveitamento, pequeno demais para se ver em poucas partidas. As 629 mesas antigas refazem idênticas.

Programas: `ml/colher-decisoes.js`, `ml/julgar-correcao.js`, `ml/comparar-motores.js`.

## O que aprendemos

1. **Teste simulado não garante resultado real.** Da 13 em diante, versões que iam bem ou empatavam nos testes não superaram a 12 com gente.
2. **Trocar de versão antes de juntar partidas impede de saber o que funcionou.** Só a 12 e a 13 têm mais de 100 partidas.
3. **Frear demais o truco também custa.** A 21.3 pediu primeiro em 15% das mãos, contra 27% da 12, e parece ter ganhado menos nas mãos fortes (só 43 mãos).
4. **Defeito da linha 21:** o adversário simulado jogava fora a carta que ganhava a mão, e o Mestre pagava 6 e 9 contando com isso. Corrigido na 21.3. Os testes não viram porque usavam a mesma rede.
5. **Mais treino da tabela não melhorou:** o treino com 1,72 bilhão de mãos empatou com o de 185 milhões.

## Onde está o que foi retirado

| O quê | Onde |
|---|---|
| Site com a 21.3 e todos os motores | etiqueta `arquivo-site-21.3` |
| Programas de treino e teste, redes e relatório completo (`RELATORIO-TREINO.md`) | etiqueta `arquivo-estudo-21.3` |
| Tudo isso mais as partidas com os lances | `arquivo/truco-lab-ate-21.3.zip`, só no computador, porque o repositório é público |
| Mestre 12 exato | etiqueta `mestre-12` |
| Partidas jogadas | banco do site |
