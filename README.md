# Truco Lab: material do estudo

Estudo de aprendizado de máquina no truco paulista 1x1. Três frentes: um jogador forte (o Mestre), um agente treinador para formar bons jogadores e o apoio a deficientes visuais, em desenvolvimento.

- **Site:** https://truco-lab.vercel.app
- **Mestre no ar:** versão 12.1
- **Resultados e história das versões:** [HISTORICO.md](HISTORICO.md)
- **Regras do jogo:** [REGRAS.md](REGRAS.md)

## Pastas e arquivos

| Item | Para que serve |
|---|---|
| `plataforma/` | O site (branch `gh-pages`; cada envio publica sozinho na Vercel) |
| `servidor.js` e `Iniciar Truco Lab.bat` | Rodam o site neste computador |
| `ml/metricas.js` | Atualiza as métricas por versão, lendo o banco |
| `ml/baixar-mesas.js` | Baixa todas as mesas do banco para `dados/` |
| `ml/colher-decisoes.js`, `julgar-correcao.js`, `comparar-motores.js` | Testam uma correção em mãos reais, sem adversário simulado |
| `dados/` | Partidas gravadas; não vai para o Git |
| `arquivo/` | ZIP com todo o material antigo; não vai para o Git |

## Montar em outro computador

1. `git clone -b estudo https://github.com/GustavoM4tias/truco-lab.git truco-ml`
2. Dentro de `truco-ml`: `git clone -b gh-pages https://github.com/GustavoM4tias/truco-lab.git plataforma`
3. Dentro de `plataforma`: `npm install`, `npx vercel link` e `npx vercel env pull` (a chave do banco não fica no Git)
