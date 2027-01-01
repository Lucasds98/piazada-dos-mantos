import adminMenu from "./adminMenu";

test("tamanhos são administrados em Configurações, sem item próprio no menu", () => {
  const itens = adminMenu.flatMap((grupo) => grupo.items);

  expect(itens.map((item) => item.to)).not.toContain("/admin/sizes");
  expect(itens.find((item) => item.label === "Configurações").to).toBe(
    "/admin/settings"
  );
});
