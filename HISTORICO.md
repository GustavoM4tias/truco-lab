# Truco Lab: histórico e métricas

Resumo de tudo o que foi feito no Mestre, de 15 a 22/12/2026. **No ar: versão 12**, idêntica à original (commit `0aa807e`), desde a noite de 22/12/2026, por decisão do Gustavo.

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

As mesmas contas, com mais campos, ficam em `metricas-versoes.json`. Para atualizar: `node ml/metricas.js`. A linha da 12 passa a somar as partidas antigas e as novas.

## O que mudou em cada versão

| Versão | Data | O que mudou | Desfecho |
|---|---|---|---|
| 1 a 11 | 15 a 18/12 | Tabela de estratégia treinada jogando contra si mesma, mais regras tiradas das partidas reais | Base da 12 |
| **12** | 19/12 | Mão de onze pela conta das cartas, não corre de truco com 65% ou mais, saída da 1ª vaza pela conta | **62% em 206 partidas. No ar** |
| 13 | 20/12 | Só aumenta para 6 ou mais com mão forte, menos truco fraco | Caiu para 51% em 117 partidas |
| 14 | 21/12 | Base da 12, sem correr de aumento com mão forte | Trocada no mesmo dia |
| 15 a 17 | 21/12 | Mestre por conta, sem tabela e sem sorteio | Pouco resultado, retiradas |
| 18 | 21/12 | Volta às regras da 14 | 70%, mas só 27 partidas |
| 19 | 22/12 | Aumento para 6 ou mais aprendido nas mesas reais | Trocada antes de ter partidas |
| 20 e 20.1 | 22/12 | Estratégia nova, treinada contra pessoas simuladas | 13 em 26, com perdas grandes em mãos de 6 ou mais |
| 21 a 21.3 | 22/12 | Motor novo: estima as cartas do adversário e simula cada lance | 31 em 54; a 21.3 fez 12 em 24 |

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
| Partidas jogadas | banco do site |
