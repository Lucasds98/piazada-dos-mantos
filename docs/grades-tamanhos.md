# Grades de tamanhos (adulto e infantil)

## Como funciona

- As duas grades são editadas em **Configurações → Grades de tamanhos**. Não há tamanhos infantis no código: a grade nasce vazia.
- O **tipo do produto** define a grade: `KIT_INFANTIL` usa a infantil; qualquer outro tipo, ou produto sem tipo, usa a adulto. Não há escolha manual. Regra em `backend/src/size/size-grade.ts`, espelhada em `src/utils/sizeRules.js`.
- A ordem só define a exibição.
- Tamanho vinculado a alguma versão de produto não pode ser removido, apenas desativado. Pedidos sempre apontam para um vínculo, então tamanho já vendido também não pode.
- O pedido guarda o nome do tamanho e o preço da compra: mudar a grade não altera pedidos.

## Adicional de preço

Definido em cada tamanho, nunca pela posição:

- **Sem adicional** (`especial = false`);
- **Padrão** (`especial = true`, `adicional = null`): valor de "Tamanho especial", em Configurações;
- **Valor próprio** (`especial = true`, `adicional` preenchido).

A regra antiga cobrava o padrão de quem tinha `ordem > 5`. A migration marca esses tamanhos como especiais, e os preços continuam iguais.

## Troca de tipo de produto

Ao trocar entre Kit infantil e outro tipo, os tamanhos da grade anterior saem da loja, mas continuam guardados com SKU e histórico; se o tipo voltar, eles reaparecem. A troca é recusada enquanto houver estoque ou reserva neles.

## Endpoints (ADMIN)

- `GET /api/sizes/grades`: as duas grades, com `versao` e o uso de cada tamanho.
- `PUT /api/sizes/grades/:grade` (`ADULTO` ou `INFANTIL`): salva a grade inteira, `{ versao, tamanhos, removidos }`. Responde 409 se um tamanho removido estiver em uso ou se a grade mudou desde a leitura (`CONFLITO_GRADE`).

## Publicação

1. Migration `20270101120000_size_grades`.
2. Backend.
3. Frontend.

Não edite tamanhos entre os passos 1 e 3. Depois de reordenar uma grade, voltar ao backend antigo mudaria preços, porque ele usa a posição.
