import adminMenu from "./adminMenu";

test("menu do admin tem Tamanhos em Cadastros, apontando para /admin/sizes", () => {
  const cadastros = adminMenu.find((grupo) => grupo.title === "Cadastros");
  const item = cadastros.items.find((i) => i.label === "Tamanhos");

  expect(item).toBeDefined();
  expect(item.to).toBe("/admin/sizes");
  expect(item.icon).toBeDefined();
});
