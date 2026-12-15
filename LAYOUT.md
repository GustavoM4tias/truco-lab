# Padrão de layout e assets (referência: Naipe)

Fonte: lobby, conta, histórico, detalhe de partida e regras da naipe.com.br, lidos em 15/12/2026.
**A tela da mesa de jogo não foi vista** (exige entrar numa partida de dinheiro real). O que consta sobre a mesa vem de nomes de classes e de campos de estado do cliente.
Uso: **referência de layout e UX** para o Truco Lab, projeto local de estudo. Seguir a estrutura e o estilo geral como inspiração, com logo, ilustrações, cartas e código próprios.

## 1. Identidade
- Clima: "salão de truco" com papel e carimbo. Fundo azul chapado com textura de meia-tinta (halftone), cartões em creme/papel.
- Títulos em fonte display pesada; números e dados em mono; toques manuscritos para frases e recados.

## 2. Tokens
| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#0a2f86` | fundo da página |
| `--navy` | `#071a4f` | fundos escuros, rodapé |
| `--ink` | `#0b1d4a` | texto sobre cartão claro |
| `--cream` | `#f3e3c6` | títulos e texto sobre azul |
| `--paper` | `#efe6d5` | cartões |
| `--postal-paper` / `--postal-ink` | `#f8f1e3` / `#1638a0` | estilo "carta/postal" |
| `--green` / `--green-d` | `#0a8548` / `#065a30` | sucesso, botão principal, "Campeão" |
| `--live` | `#3bd685` | indicador ao vivo (jogadores online) |
| `--red` / `--danger` | `#c2412d` | derrota, perigo |
| `--amber` | `#f2b33d` | destaque, aviso |
Cada cor semântica tem variantes `-ink`, `-soft`, `-on-blue` (success, danger, warning, info). Há ~250 tokens no total.

## 3. Fontes (todas de código aberto, licença OFL; podem ser usadas)
- **Dela Gothic One** 400: títulos (22px nos blocos do lobby, cor creme).
- **Hanken Grotesk** 400–800: texto e interface.
- **JetBrains Mono** 400/500: números, hashes, metadados.
- **Caveat** 700: manuscrito (frases, recados).

## 4. Assets existentes (8 arquivos no lobby)
| Arquivo (nome no site) | Tipo | Uso |
|---|---|---|
| `baralho-truco.*.webp` | imagem | ícone da modalidade Truco |
| `baralho-poker.*.webp` | imagem | ícone da modalidade Poker/Cacheta |
| `paper.*.jpg` | textura | fundo dos cartões em papel |
| `halftone.*.svg` / `halftone-blue.*.svg` | padrão | meia-tinta sobre o azul |
| 3 × `.woff2` | fonte | Dela Gothic One, Hanken Grotesk, JetBrains Mono |
Cartas, fichas e avatares da mesa não aparecem como arquivos no lobby (provavelmente SVG/CSS inline na mesa).
**Para o Truco Lab:** criar textura de papel e meia-tinta próprias (SVG), ícone de baralho próprio, e baixar as fontes OFL do Google Fonts.

## 5. Estrutura das páginas
- **Cabeçalho** (107px): logo manuscrita à esquerda; abas centrais `Jogar · Arena · Ranking · Social`; à direita saldo em pílula com botão "Depósito" e avatar. Abaixo, pílula "N jogadores online" e botão "+ Chamar".
- **Lobby** (`/`): filtros por modalidade (chips 129×44, raio 12px, texto 13px/700 creme); uma faixa por modalidade com carrossel horizontal (setas anterior/próximo) e link "Arena".
- **Cartão de mesa "ingresso"** (187×174, raio 9px): valor de entrada grande, "ENTRADA", taxa, contagem de jogadores na mesa; cantos recortados como bilhete.
- **Conta** (`/conta`): avatar grande + nome; botões Depositar/Sacar; grade de cartões (Carteira, Recompensas, Partidas, Preferências).
- **Histórico** (`/historico`): lista de cartões; cada item com ícone de resultado (troféu/naipe), modalidade, data · número · reserva, selo de resultado ("Campeão", "Eliminado na semifinal", "Derrota"), valor ± colorido e link "Detalhes"/"Ver a chave".
- **Detalhe da partida** (`/historico/{id}`): 2 colunas.
  - Esquerda: tipo + colocação ("2º lugar"), blocos Status / Entrada / Taxa da casa / Prêmio / Desfecho, lista de assentos (cadeira, lado, valor), horário início → fim.
  - Direita: "Semente da partida", compromisso sha256, semente revelada, botão "Conferir semente", resultado ✓, avisos em mono, hashes do log de ações e do estado final.
- **Arena** (`/arena/{id}`): chave em semifinais + final, cartões de jogador com "Venceu/Eliminado", faixa "Campeões +R$", barra "Bora de novo?" com "Jogar de novo" e "Ver recibo".
- **Regras** (`/regras/truco`): página editorial com "O básico" (12 pontos, 1×1/2×2, 40 cartas), diagramas de vaza, comparação Paulista × Mineiro lado a lado, "Pedir truco", "Reta final", "Bom saber".
- **Mobile**: barra inferior "Jogar · Arena · Ranking · Jogar · Social · Perfil" e menu em gaveta (Mesas abertas, Arena, Ranking, Recompensas, Carteira, Histórico, Sua conta).

## 6. Mesa de jogo (inferida)
- Classes: `mt-felt` (feltro), `mt-seat`, `mt-hand`, `mt-pile`, `mt-falas` (frases), `mt-scrim-signals` (sinais), `nt-card`, `nt-hand-ferro`, `seat-bar`, `scoresheet`, `score-0`/`score-1`, `play-again`.
- Estado do cliente: relógio por assento (`clockPct`, `clockLow`, `deadline`), `canPlay`, `canRaise`, `handCounts` (só quantidade dos outros), `signals` com cota e espera, chat com frases rápidas, aviso "você está no automático".
- Eventos de som: `vez.minha`, `relogio.aviso`, `relogio.acabando`, `truco.carta.minha`, `truco.carta.rival`, `partida.vitoria/derrota/empate`.

## 7. O que adotar no Truco Lab
Usar as seções 1 a 6 como referência, sem copiar:
1. Clima de papel e carimbo sobre fundo chapado, títulos pesados e dados em mono. Paleta inspirada nos tokens acima, ajustada para o Truco Lab; fontes OFL livres; texturas próprias.
2. Cartões em destaque para **escolher o bot**, com perfil e agressividade visíveis.
3. Mesa com **relógio por assento** e aviso "no automático".
4. Placar em súmula, sempre visível, e selos de resultado.
5. Frases rápidas em balões.
6. **Histórico** + **detalhe da partida**, incluindo o log de mãos/rodadas (a Naipe não mostra; nós mostramos).
7. **Semente com compromisso (commit-reveal)** no sorteio das cartas do Truco Lab, para você poder conferir que o bot não escolhe cartas.
