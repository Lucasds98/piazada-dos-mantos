import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";

import Settings from "./index";
import { getAdminSettings } from "../../../api/adminSettings";
import { getSizeGrades, updateSizeGrade } from "../../../api/sizes";

// Mesmo contrato do backend (GET /sizes/grades e PUT /sizes/grades/:grade)
jest.mock("../../../api/sizes", () => ({
  getSizeGrades: jest.fn(),
  updateSizeGrade: jest.fn(),
}));
jest.mock("../../../api/adminSettings", () => ({
  getAdminSettings: jest.fn(),
  updateAdminSettings: jest.fn(),
}));
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const size = (id, nome, campos = {}) => ({
  id,
  nome,
  codigoFornecedor: null,
  ordem: id,
  ativo: true,
  especial: false,
  adicional: null,
  versoesVinculadas: 0,
  ...campos,
});

let grades;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});

  grades = [
    {
      grade: "ADULTO",
      versao: "a1",
      tamanhos: [
        size(1, "P", { versoesVinculadas: 2 }),
        size(2, "M"),
        size(3, "3XL", { especial: true }),
      ],
    },
    { grade: "INFANTIL", versao: "i1", tamanhos: [] },
  ];

  getAdminSettings.mockResolvedValue({
    valores: {
      freteGratisAcimaDe: 300,
      faixa1MaxKm: 7,
      faixa1Valor: 10,
      faixa2MaxKm: 10,
      faixa2Valor: 15,
      faixa3Valor: 20,
      origemCep: "83321090",
      cidadesCobertura: ["Curitiba"],
      personalizacaoPreco: 35,
      tamanhoEspecialPreco: 15,
    },
    versao: "v",
    atualizadoEm: null,
    ausentes: [],
    invalidas: [],
  });
  getSizeGrades.mockImplementation(async () => grades);
  updateSizeGrade.mockImplementation(async (grade, { tamanhos }) => ({
    grade,
    versao: "nova",
    tamanhos: tamanhos.map((t, i) =>
      size(t.id ?? 100 + i, t.nome, { ...t, id: t.id ?? 100 + i })
    ),
  }));
});

afterEach(() => console.error.mockRestore());

async function abrir() {
  render(
    <MemoryRouter initialEntries={["/admin/settings"]}>
      <Link to="/admin">Outra tela</Link>
      <Settings />
    </MemoryRouter>
  );

  const adulto = within(
    await screen.findByRole("region", { name: "Grade adulto" })
  );
  const infantil = within(
    screen.getByRole("region", { name: "Grade infantil (Kids)" })
  );

  return { adulto, infantil };
}

const nomes = (grade) =>
  grade.queryAllByLabelText(/^Tamanho na posição/).map((campo) => campo.value);
const clicar = (grade, name) =>
  userEvent.click(grade.getByRole("button", { name }));
const salvar = async (grade) => {
  // Espera a gravação simulada e a tela refletir a resposta
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => clicar(grade, "Salvar grade"));
};

test("mostra as duas grades; infantil vazia e nada a salvar", async () => {
  const { adulto, infantil } = await abrir();

  expect(nomes(adulto)).toEqual(["P", "M", "3XL"]);
  expect(infantil.getByText(/Nenhum tamanho nesta grade/)).toBeInTheDocument();
  expect(adulto.getByLabelText("Adicional de 3XL")).toHaveValue("PADRAO");
  expect(
    within(adulto.getByLabelText("Adicional de 3XL")).getByText(/Padrão \(R\$/)
  ).toBeInTheDocument();
  expect(adulto.getByRole("button", { name: "Salvar grade" })).toBeDisabled();
});

test("tamanho em uso não pode ser removido", async () => {
  const { adulto } = await abrir();

  expect(adulto.getByRole("button", { name: "Remover P" })).toBeDisabled();
  expect(
    adulto.getByText(/Em uso em 2 versões de produto: não pode/)
  ).toBeInTheDocument();
  expect(adulto.getByRole("button", { name: "Remover M" })).toBeEnabled();
});

test("adiciona, renomeia, reordena e remove; salva só a grade editada", async () => {
  const { adulto } = await abrir();

  clicar(adulto, "Subir 3XL");
  clicar(adulto, "Remover M");
  userEvent.type(adulto.getByLabelText("Tamanho na posição 1"), "-A");
  clicar(adulto, "Adicionar tamanho");
  userEvent.type(adulto.getByLabelText("Tamanho na posição 3"), "GG");

  expect(adulto.getByText(/1 a remover/)).toBeInTheDocument();
  await salvar(adulto);

  expect(updateSizeGrade).toHaveBeenCalledTimes(1);
  const [grade, payload] = updateSizeGrade.mock.calls[0];
  expect(grade).toBe("ADULTO");
  expect(payload.versao).toBe("a1");
  expect(payload.removidos).toEqual([2]);
  expect(payload.tamanhos.map((t) => [t.id, t.nome, t.especial])).toEqual([
    [1, "P-A", false],
    [3, "3XL", true],
    [undefined, "GG", false],
  ]);
  expect(nomes(adulto)).toEqual(["P-A", "3XL", "GG"]);
  expect(adulto.getByText("Nenhuma alteração")).toBeInTheDocument();
});

test("grade infantil aceita valor próprio de adicional", async () => {
  const { infantil } = await abrir();

  clicar(infantil, "Adicionar tamanho");
  userEvent.type(infantil.getByLabelText("Tamanho na posição 1"), "16");
  userEvent.selectOptions(
    infantil.getByLabelText("Adicional de 16"),
    "PROPRIO"
  );
  await salvar(infantil);

  // Sem o valor: avisa no campo e não envia
  expect(infantil.getByText(/Use um valor em reais/)).toBeInTheDocument();
  expect(updateSizeGrade).not.toHaveBeenCalled();

  userEvent.type(infantil.getByLabelText("Valor do adicional de 16"), "7,50");
  await salvar(infantil);

  expect(updateSizeGrade).toHaveBeenCalledWith(
    "INFANTIL",
    expect.objectContaining({
      tamanhos: [
        expect.objectContaining({ nome: "16", especial: true, adicional: 7.5 }),
      ],
    })
  );
});

test("nome vazio ou repetido não é enviado", async () => {
  const { adulto } = await abrir();

  clicar(adulto, "Adicionar tamanho");
  await salvar(adulto);
  expect(adulto.getByText("Informe o tamanho.")).toBeInTheDocument();

  userEvent.type(adulto.getByLabelText("Tamanho na posição 4"), " p ");
  expect(adulto.getAllByText("Tamanho repetido nesta grade.")).toHaveLength(2);
  expect(updateSizeGrade).not.toHaveBeenCalled();
});

test("conflito (409): mantém o digitado e oferece recarregar só a grade", async () => {
  updateSizeGrade.mockRejectedValueOnce({
    response: { status: 409, data: { message: "Esta grade foi alterada." } },
  });
  const { adulto } = await abrir();

  clicar(adulto, "Descer P");
  await salvar(adulto);

  expect(adulto.getByRole("alert")).toHaveTextContent(
    "Esta grade foi alterada."
  );
  expect(nomes(adulto)).toEqual(["M", "P", "3XL"]);

  grades = [
    { ...grades[0], versao: "a2", tamanhos: [size(9, "U")] },
    grades[1],
  ];
  clicar(adulto, /Recarregar esta grade/);

  await waitFor(() => expect(nomes(adulto)).toEqual(["U"]));
  expect(adulto.queryByRole("alert")).not.toBeInTheDocument();
});

test("sair com a grade alterada pede confirmação (uma só pergunta)", async () => {
  const { adulto } = await abrir();

  clicar(adulto, "Descer P");
  userEvent.click(screen.getByRole("link", { name: "Outra tela" }));

  expect(await screen.findAllByText("Sair sem salvar?")).toHaveLength(1);
  expect(screen.getByText(/Há 1 alteração não salva/)).toBeInTheDocument();
});

test("falha ao carregar as grades não bloqueia as demais configurações", async () => {
  getSizeGrades.mockRejectedValueOnce(new Error("rede"));
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  );

  expect(
    await screen.findByText("Não foi possível carregar as grades de tamanhos.")
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Tamanho especial")).toHaveValue("15,00");

  userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(
    await screen.findByRole("region", { name: "Grade adulto" })
  ).toBeInTheDocument();
});
