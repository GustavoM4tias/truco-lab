# Truco Lab — como continuar de outro computador

Estado em 15/12/2026.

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
- Prova contra 32 perfis: 71,9% (`node ml/prova.js 1500 6 mestre <semente>`). Treino 6 (1,72 bi de mãos) empatou: treino bruto chegou no teto.
- Contra gente de verdade: Gustavo 9 × 8 Mestre (17 partidas; nas 6 últimas, Mestre 4 × 2); Taketa 1 × 2 Mestre.

## Rotina de estudo
- Baixar partidas do site: `node ml/baixar.js` → `dados/partidas-online.jsonl`
- Auditar: `node ml/auditoria.js <arquivo.jsonl>`
- Relatórios: `RELATORIO-TREINO.md`, plano em `PLANO-TREINO.md`, regras em `REGRAS.md`.

## Próximos passos combinados
- Gustavo joga ~20 partidas no site (apelido "Gustavo") para nova auditoria.
- Ideias em aberto: memória das cartas já jogadas na tabela; leitura do adversário entre partidas; pedidos de truco cedo com mão média.
- Modo Mesa (baralho físico) pronto na aba Mesa e em `/api/mesa`; falta testar uma partida inteira de verdade.
