import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamModal from "./TeamModal";

// IDs e nomes fictícios: nada vem da API real
jest.mock("../../../hooks/useLeague", () => () => ({
  leagues: [
    { id: 91, nome: "Liga Fictícia A" },
    { id: 92, nome: "Liga Fictícia B" },
  ],
}));

jest.mock("../../../hooks/useCountries", () => () => ({
  countries: [
    { id: 81, nome: "País Fictício A" },
    { id: 82, nome: "País Fictício B" },
  ],
}));

const campo = (rotulo) =>
  screen
    .getByText(rotulo, { selector: "label" })
    .closest(".mantos-select-wrapper")
    .querySelector("select");

function abrir(team = null) {
  const onSave = jest.fn().mockResolvedValue(undefined);

  render(<TeamModal open team={team} onClose={() => {}} onSave={onSave} />);

  return onSave;
}

describe("TeamModal — selects ligados ao React Hook Form", () => {
  test("novo time: liga e país escolhidos chegam ao onSave como números", async () => {
    const onSave = abrir();

    userEvent.type(screen.getAllByRole("textbox")[0], "Time Teste");
    userEvent.selectOptions(campo("Liga"), "92");
    userEvent.selectOptions(campo("País"), "81");
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      nome: "Time Teste",
      leagueId: 92,
      countryId: 81,
    });
  });

  test("validação mantida: sem liga e país, mostra os erros e não salva", async () => {
    const onSave = abrir();

    userEvent.type(screen.getAllByRole("textbox")[0], "Time Teste");
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Selecione uma liga.")).toBeInTheDocument();
    expect(screen.getByText("Selecione um país.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  test("edição: trocar liga e país é enviado (não fica o valor antigo)", async () => {
    const onSave = abrir({
      id: 9,
      nome: "Time Existente",
      slug: "time-existente",
      logo: "",
      leagueId: 91,
      countryId: 82,
    });

    expect(campo("Liga")).toHaveValue("91");
    expect(campo("País")).toHaveValue("82");

    userEvent.selectOptions(campo("Liga"), "92");
    userEvent.selectOptions(campo("País"), "81");
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      id: 9,
      leagueId: 92,
      countryId: 81,
    });
  });
});
