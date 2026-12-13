# Arquitetura

## Navegação da loja (menu e rotas de futebol)

O menu da loja (Sidebar no desktop e HeaderMobile no celular) é montado por
`src/hooks/useNavigation.js` a partir de `GET /sports`, `GET /teams` e
`GET /products`, na árvore **Esporte → País → Liga → Time**. Entram somente
times com ao menos um produto ativo.

| Item do menu | Clique no nome                         | Seta            |
| ------------ | -------------------------------------- | --------------- |
| Esporte      | expande/recolhe (não há listagem)      | —               |
| País         | `/futebol/:pais` (página `Liga`)       | expande/recolhe |
| Liga         | `/futebol/:pais/:liga` (página `Liga`) | expande/recolhe |
| Time         | `/futebol/:pais/:liga/:time` (`Time`)  | —               |

As listagens de país e liga (`useLeagueProducts`) filtram `GET /products` pelo
time do produto (`Team.countryId` e `Team.leagueId`), no mesmo recorte do menu.
Liga e país não têm relação com a categoria do produto (`/categoria/:slug`).

### Limitação conhecida: somente futebol

As rotas públicas existem apenas com o prefixo fixo `/futebol/` (`src/App.jsx`),
mas `useNavigation` monta os caminhos com o slug do esporte
(`/${sport.slug}/...`).

- Hoje só existe o esporte "Futebol" (slug `futebol`), então os caminhos
  coincidem com as rotas.
- Se outro esporte for cadastrado com produtos (ex.: basquete), ele aparece no
  menu, mas os links de país, liga e time dele (`/basquete/...`) não
  correspondem a nenhuma rota e não abrem.
- A página `Time` e as listagens `Liga` também não conferem o esporte: buscam
  o time, a liga e o país apenas pelos slugs.

Para suportar outros esportes será preciso decidir entre rotas com o esporte
como parâmetro (`/:esporte/:pais/...`) ou um prefixo por esporte, e validar o
esporte nas páginas. Fora do escopo atual.
