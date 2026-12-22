# Truco Lab — como continuar de outro computador

Estado em 17/12/2026.

## Para que serve
O Truco Lab é um estudo de aprendizado de máquina no truco paulista 1x1. Três frentes, nesta ordem:

1. **Um jogador forte.** O Mestre tem que ganhar muito, e de adversários variados, não de um só estilo. É a medida do estudo.
2. **Agente treinador.** O Mestre existe para formar ótimos jogadores: a pessoa joga contra ele, revê cada mão no Histórico e vê onde errou. A evolução prevista é ele comentar as jogadas e sugerir a melhor.
3. **Apoio a deficientes visuais.** Hoje não há plataforma de truco online que dite o jogo. Aqui há a opção **Leitura e narração**, que se liga na tela inicial do Jogar: o site fala a vira, as cartas, cada lance e o placar, e o jogo inteiro se faz pelo teclado ou por botões lidos por leitor de tela. O Mestre também fica disponível por API para aplicativos de fora (`plataforma/API.md`). Essa frente segue em desenvolvimento.

Limite que vale para as três: o Mestre é para treino, estudo e baralho físico. Não é para consulta durante partida online contra outras pessoas.

## Onde está cada coisa
- **Site no ar:** https://truco-lab.vercel.app (Vercel + banco Neon `truco-lab-db`).
- **Repositório:** `GustavoM4tias/truco-lab`
  - branch `gh-pages` = a plataforma (o que a Vercel publica; a cada push ela publica sozinha);
  - branch `estudo` = este material: `ml/` (treino, prova, auditoria), documentos, `servidor.js`, `dados/`.
- **Montar a pasta em outro computador:**
  1. `git clone -b estudo https://github.com/GustavoM4tias/truco-lab.git truco-ml`
  2. `cd truco-ml` e `git clone -b gh-pages https://github.com/GustavoM4tias/truco-lab.git plataforma`
  3. `cd plataforma` e `npm install` (só para os scripts que leem o banco)
- **Não está no Git (de propósito):** `plataforma/.env.local` (chave do banco) e o login da Vercel.
  No outro computador: `npx vercel login` com a conta do projeto, `npx vercel link` e `npx vercel env pull` dentro de `plataforma/`.
  A senha do admin fica só nas variáveis da Vercel (ADMIN_SENHA, em hash).

## O Mestre hoje
- Tabela instalada: treino 3 (`dados/treino-3/mestre-tabela-v2.js`, 184,9 mi de mãos). Treinos 4 e 5 não melhoraram: o treino chegou no teto.
- Regras por cima da tabela (em `plataforma/mestre.js`, constantes `TILT`): risco pelo placar, conta de aposta com a carta na mesa,
  teto de blefe com mão perdida (`bc`), ganhar a 1ª vaza com resto fraco (`fv`), carta decisiva na mesa após empate (`dv`).
- Prova contra 32 perfis: 71,7% sem memória e 72,2% com memória entre partidas (`MESTRE_MEMORIA=1 node ml/prova.js 1500 6 mestre <semente>`). Treino bruto chegou no teto.
- Contra gente de verdade: Gustavo 13 × 15 Mestre (28 partidas; pela medição de sorte, empate técnico: 49% de mãos boas, 50% dos pontos); Taketa 1 × 2.
- Estudo das mesas da API (17/12/2026): `node ml/mesas.js --log` lista cada mão; `node ml/mesa-audit.js --baixar` audita as apostas do Mestre. Prova com os estilos das mesas: `EXEMPLOS=1 node ml/prova.js 1500 6 mestre <semente>` (73,0%; 73,7% com memória).
- 2ª rodada (17/12/2026): `node ml/estilo.js <arquivo.jsonl> [--junto]` mede o estilo dos adversários; a auditoria grava `dados/derivados/mesa-decisoes.json`. Prova de referência agora com 40 adversários: 75,1% na semente noite-2 (versão 8). Versão 14 no ar (base da 12 + carta coberta, pagar com carta na mesa pela regra mista, não correr de 6+ com 80%+); a 13 fez 51% em 117 partidas contra 62% da 12 em 206.
- Ferramentas de estudo: `ml/sorte.js` (sorte × jogo), `ml/pedidos.js` (quanto rende cada tipo de pedido), `ml/memoria.js` (refaz os perfis dos jogadores no banco), `ml/versoes.js` (compara versões).

- Memória entre partidas é opção na tela inicial do Jogar, desligada por padrão; cada partida grava o campo `memoria`. Leitura e narração (voz) também é opção, desligada por padrão.

## Método de evolução do Mestre (regra do Gustavo, 21/12/2026)

O Mestre melhora por **aprendizado sobre as partidas reais**, não por correção pontual. As versões 8 a 14 foram regras escritas à mão por cima da tabela do treino; cada uma mexia em outras decisões sem medição, e a 13 caiu para 51% contra 62% da 12.

- Jogada estranha vira caso de teste do modelo, não regra nova.
- Todo número do Mestre sai de um programa em `ml/` que lê o histórico e pode ser rodado de novo quando o histórico cresce.
- Versão nova só substitui a atual com evidência: avaliação em partidas que não entraram no ajuste e comparação lado a lado no mesmo período.
- Decisão com lógica do jogo: cartas, placar, quem fez a primeira, adversário e contexto da partida, sem sorteio em jogada clara.

**22/12/2026: novo Histórico via API NO AR (commit 05ee835), com o OK do Gustavo.** Partida sem lance há mais de 3 minutos vira "Interrompida" (fora do ao vivo e da conta); dá para somar várias versões. Arquivos: `plataforma/historico-api.js`, `mesas-painel.js`, `api/mesas.js`, `style.css` e `servidor.js`.

**22/12/2026 (noite, mais recente): 21.3 analisada com 24 partidas (12 vitórias). Candidata a 21.4: tirar a margem fixa do pedido (`pen` 0). Espera o OK do Gustavo; nada publicado. Ver o fim de RELATORIO-TREINO.md.**

**22/12/2026 (noite): a 21.3 fica parada, sem mudança, até o Gustavo terminar as partidas dele; depois, análise geral de tudo.** O ramo `estudo` do GitHub tem documentos, `ml/`, `servidor.js` e as redes de `dados/v2`. As mesas baixadas (`dados/mesas-*.json`, `dados/v2/maos*.json`) ficam só neste computador e no banco, porque o repositório é público; para baixar de novo: `ml/baixar-mesas.js`.

**22/12/2026 (mais recente): a 21.3 está NO AR (commit 31fc1a2).** Corrige o adversário simulado que jogava fora a carta que ganha. Pendente: retreinar a rede `eu` e prova mais longa. Ver "Versão 21.3" em RELATORIO-TREINO.md.

**22/12/2026 (antes): a 21.2 esteve NO AR (commit 312f144), com o OK do Gustavo.** Só dobra o risco cobrado do pedido sem leitura. Reanalisar com 20 a 30 partidas; ignorar apelido "teste-v21.2".

**22/12/2026 (antes): análise da 21 + 21.1 feita a pedido do Gustavo; duas candidatas testadas e reprovadas (empate). Ver a seção "Análise das versões 21 e 21.1 juntas" de RELATORIO-TREINO.md.**

**22/12/2026 (fim da tarde): a 21.1 está NO AR (commit 49a9f46), com o OK do Gustavo (ver a última seção de RELATORIO-TREINO.md).** Sugestão feita a ele: não mexer até 20 a 30 partidas e juntar as mãos estranhas para uma análise só. Mesas da 21 que estavam abertas guardam os lances já dados e continuam com o motor novo. Ignorar apelido "teste-v21.1". O Mestre joga pela API em plataformas de treino com relógio de 10 s.

**22/12/2026 (antes): publicada a 21 (commit 1101ec3), publicada com o OK do Gustavo.** Reanalisar com cerca de 20 partidas, olhando as mãos que passarem de 6; comparar só mesas com `mv` 21 e ignorar apelido "teste…" (há 2 "teste-v21" da publicação). A 21 é um motor novo (`mestre3.js`) que calcula as cartas prováveis do adversário a cada lance; a 20.1 perdeu 5 partidas em mãos que subiu até 12. Provas e limites: última seção de RELATORIO-TREINO.md. Para voltar à 20.1 nas mesas novas, não desfazer o commit: as mesas criadas na 21 precisam dos arquivos dela para abrir.

**22/12/2026: versão 20 (a "2.0") NO AR, com OK do Gustavo (commit ac2f2a0).** Travada: 200–300 partidas sem mexer, depois reanalisar. Comparar só mesas com `mv` 20; ignorar as de apelido "teste…" (há 5 "teste-v20" da publicação). Para voltar à 19: desfazer o commit ac2f2a0; antes, resolver as mesas já criadas com a 20, que a 19 não refaz. Provas e limites no fim do RELATORIO-TREINO.md.

**Histórico via API (22/12/2026, commit 9e57491, no ar):** filtro por versão, comparativo e mesas ao vivo. Tela: `historico-api.js`; dados: `api/mesas.js` (só leitura, só administrador, separado de `/api/mesa`) e `mesas-painel.js`; no local, `servidor.js`. Apelido que começa com "teste" fica fora da conta.

Antes, em 22/12/2026: versão 19 no ar = a 18 + aumento para 6 ou mais decidido por modelo aprendido nas mesas reais (ml/aprender-pedidos.js; ver RELATORIO-TREINO.md). Regra do projeto: só entra o que a conferência em mesas reais de fora comprovar; robô simulado não é prova. Antes: versão 18 no ar = regras da versão 14 (tabela + p6), a pedido do Gustavo, depois de a 17 ganhar só 5 de 11 partidas reais (correu de 37 em 49 pedidos de truco). O Mestre por conta abaixo fica guardado, sem uso em mesa nova; antes de publicar qualquer versão nova, montar teste com o comportamento real dos adversários e exigir que ganhe da 14. Histórico: versão 17 esteve no ar (a 15 com o desempate a favor de ganhar a vaza e o resultado real de quando pagam o truco dele): `plataforma/mestre-conta.js` decide por conta (mãos possíveis do adversário com peso, chance de cada carta, valor pelo placar, escolha fixa), com números medidos nas mesas reais; liga por `TILT.ct` em `mestre.js`. Simulação: 75,9% contra 76,4% da 14. Os números dela saem de `node ml/aprender.js`.

**Ciclo combinado com o Gustavo (21/12/2026): travar, coletar, reanalisar.** A versão fica travada enquanto as partidas são jogadas. Quando ele pedir nova análise: `node ml/aprender.js --baixar` (relê todo o histórico, recalcula os números e mostra previsto x real; não altera o Mestre). Se os números novos forem melhores e ele aprovar: `node ml/aprender.js --aplicar`, subir `VERSAO` em `mestre.js` com `ANTES[versão anterior]` guardando os números antigos de `mestre-conta.js`, conferir que as mesas guardadas refazem iguais e publicar.

## Rotina de estudo
- Baixar partidas do site: `node ml/baixar.js` → `dados/partidas-online.jsonl`
- Auditar: `node ml/auditoria.js <arquivo.jsonl>`
- Relatórios: `RELATORIO-TREINO.md`, plano em `PLANO-TREINO.md`, regras em `REGRAS.md`.

## Próximos passos combinados
- Gustavo joga ~20 partidas no site (apelido "Gustavo") para nova auditoria.
- Ideias em aberto: memória das cartas já jogadas na tabela; leitura do adversário entre partidas; pedidos de truco cedo com mão média.
- Modo Mesa (baralho físico) pronto na aba Mesa e em `/api/mesa`; falta testar uma partida inteira de verdade.
