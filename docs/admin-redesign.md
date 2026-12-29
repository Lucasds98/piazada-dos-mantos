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
3. Dashboard
4. Produtos e estoque
5. Pedidos, times, ligas, categorias, marcas, tamanhos, usuários, configurações

## Dashboard: dados disponíveis na API atual

| Indicador                       | Fonte                                       | Situação                                     |
| ------------------------------- | ------------------------------------------- | -------------------------------------------- |
| Faturamento, ticket médio       | `GET /orders` (`total`, `pagamento.status`) | Disponível                                   |
| Quantidade e status dos pedidos | `GET /orders`                               | Disponível                                   |
| Evolução das vendas             | `GET /orders` (`createdAt`)                 | Disponível                                   |
| Produtos e unidades vendidas    | `GET /orders` (`itens`)                     | Disponível                                   |
| Mais vendidos                   | `GET /orders` (`itens.nomeProduto`)         | Em unidades, pelo nome                       |
| Estoque baixo e sem estoque     | `GET /stock`                                | Disponível                                   |
| Faturamento por produto         | —                                           | Pendente: a lista não traz o preço do item   |
| Desempenho por time e categoria | —                                           | Pendente: a lista não traz o produto do item |

Limitações: `GET /orders` não filtra por período nem devolve a data do
pagamento. O período usa a data do pedido, e a lista completa é lida no
navegador; com muitos pedidos, será preciso um endpoint próprio de resumo.
