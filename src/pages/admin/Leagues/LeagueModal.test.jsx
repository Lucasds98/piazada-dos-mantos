import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import LeagueModal from "./LeagueModal";

// IDs e nomes fictícios: nada vem da API real
jest.mock("../../../hooks/useSports", () => () => ({
  sports: [
    { id: 71, nome: "Esporte Fictício A" },
    { id: 72, nome: "Esporte Fictício B" },
  ],
}));

jest.mock("../../../hooks/useCountries", () => () => ({
  countries: [
    { id: 81, nome: "País Fictício A" },
    { id: 82, nome: "País Fictício B" },
  ],
}));

const LOGO = "https://exemplo.invalid/escudo.png";

function abrir(league = null) {
  const onSave = jest.fn().mockResolvedValue(undefined);

  render(
    <LeagueModal open league={league} onClose={() => {}} onSave={onSave} />
  );

  return onSave;
}

// O <label> do Select não é associado ao <select>; localiza pelo wrapper
const campo = (rotulo) =>
  screen
    .getByText(rotulo, { selector: "label" })
    .closest(".mantos-select-wrapper")
    .querySelector("select");
const esporte = () => campo("Esporte");
const pais = () => campo("País");

describe("LeagueModal — selects ligados ao React Hook Form", () => {
  test("nova liga: esporte e país escolhidos chegam ao onSave como números", async () => {
    const onSave = abrir();

    userEvent.type(screen.getByPlaceholderText("Premier League"), "Liga Teste");
    userEvent.selectOptions(esporte(), "71");
    userEvent.selectOptions(pais(), "82");
    userEvent.type(screen.getByPlaceholderText(/brasileirao\.png/), LOGO);
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));

    expect(onSave.mock.calls[0][0]).toMatchObject({
      nome: "Liga Teste",
      slug: "liga-teste",
      logo: LOGO,
      sportId: 71,
      countryId: 82,
    });
    expect(screen.queryByText("Selecione um esporte.")).not.toBeInTheDocument();
    expect(screen.queryByText("Selecione um país.")).not.toBeInTheDocument();
  });

  test("validação mantida: sem esporte e país, mostra os erros e não salva", async () => {
    const onSave = abrir();

    userEvent.type(screen.getByPlaceholderText("Premier League"), "Liga Teste");
    userEvent.type(screen.getByPlaceholderText(/brasileirao\.png/), LOGO);
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Selecione um esporte.")
    ).toBeInTheDocument();
    expect(screen.getByText("Selecione um país.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  test("validação mantida: voltar ao placeholder ('Selecione...') é recusado", async () => {
    const onSave = abrir();

    userEvent.type(screen.getByPlaceholderText("Premier League"), "Liga Teste");
    userEvent.type(screen.getByPlaceholderText(/brasileirao\.png/), LOGO);
    userEvent.selectOptions(esporte(), "71");
    userEvent.selectOptions(esporte(), "");
    userEvent.selectOptions(pais(), "81");
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Selecione um esporte.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Selecione um país.")).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  test("edição: abre com os valores atuais e salva sem alterar", async () => {
    const onSave = abrir({
      id: 5,
      nome: "Liga Existente",
      slug: "liga-existente",
      logo: LOGO,
      sportId: 72,
      countryId: 81,
    });

    expect(esporte()).toHaveValue("72");
    expect(pais()).toHaveValue("81");

    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      id: 5,
      sportId: 72,
      countryId: 81,
    });
  });

  test("edição: trocar esporte e país é enviado (não fica o valor antigo)", async () => {
    const onSave = abrir({
      id: 5,
      nome: "Liga Existente",
      slug: "liga-existente",
      logo: LOGO,
      sportId: 72,
      countryId: 81,
    });

    userEvent.selectOptions(esporte(), "71");
    userEvent.selectOptions(pais(), "82");
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      id: 5,
      sportId: 71,
      countryId: 82,
    });
  });
});
