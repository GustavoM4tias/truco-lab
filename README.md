# Truco Lab — plataforma local

## Para que serve
O Truco Lab é um estudo de aprendizado de máquina no truco paulista 1x1. Três frentes, nesta ordem:

1. **Um jogador forte.** O Mestre tem que ganhar muito, e de adversários variados, não de um só estilo. É a medida do estudo.
2. **Agente treinador.** O Mestre existe para formar ótimos jogadores: a pessoa joga contra ele, revê cada mão no Histórico e vê onde errou. A evolução prevista é ele comentar as jogadas e sugerir a melhor.
3. **Apoio a deficientes visuais.** Hoje não há plataforma de truco online que dite o jogo. Aqui há a opção **Leitura e narração**, que se liga na tela inicial do Jogar, em Acessibilidade: o site fala a vira, as cartas, cada lance e o placar, e o jogo inteiro se faz pelo teclado ou por botões lidos por leitor de tela. O Mestre também fica disponível por API para aplicativos de fora (`plataforma/API.md`). Essa frente segue em desenvolvimento.

Limite que vale para as três: o Mestre é para treino, estudo e baralho físico. Não é para consulta durante partida online contra outras pessoas.

## Como abrir
- **Com gravação em disco (recomendado):** duplo clique em `../Iniciar Truco Lab.bat`. Abre http://127.0.0.1:8777 e grava as partidas em `../dados/`. Precisa do Node.js.
- **Sem servidor:** duplo clique em `index.html`. Funciona, mas as partidas ficam só no navegador (últimas 40) e a simulação em lote não grava.

## Abas
- **Jogar:** você × Mestre num modo só, o de treino (sem relógio, velocidade normal, quem começa é sorteado), com as regras de `../REGRAS.md`.
- **Histórico:** cada partida, mão a mão, com as cartas dos dois lados, cada lance e o tempo de cada decisão. Em **Via API**, as partidas em andamento aparecem como mini mesas.
- **Dados:** limpeza, perfil de cada jogador, confrontos, teste do sorteio e decisões atípicas. Baixa a tabela de decisões em CSV.
- **Regras:** espelho do `REGRAS.md`.

## Arquivos
| Arquivo | Papel |
|---|---|
| `engine.js` | Motor de regras v2, semente, registro, replay e conferência |
| `bots.js` | Perfis de bot e estimador de força da mão. O bot só recebe `viewFor(p)` |
| `analise.js` | Tabela de decisões, perfis, outliers, teste do sorteio |
| `app.js`, `style.css`, `index.html` | Interface |
| `teste.js` | Testes: `node teste.js` |

O plano do estudo está em `../ESTUDO.md`.
