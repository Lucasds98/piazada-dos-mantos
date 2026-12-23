# CLAUDE.md — Piazada dos Mantos

Regras permanentes de desenvolvimento deste projeto. Leia antes de qualquer tarefa.

## 1. Contexto do projeto

"Piazada dos Mantos" é um catálogo/e-commerce de camisas de futebol (clubes brasileiros, europeus, seleções, retrôs).

- **Loja pública**: home, categorias, página de produto.
- **Painel administrativo** (`/admin`): CRUD de países, esportes, ligas, times, marcas, categorias e produtos (com variantes, tamanhos e imagens).
- **Autenticação**: login, cadastro, recuperação e redefinição de senha.

O projeto está em **migração de dados estáticos (`src/data/*.js`) para a API real**. Algumas páginas públicas ainda leem `src/data`; o admin e a home já usam a API. Código novo deve usar a API.

## 2. Stack atual

**Frontend (raiz)**
- React 19 + React DOM 19
- Create React App (`react-scripts` 5.0.1), JavaScript/JSX (sem TypeScript)
- React Router DOM 7
- axios, react-hook-form, react-hot-toast, framer-motion
- Ícones: lucide-react, react-icons
- CSS puro por componente + tokens em `src/styles/theme.css`
- Prettier (`.prettierrc`: aspas duplas, ponto e vírgula, `trailingComma: es5`, 80 colunas)

**Backend (`backend/`)**
- NestJS 11 + TypeScript 5
- Prisma 6 + PostgreSQL 17 (Docker, porta 5433)
- Passport + JWT, bcrypt
- class-validator / class-transformer
- multer (upload), nodemailer (e-mail)
- Jest

## 3. Estrutura geral

```
/                    Frontend (CRA)
├─ src/
│  ├─ api/           Clientes HTTP por recurso; http.js = instância axios única
│  ├─ components/
│  │  ├─ Ui/         Design system (exportado por Ui/index.js)
│  │  ├─ Entity/     Kit genérico de CRUD para o admin
│  │  ├─ auth/       AuthLayout, GuestRoute, PrivateRoute, etc.
│  │  └─ ...         Header/, ProductCard/, ProductSection/, Hero/, etc.
│  ├─ contexts/      AuthContext
│  ├─ data/          Dados estáticos legados (não expandir)
│  ├─ hooks/         Hooks por recurso (useBrands, useTeams...) e hooks/product/
│  ├─ layouts/       PublicLayout, AdminLayout
│  ├─ mappers/       Conversão formulário → payload da API
│  ├─ pages/         Páginas públicas e pages/admin/
│  ├─ routes/        AppRoutes.jsx (legado, não está em uso)
│  ├─ config/        adminMenu.js
│  ├─ styles/        theme.css
│  └─ utils/
├─ public/images/    Imagens das camisas (muito grande)
├─ backend/          API NestJS (prefixo global /api)
│  ├─ prisma/        schema.prisma e migrations
│  └─ src/<modulo>/  controller, module, service(s), dto/
├─ database/         schema.sql, seeds.sql, dbdiagram.dbml
├─ docker/           docker-compose.yml (Postgres)
└─ docs/             Documentação funcional e técnica
```

As rotas ativas do frontend estão definidas em `src/App.jsx`.

## 4. Padrões arquiteturais existentes

**Frontend**
- Fluxo de dados: `pages` → `hooks/useX` → `api/x.js` → `api/http.js` (axios).
- Hooks de recurso seguem o padrão: estado `items` + `loading`, `loadX` com `useCallback`, `saveX` (create/update pelo `id`) e `removeX`, recarregando a lista após mutações.
- Payloads são montados por funções em `src/mappers/*.mapper.js` (`toXPayload`).
- Telas de admin usam os componentes de `components/Entity/` + um `XModal.jsx` por entidade.
- Estado global apenas via `AuthContext` (`useAuth` / `useAuthContext`). Não há Redux/Zustand/React Query.
- Feedback ao usuário via `react-hot-toast` (o `<Toaster>` fica em `App.jsx`).
- Layouts: `PublicLayout` e `AdminLayout` com `<Outlet />`.

**Backend**
- Um módulo NestJS por domínio (`country`, `team`, `brand`, `product`, ...).
- DTOs com class-validator em `dto/`; `ValidationPipe` global com `whitelist` e `forbidNonWhitelisted`.
- Módulos mais novos (`product`, `product-variant`, `product-variant-size`, `size`) usam **um service por caso de uso** em `services/` (`create-x.service.ts`, `find-x.service.ts`, ...). Siga o padrão já usado no módulo que estiver alterando.
- Acesso a banco somente via `PrismaService`.

## 5. Regras para frontend

- Siga o fluxo `page → hook → api → http`. Páginas não chamam axios diretamente.
- Toda chamada HTTP passa por `src/api/http.js` (token e tratamento de 401 já estão lá).
- Novas funções de API ficam no arquivo do recurso em `src/api/`.
- Não adicione novos dados em `src/data/`. Não crie mocks quando existir (ou deveria existir) uma API real.
- Estilos: CSS por componente (`Componente.css` ao lado do `.jsx`), usando os tokens de `theme.css`. Não introduza Tailwind, CSS-in-JS ou outra solução de estilo sem autorização.
- Formulários: prefira `react-hook-form`, que já é dependência.
- Novas rotas vão em `src/App.jsx`, dentro do layout correto.
- Não remova `console.log` existentes, código morto ou arquivos legados fora do escopo da tarefa — apenas informe.

## 6. Regras para backend

- Siga a estrutura de módulo existente: `x.module.ts`, `x.controller.ts`, service(s), `dto/`.
- Toda entrada de dados passa por um DTO com validações class-validator.
- Controllers são finos: regra de negócio fica nos services.
- Use `PrismaService`; não crie outras formas de acesso ao banco.
- **Não altere `schema.prisma`, não crie ou rode migrations e não altere `database/` sem autorização.**
- Não altere `main.ts` (CORS, prefixo, pipes globais) sem autorização.
- Variáveis de ambiente são lidas de `backend/.env`; nunca coloque valores sensíveis no código.

## 7. Regras para API

- **Não invente endpoints.** Antes de consumir qualquer endpoint no frontend, confirme que ele existe em um `@Controller` do backend (rota, método HTTP, formato do body e da resposta).
- Todas as rotas ficam sob o prefixo `/api`; o frontend usa `REACT_APP_API_URL` como `baseURL`.
- Se a tarefa precisar de um endpoint que não existe, informe e pergunte antes de criá-lo.
- Mantenha os nomes de campos que a API já usa (ex.: `senha` no login/cadastro, `password` no reset). Não renomeie campos de contrato sem autorização.
- Endpoints conhecidamente inexistentes consumidos hoje pelo frontend: `/cart`, `/favorites`, `/navigation`. Não os trate como disponíveis.

## 8. Regras de TypeScript/JavaScript

- Frontend: JavaScript/JSX. **Não converta para TypeScript** sem autorização.
- Backend: TypeScript. Evite `any` em código novo quando o tipo for conhecido (DTOs, tipos do Prisma).
- Componentes funcionais com hooks; `export default function NomeDoComponente()`.
- Formatação segundo o `.prettierrc` de cada projeto (frontend: aspas duplas; backend: seguir `backend/.prettierrc`).
- Use `async/await` em vez de cadeias de `.then()`.
- Siga a convenção de nomes do arquivo/módulo que estiver editando (o projeto mistura português e inglês; não padronize por conta própria).

## 9. Regras de componentes reutilizáveis

- Antes de criar um componente, verifique `src/components/Ui/`, `src/components/Entity/` e os demais componentes existentes.
- Reutilize componentes, hooks, mappers, services e utilitários existentes quando fizer sentido.
- Não crie abstrações novas (wrappers, HOCs, hooks genéricos, factories) sem necessidade concreta na tarefa atual.
- Novos componentes de UI genéricos vão em `components/Ui/<Nome>/<Nome>.jsx` + `.css` e são exportados em `Ui/index.js`.
- Componentes específicos de uma página ficam junto dela (ex.: `pages/admin/Products/components/`).

## 10. Regras de Git

- Faça commit/push somente quando eu pedir.
- **Nunca execute sem minha confirmação explícita**: `git reset --hard`, `git push --force` (ou `--force-with-lease`), `git clean`, `git checkout -- <arquivo>`/`git restore` que descarte alterações, remoção de branches, rebase ou reescrita de histórico.
- Há muitas alterações não commitadas no repositório (incluindo imagens apagadas/renomeadas). Não as descarte, não as commite em lote e não as "arrume".
- `backend/` faz parte do repositório raiz (não há mais `backend/.git`); seus arquivos são rastreados pelo mesmo git do frontend. O `origin` só tem `main` (frontend antigo, sem o backend); `develop` existe apenas localmente. Não crie repositórios separados nem envie branches ao remoto sem autorização.
- Nunca commite arquivos `.env` ou credenciais.
- Mensagens de commit curtas e descritivas, em português.

## 11. Regras de segurança

- Nunca exiba, copie ou registre valores de `.env` / `backend/.env` (JWT_SECRET, DATABASE_URL, SMTP_PASS etc.).
- Não coloque segredos, tokens ou senhas no código.
- Novos endpoints de escrita (POST/PATCH/PUT/DELETE) devem considerar autenticação (`JwtAuthGuard`). Se a tarefa não pedir, informe a ausência em vez de alterar o comportamento existente.
- Novas rotas `/admin/*` no frontend devem considerar a proteção de rota. Não altere a proteção das rotas existentes sem autorização.
- Uploads: valide tipo e tamanho de arquivo em código novo.
- Não exponha o campo `senha` (hash) em respostas da API.

## 12. Regras para alterações no projeto

**Obrigatórias:**

1. **Investigue antes de implementar.** Leia o código relacionado (páginas, hooks, api, controllers, DTOs, schema) antes de escrever qualquer coisa.
2. **Não altere arquivos fora do escopo da tarefa.**
3. **Não faça refatorações oportunistas.**
4. **Não crie abstrações desnecessárias.**
5. **Reutilize** componentes, hooks, services e utilitários existentes quando fizer sentido.
6. **Não crie dados mock** quando existir ou deveria existir uma API real.
7. **Não invente endpoints.** Antes de consumir uma API, verifique se o endpoint realmente existe no backend.
8. **Não instale dependências sem justificar** a necessidade (e peça aprovação).
9. **Não altere a arquitetura sem minha autorização.**
10. **Não migre tecnologias** (React → Vue, CRA → Vite, JS → TS, ou qualquer outra) sem minha autorização explícita.
11. **Não altere banco de dados ou schema** (Prisma, migrations, SQL) sem minha autorização.
12. **Não execute operações destrutivas de Git** sem confirmação. Nunca `git reset --hard`, `git push --force` ou remoção de branches sem confirmação.
13. **Verifique depois de implementar**: lint, testes e build quando disponíveis (ver abaixo). Informe falhas com a saída real; não as esconda.
14. **Ao finalizar**, informe exatamente quais arquivos foram alterados/criados e o que foi feito em cada um.
15. **Problemas fora do escopo**: apenas informe; não corrija.

**Verificação disponível:**

| Onde | Comando | Observação |
|------|---------|------------|
| Frontend | `npm run build` | Também executa o ESLint do CRA |
| Frontend | `CI=true npm test` | Sem `CI=true` entra em modo watch. O `App.test.js` atual é o padrão do CRA e já falha |
| Backend | `npm run build` (em `backend/`) | Compilação TypeScript |
| Backend | `npx eslint "src/**/*.ts"` | O script `npm run lint` usa `--fix` e **modifica arquivos**; não use sem autorização |
| Backend | `npm test` (em `backend/`) | Jest |

Não rode `npm run deploy`, `npm run eject`, `npm run format` ou comandos Prisma que alterem o banco (`migrate`, `db push`, `db seed`, `migrate reset`) sem autorização.
