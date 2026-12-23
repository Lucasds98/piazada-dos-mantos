import { getSafeRedirect } from "./authRedirect";

test("usa a página de origem (objeto location)", () => {
  expect(getSafeRedirect({ from: { pathname: "/produto/92" } })).toBe(
    "/produto/92"
  );
});

test("preserva busca e âncora", () => {
  expect(
    getSafeRedirect({
      from: { pathname: "/buscar", search: "?q=retr%C3%B4", hash: "#lista" },
    })
  ).toBe("/buscar?q=retr%C3%B4#lista");
});

test("aceita origem em texto", () => {
  expect(getSafeRedirect({ from: "/favoritos" })).toBe("/favoritos");
});

test.each([
  ["sem state", undefined],
  ["state vazio", {}],
  ["from nulo", { from: null }],
  ["pathname inválido", { from: { pathname: 123 } }],
])("%s vai para o início", (_, state) => {
  expect(getSafeRedirect(state)).toBe("/");
});

test.each([
  "//site-externo.com",
  "/\\site-externo.com",
  "https://site-externo.com",
  "mailto:contato@exemplo.invalid",
  "produto/92",
])("destino externo ou inválido %p é ignorado", (from) => {
  expect(getSafeRedirect({ from })).toBe("/");
});

test.each([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password?token=x",
])("páginas de autenticação %p não são destino", (pathname) => {
  expect(getSafeRedirect({ from: pathname })).toBe("/");
});

test("fallback configurável", () => {
  expect(getSafeRedirect(undefined, "/minha-conta")).toBe("/minha-conta");
});
