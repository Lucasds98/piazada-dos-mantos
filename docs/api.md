# 04 - API.md

## Objetivo

Este documento define o contrato oficial da API da Piazada dos Mantos.

## Base URL

`/api/v1`

## Autenticação

JWT Bearer Token.

### Header

`Authorization: Bearer <token>`

## Respostas

### Sucesso

```json
{
  "success": true,
  "data": {},
  "message": null
}
```

### Erro

```json
{
  "success": false,
  "message": "Descrição do erro",
  "errors": []
}
```

# AUTH

- POST /auth/login
- POST /auth/register
- POST /auth/forgot-password
- POST /auth/reset-password
- GET /auth/me

# PRODUTOS

- GET /produtos
- GET /produtos/{slug}
- GET /produtos/search
- GET /produtos/lancamentos
- GET /produtos/promocoes
- GET /produtos/mais-vendidos

Filtros: - page - limit - categoria - marca - time - pais - liga -
genero - modelo - busca - ordenacao

# FAVORITOS

- GET /favoritos
- POST /favoritos
- DELETE /favoritos/{produtoId}

# CARRINHO

- GET /carrinho
- POST /carrinho/itens
- PATCH /carrinho/itens/{id}
- DELETE /carrinho/itens/{id}
- POST /carrinho/cupom
- POST /carrinho/frete

# PEDIDOS

- POST /pedidos
- GET /pedidos
- GET /pedidos/{id}
- PATCH /pedidos/{id}/cancelar
- GET /pedidos/{id}/historico
- GET /pedidos/{id}/rastreamento

# PAGAMENTOS

- POST /pagamentos/pix
- POST /pagamentos/cartao
- POST /pagamentos/webhook
- GET /pagamentos/{id}

# HOME

- GET /home/hero
- GET /home/banners
- GET /home/secoes

# ADMIN

- GET /admin/dashboard
- GET /admin/produtos
- POST /admin/produtos
- PATCH /admin/produtos/{id}
- DELETE /admin/produtos/{id}
- GET /admin/pedidos
- GET /admin/clientes
- GET /admin/estoque
- GET /admin/financeiro
- GET /admin/fornecedores

# Convenções

- Datas em ISO-8601
- Valores monetários em decimal
- Paginação com page e limit
- Soft delete sempre que possível
- Rotas administrativas protegidas por autenticação e autorização
