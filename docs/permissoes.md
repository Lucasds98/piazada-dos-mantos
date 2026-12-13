# 05 - PERMISSÕES

## Objetivo

Este documento define quais perfis de usuário podem acessar cada funcionalidade do sistema.

O controle será implementado utilizando RBAC (Role-Based Access Control).

---

# Perfis

## CLIENTE

Usuário final da loja.

Permissões:

- Realizar cadastro
- Fazer login
- Editar perfil
- Gerenciar endereços
- Favoritar produtos
- Adicionar produtos ao carrinho
- Aplicar cupom
- Finalizar compra
- Consultar pedidos
- Consultar rastreamento
- Solicitar cancelamento (quando permitido)

---

## OPERADOR

Funcionário responsável pela operação diária.

Permissões:

- Visualizar pedidos
- Atualizar status dos pedidos
- Atualizar rastreamento
- Consultar estoque
- Registrar movimentações
- Cadastrar fornecedores
- Atualizar fornecedores
- Visualizar clientes

Não possui permissão para:

- Excluir produtos
- Excluir usuários
- Alterar configurações do sistema
- Gerenciar administradores

---

## ADMINISTRADOR

Possui acesso completo.

Permissões:

- Gerenciar usuários
- Gerenciar produtos
- Gerenciar categorias
- Gerenciar equipes
- Gerenciar marcas
- Gerenciar fornecedores
- Gerenciar estoque
- Gerenciar pedidos
- Gerenciar homepage
- Gerenciar banners
- Gerenciar cupons
- Gerenciar financeiro
- Gerenciar transportadoras
- Gerenciar configurações
- Visualizar auditoria
- Visualizar dashboard

---

# Matriz de Permissões

| Funcionalidade              | Cliente | Operador | Administrador |
| --------------------------- | :-----: | :------: | :-----------: |
| Visualizar produtos         |   ✅    |    ✅    |      ✅       |
| Favoritar produtos          |   ✅    |    ❌    |      ❌       |
| Comprar                     |   ✅    |    ❌    |      ❌       |
| Visualizar próprios pedidos |   ✅    |    ❌    |      ✅       |
| Visualizar todos os pedidos |   ❌    |    ✅    |      ✅       |
| Atualizar status pedido     |   ❌    |    ✅    |      ✅       |
| Gerenciar estoque           |   ❌    |    ✅    |      ✅       |
| Gerenciar fornecedores      |   ❌    |    ✅    |      ✅       |
| Criar produto               |   ❌    |    ✅    |      ✅       |
| Editar produto              |   ❌    |    ✅    |      ✅       |
| Excluir produto             |   ❌    |    ❌    |      ✅       |
| Gerenciar homepage          |   ❌    |    ❌    |      ✅       |
| Gerenciar banners           |   ❌    |    ❌    |      ✅       |
| Gerenciar cupons            |   ❌    |    ❌    |      ✅       |
| Gerenciar usuários          |   ❌    |    ❌    |      ✅       |
| Dashboard                   |   ❌    |    ✅    |      ✅       |
| Auditoria                   |   ❌    |    ❌    |      ✅       |

---

# Rotas Públicas

Não exigem autenticação.

- Login
- Cadastro
- Recuperação de senha
- Home
- Produtos
- Categorias
- Marcas
- Times
- Pesquisa
- Guia de tamanhos

---

# Rotas Autenticadas

Exigem JWT.

- Perfil
- Endereços
- Carrinho
- Favoritos
- Checkout
- Pedidos
- Rastreamento

---

# Rotas Administrativas

Exigem:

- JWT válido
- Perfil autorizado
- Permissão correspondente

Exemplos:

GET /admin/dashboard

GET /admin/produtos

POST /admin/produtos

PATCH /admin/produtos/:id

DELETE /admin/produtos/:id

GET /admin/financeiro

GET /admin/estoque

GET /admin/usuarios

GET /admin/logs

---

# Regras

- Toda rota privada exige autenticação.
- Toda rota administrativa exige autorização.
- O usuário somente pode acessar seus próprios pedidos.
- O usuário somente pode editar seus próprios dados.
- Administradores possuem acesso total.
- Operadores possuem acesso operacional, sem permissões críticas de configuração.

---

# Implementação

Backend:

- JWT Authentication
- Roles
- Permissions
- Guards

NestJS

- JwtAuthGuard
- RolesGuard
- PermissionsGuard

Decorator

@Roles()

@Permissions()
