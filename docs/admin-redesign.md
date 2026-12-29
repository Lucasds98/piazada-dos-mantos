# Redesign do painel administrativo

Branch `feat/admin-cinematic-redesign`. Referência: página de manutenção/404
(`src/pages/Manutencao`), que não é alterada.

## Identidade

- **Cena:** estádio à noite (refletores, feixes, arquibancada, gramado, bola).
  Completa e animada só na entrada; no painel vira luz de fundo parada.
- **Cor:** quase preto azulado, com vermelho só para ação principal, página
  atual e foco. Verde e âmbar ficam para estados. "Inativo" é neutro.
- **Tipografia:** fonte do sistema, títulos pesados e compactos; números com
  largura fixa nas tabelas.
- **Movimento:** só `transform` e `opacity`; nada em laço nas telas de cadastro;
  tudo para com `prefers-reduced-motion`.
- **Assinatura:** fio vermelho no topo do cartão de login e dos modais.

O tema fica em `src/styles/admin-theme.css`, restrito a `.admin-layout`: os
componentes de `Ui` são os mesmos da loja, que não muda.

## Etapas

1. Identidade e componentes compartilhados (feita)
2. Login e recuperação de senha (feita)
3. Dashboard (feita)
4. Produtos e estoque
5. Pedidos, times, ligas, categorias, marcas, tamanhos, usuários, configurações

## Dashboard

Só leitura, com `GET /orders` (páginas de 100, até cobrir o período e o
período anterior) e `GET /stock`. Nenhum endpoint foi criado ou alterado.

| Indicador      | Como é calculado                                                    |
| -------------- | ------------------------------------------------------------------- |
| Faturamento    | Soma do `total` (com frete) das vendas                              |
| Venda          | Pagamento `PAID` em pedido que não está cancelado nem reembolsado   |
| Pedidos        | Todos os criados no período, divididos por situação                 |
| Ticket médio   | Faturamento ÷ vendas; sem venda, não há valor                       |
| Evolução       | Faturamento por hora (1 dia), dia (até 31), semana (até 182) ou mês |
| Mais vendidos  | Unidades por `itens.nomeProduto`, só de vendas                      |
| Estoque baixo  | Tamanhos com 1 a 3 unidades disponíveis                             |
| Estoque zerado | `disponivel = 0`: esgotados e os que seguem sob encomenda           |

O período usa a data do pedido no fuso do navegador e é comparado com o período
anterior de mesma duração. O limite de 3 unidades fica em
`LIMITE_ESTOQUE_BAIXO` (`src/utils/dashboard.js`).

### Limitações da API atual

- **Data do pagamento:** a lista de pedidos não traz `pagoEm`; um pedido feito
  ontem e pago hoje conta ontem.
- **Faturamento por produto:** a lista não traz o preço de cada item.
- **Desempenho por time e categoria:** a lista não traz o produto do item. Pelo
  mesmo motivo, produtos com nome igual somam juntos, e um produto renomeado
  aparece com os dois nomes.
- **Taxas e reembolsos parciais:** não há esses dados; o faturamento é bruto.
- **Volume:** não há filtro por data nem resumo pronto. "Tudo" lê todos os
  pedidos, de 100 em 100; com milhares deles, convém criar um endpoint de resumo.
- **Estoque:** `GET /stock` devolve todos os tamanhos de uma vez, inclusive os de
  versões inativas, como na tela de Estoque.
