# Análise da naipe.com.br: legitimidade, regras de uso e dados

Revisão de 15/12/2026, feita com a leitura **integral** de:
- Regras do Truco (`/regras/truco`)
- Termos de uso, **versão 2.0, em vigor desde 04/12/2026** (`/termos`)
- Política de Privacidade, **versão 1.0, em vigor desde 10/11/2026** (`/privacidade`)

Complementos: histórico e detalhe de uma partida, e nomes de campos nos scripts do site (leitura parcial).
Regras do jogo estão em `REGRAS.md`; referência visual em `LAYOUT.md`. "T" = Termos, "P" = Privacidade.

## Correções em relação à versão anterior
| Antes | Correto |
|---|---|
| "Não há base de rodadas a extrair da plataforma" | A **tela** do histórico não mostra, mas a Naipe **guarda** cartas distribuídas e cada jogada com data e hora (P 3.3b). O titular pode pedir acesso aos próprios dados (P 10.1). |
| "Taxa da casa: 12%" | 12% só na mesa de R$ 0,25. Nas de R$ 1 a R$ 100 vistas no lobby, a taxa é **7%**. |
| A conferência foi feita "de outro aparelho" | Não sei se foi. O site só disse que este navegador não tinha o registro: outro aparelho **ou** dados do navegador apagados. |

## Quem opera
- 3C SPORTS LTDA, CNPJ 65.617.696/0001-45 (T 1.1). Foro de São Paulo, ou o do domicílio do jogador (T 19.2).
- Os dois documentos **não citam licença ou autorização** para operar jogo a dinheiro. Os Termos descrevem disputa entre jogadores, sem banca (T 2.3). Isto é um registro do que está escrito, não uma conclusão jurídica.
- Também não citam autoexclusão nem limite de perda definido pelo jogador. Há só limite de depósito "quando houver" (T 6.3).

## Bots e adversários
- "O Naipe não joga, não ocupa lugar na Mesa e não põe robôs para jogar" (T 2.2a).
- **Automático**: função do servidor que joga na cadeira de um jogador **ausente**, em nome dele (T 8.3). Pode, portanto, acontecer de você enfrentar o Automático no lugar de alguém que caiu. Não paga entrada nem recebe prêmio.
- **Substituto**: jogador da fila que assume a cadeira, após votação (T 8.3c).
- Nos scripts não apareceu jogador-robô da casa, mas a leitura foi parcial e o servidor não é visível.

## Embaralhamento e possível manipulação
A favor da plataforma:
- Saldo, histórico, valor da mesa e qualquer informação do jogador **não entram** no embaralhamento (T 9.1, P 5.2).
- As cartas dos outros não são enviadas ao seu aparelho antes da hora (T 9.5).
- A casa ganha a **mesma taxa com qualquer vencedor** (T 2.2d). Isso reduz o motivo para prejudicar quem ganha muito, mas não prova que não ocorra.
- Se a conferência da semente divergir, a partida é anulada e a entrada volta com a taxa (T 8.5b).

Limites:
- A conferência só prova que a semente bate com o compromisso. Ela **não refaz o embaralhamento**.
- O método que transforma a semente em cartas não está descrito nos documentos lidos.
- Não há menção a contribuição do jogador na semente nem a auditoria externa.
- O compromisso só prova anterioridade no navegador que jogou e guardou o registro (T 9.4). Limpar os dados do navegador apaga esse registro (P 7.2).

**Conclusão:** nada do que foi lido indica manipulação. Também não há como descartá-la só com o que é público.

## O caminho para ter os dados: pedido pela LGPD
A Naipe registra mesas, jogadores, **cartas distribuídas, cada jogada com data e hora**, tempo de jogada, desconexões, resultado, semente e compromisso (P 3.3b).
- Direito de acesso e de portabilidade: P 10.1b e 10.1e.
- Canal: privacidade@naipe.com.br (P 13.1). Declaração completa em até **15 dias** (P 10.3). Podem pedir confirmação de identidade.
- Incerteza: podem omitir as cartas dos adversários, por serem dados de terceiros. As suas mãos e a vira já permitem testar viés na distribuição.

Modelo de pedido:
> Com base no art. 18 da LGPD e nas cláusulas 3.3(b), 10.1(b) e 10.1(e) da Política de Privacidade, solicito acesso e portabilidade, em formato estruturado (CSV ou JSON), do registro das minhas partidas: data, mesa, modalidade, cartas distribuídas a mim em cada mão, vira, jogadas com data e hora, pedidos de truco e respostas, resultado, Semente e Compromisso. Solicito também a descrição do método que gera o embaralhamento a partir da Semente.

Com os dados, testar:
1. Frequência de manilhas e de cada carta contra o esperado em sorteio justo.
2. Qualidade da mão após sequências de vitória contra após sequências de derrota.

Definir o teste antes de olhar os dados e usar o histórico inteiro, para não escolher só as partidas ruins.

## O que os Termos proíbem e afeta este projeto
- **Automação** para jogar **ou interagir** com a plataforma (T 12.2e). O texto é amplo e pode alcançar um assistente navegando pela conta logada.
- Durante a partida: programa que indique a jogada ou calcule probabilidade em tempo real (T 12.2f).
- Deixar outra pessoa jogar na conta (T 12.2b) e cair no Automático de propósito (T 12.2g).
- A Naipe analisa padrão de jogo, aparelho e rede para achar automação e programas de ajuda (T 12.6, P 4.1g, P 4.4).
- Consequências: anulação, retirada do prêmio obtido pela conduta e encerramento da conta (T 12.4). O restante do saldo pago é devolvido (T 12.5).

**Regra do projeto:** nenhum script roda dentro da Naipe. O bot treina, joga e é analisado só no Truco Lab, plataforma local e paralela.

**Fontes de dados para o estudo:** partidas do Truco Lab, registros das próprias partidas do Gustavo e o pedido de dados pela LGPD.

## Dinheiro: pontos práticos
- Valor depositado só pode ser sacado após movimentar 50% dos depósitos feitos desde o último saque. Prêmio não tem essa exigência (T 6.6).
- Saque em até 2 dias úteis (T 6.5). Contestação de partida em até 30 dias (T 8.6).
- Taxa e equilíbrio no 1×1, supondo prêmio = 2 × (entrada − taxa), conta que bate com a partida vista (R$ 0,44):

| Entrada | Taxa | Prêmio | Vitórias para empatar |
|---|---|---|---|
| R$ 0,25 | R$ 0,03 (12%) | R$ 0,44 | 56,8% |
| R$ 1,00 | R$ 0,07 (7%) | R$ 1,86 | 53,8% |

Quem vence metade das partidas perde dinheiro por causa da taxa, mesmo com cartas totalmente justas.
