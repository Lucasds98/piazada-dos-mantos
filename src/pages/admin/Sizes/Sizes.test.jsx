import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import toast from "react-hot-toast";

import Sizes from "./index";
import * as api from "../../../api/sizes";
import { getAdminSettings } from "../../../api/adminSettings";

// Dados fictícios. A API é simulada em memória com o mesmo contrato do
// backend (/api/sizes): nome e slug únicos (409), exclusão recusada (409)
// para tamanho usado em alguma versão de produto.
jest.mock("../../../api/sizes", () => ({
  getSizes: jest.fn(),
  createSize: jest.fn(),
  updateSize: jest.fn(),
  deleteSize: jest.fn(),
}));

// Configurações (somente leitura nesta tela): mesmo contrato de
// GET /api/admin/settings ({ valores, versao, atualizadoEm, ausentes, invalidas })
jest.mock("../../../api/adminSettings", () => ({
  getAdminSettings: jest.fn(),
  updateAdminSettings: jest.fn(),
}));

function configuracoes({
  tamanhoEspecialPreco = 15,
  ausentes = [],
  invalidas = [],
} = {}) {
  return {
    valores: { personalizacaoPreco: 35, tamanhoEspecialPreco },
    versao: "v-teste",
    atualizadoEm: "2026-12-25T10:00:00.000Z",
    ausentes,
    invalidas,
  };
}

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

const GRADE = [
  { nome: "P", ordem: 1 },
  { nome: "M", ordem: 2 },
  { nome: "G", ordem: 3 },
  { nome: "GG", ordem: 4 },
  { nome: "2XL", ordem: 5 },
  { nome: "3XL", ordem: 6 },
  { nome: "4XL", ordem: 7 },
];

let db;
let vinculados;

function criarGrade() {
  return GRADE.map((item, i) => ({
    id: i + 1,
    nome: item.nome,
    slug: item.nome.toLowerCase(),
    codigoFornecedor: item.nome === "3XL" ? "XXXL" : null,
    ordem: item.ordem,
    ativo: true,
  }));
}

function erroApi(status, message) {
  const error = new Error(`HTTP ${status}`);
  error.response = { status, data: { statusCode: status, message } };
  return error;
}

function conflitoNomeSlug(data, id) {
  return db.some(
    (s) => s.id !== id && (s.nome === data.nome || s.slug === data.slug)
  );
}

// Mesma regra do backend (POST e PATCH): ordem única entre todos os tamanhos
function conflitoOrdem(ordem, id) {
  if (ordem === undefined) return null;

  const ocupado = db.find((s) => s.id !== id && s.ordem === ordem);

  return ocupado
    ? erroApi(
        409,
        `A posição ${ordem} já é usada pelo tamanho ${ocupado.nome}.`
      )
    : null;
}

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// user-event 13: as ações são síncronas, mas salvar/ativar/excluir (e a
// revalidação ao digitar) continuam em promessas (formulário, API simulada,
// recarga). O act assíncrono espera essas atualizações antes das
// verificações; sem ele o React avisa "not wrapped in act".
/* eslint-disable testing-library/no-unnecessary-act */
const user = {
  click: (element) =>
    act(async () => {
      userEvent.click(element);
    }),
  type: (element, text) =>
    act(async () => {
      userEvent.type(element, text);
    }),
  clear: (element) =>
    act(async () => {
      userEvent.clear(element);
    }),
};
/* eslint-enable testing-library/no-unnecessary-act */

// O wrapper da tabela (onde fica o aria-busy da recarga) não tem papel ARIA
function tabelaWrapper() {
  // eslint-disable-next-line testing-library/no-node-access
  return document.querySelector(".entity-table-wrapper");
}

beforeEach(() => {
  jest.clearAllMocks();

  db = criarGrade();
  vinculados = new Set();

  getAdminSettings.mockResolvedValue(configuracoes());

  api.getSizes.mockImplementation(async () =>
    [...db].sort((a, b) => a.ordem - b.ordem).map((s) => ({ ...s }))
  );

  api.createSize.mockImplementation(async (data) => {
    if (conflitoNomeSlug(data)) {
      throw erroApi(409, "Já existe um tamanho com este nome ou slug.");
    }

    const ordemOcupada = conflitoOrdem(data.ordem);
    if (ordemOcupada) throw ordemOcupada;

    const novo = { id: db.length + 100, ...data };
    db.push(novo);
    return novo;
  });

  api.updateSize.mockImplementation(async (id, data) => {
    if (
      (data.nome !== undefined || data.slug !== undefined) &&
      conflitoNomeSlug({ nome: data.nome, slug: data.slug }, id)
    ) {
      throw erroApi(409, "Já existe outro tamanho com este nome ou slug.");
    }

    const atual = db.find((s) => s.id === id);
    if (data.ordem !== undefined && data.ordem !== atual?.ordem) {
      const ordemOcupada = conflitoOrdem(data.ordem, id);
      if (ordemOcupada) throw ordemOcupada;
    }

    db = db.map((s) => (s.id === id ? { ...s, ...data } : s));
    return db.find((s) => s.id === id);
  });

  api.deleteSize.mockImplementation(async (id) => {
    if (vinculados.has(id)) {
      throw erroApi(
        409,
        "Não é possível excluir um tamanho que está vinculado a variantes de produtos."
      );
    }

    db = db.filter((s) => s.id !== id);
    return { success: true };
  });
});

function montar() {
  return render(
    <MemoryRouter>
      <Sizes />
    </MemoryRouter>
  );
}

function linha(nome) {
  return screen.getByText(nome, { selector: ".sizes-nome" }).closest("tr");
}

function celulas(nome) {
  return within(linha(nome)).getAllByRole("cell");
}

async function montarComLista() {
  montar();
  await screen.findByText("4XL", { selector: ".sizes-nome" });
}

function campo(placeholder) {
  return screen.getByPlaceholderText(placeholder);
}

async function abrirCadastro(user) {
  await user.click(screen.getByRole("button", { name: "Novo Tamanho" }));
  expect(
    screen.getByRole("heading", { name: "Novo Tamanho" })
  ).toBeInTheDocument();
}

async function abrirEdicao(user, nome) {
  await user.click(within(linha(nome)).getByTitle("Editar"));
  expect(
    screen.getByRole("heading", { name: "Editar Tamanho" })
  ).toBeInTheDocument();
}

async function preencher(user, placeholder, valor) {
  const input = campo(placeholder);
  await user.clear(input);
  if (valor !== "") await user.type(input, valor);
}

describe("Tamanhos — listagem", () => {
  test("lista a grade na ordem, com posição, tipo, fornecedor e status", async () => {
    await montarComLista();

    const nomes = screen
      .getAllByText(/./, { selector: ".sizes-nome" })
      .map((el) => el.textContent);
    expect(nomes).toEqual(["P", "M", "G", "GG", "2XL", "3XL", "4XL"]);

    const [, ordem, , fornecedor, status] = celulas("3XL");
    expect(ordem).toHaveTextContent("6");
    expect(fornecedor).toHaveTextContent("XXXL");
    expect(status).toHaveTextContent("Ativo");

    expect(celulas("M")[3]).toHaveTextContent("-");
  });

  test("identifica tamanhos especiais (ordem acima de 5) e normais", async () => {
    await montarComLista();

    for (const nome of ["P", "M", "G", "GG", "2XL"]) {
      const tipo = celulas(nome)[2];
      expect(tipo).toHaveTextContent("Normal");
      expect(tipo).not.toHaveTextContent("Especial");
    }

    for (const nome of ["3XL", "4XL"]) {
      const tipo = celulas(nome)[2];
      expect(tipo).toHaveTextContent("Especial");
      expect(tipo).toHaveTextContent("com adicional");
    }
  });

  test("explica a regra do adicional e que a ordem não é a numeração", async () => {
    await montarComLista();

    const aviso = screen.getByRole("note");
    expect(aviso).toHaveTextContent("não é a numeração do tamanho");
    expect(aviso).toHaveTextContent("Até a posição 5 o tamanho é normal");
    expect(aviso).toHaveTextContent("Acima de 5 ele é especial");
    for (const link of within(aviso).getAllByRole("link", {
      name: "Configurações",
    })) {
      expect(link).toHaveAttribute("href", "/admin/settings");
    }

    expect(
      screen.getByRole("columnheader", { name: "Posição (ordem)" })
    ).toBeInTheDocument();
  });

  test("mostra também os tamanhos inativos", async () => {
    db[1].ativo = false;
    await montarComLista();

    expect(celulas("M")[4]).toHaveTextContent("Inativo");
    expect(
      screen.getByRole("button", { name: "Ativar o tamanho M" })
    ).toBeInTheDocument();
  });

  test("pesquisa por nome, slug ou código do fornecedor", async () => {
    await montarComLista();

    await user.type(campo("Pesquisar tamanho..."), "xxxl");

    expect(screen.getAllByText(/./, { selector: ".sizes-nome" })).toHaveLength(
      1
    );
    expect(linha("3XL")).toBeInTheDocument();

    await user.clear(campo("Pesquisar tamanho..."));
    await user.type(campo("Pesquisar tamanho..."), "zzz");
    expect(screen.getByText("Nenhum registro encontrado.")).toBeInTheDocument();
  });
});

describe("Tamanhos — carregamento, erro e vazio", () => {
  test("1ª pintura: skeleton, sem 'lista vazia' antes da resposta", async () => {
    const resposta = adiado();
    api.getSizes.mockReturnValueOnce(resposta.promise);

    montar();

    expect(
      screen
        .getAllByRole("status")
        .some((el) => el.textContent.includes("Carregando tamanhos..."))
    ).toBe(true);
    expect(screen.getAllByTestId("entity-skeleton-row").length).toBe(8);
    expect(
      screen.queryByText("Nenhum tamanho cadastrado.")
    ).not.toBeInTheDocument();

    await act(async () => {
      resposta.resolve(criarGrade());
    });

    expect(screen.getByText("4XL", { selector: ".sizes-nome" })).toBeVisible();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("lista vazia: orienta o cadastro da grade", async () => {
    db = [];
    montar();

    expect(
      await screen.findByText("Nenhum tamanho cadastrado.")
    ).toBeInTheDocument();
    expect(screen.getByText(/P, M, G, GG, 2XL, 3XL, 4XL/)).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Novo Tamanho" })
    ).toBeInTheDocument();
  });

  test("erro ao carregar: mensagem e 'Tentar novamente' recarrega", async () => {
    api.getSizes.mockRejectedValueOnce(new Error("rede"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    montar();

    expect(
      await screen.findByText("Não foi possível carregar os tamanhos.")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Nenhum tamanho cadastrado.")
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(
      await screen.findByText("4XL", { selector: ".sizes-nome" })
    ).toBeInTheDocument();
    expect(api.getSizes).toHaveBeenCalledTimes(2);

    console.error.mockRestore();
  });

  test("recarga após salvar mantém a tabela (esmaecida), sem skeleton", async () => {
    await montarComLista();

    const recarga = adiado();
    api.getSizes.mockReturnValueOnce(recarga.promise);

    await user.click(
      screen.getByRole("button", { name: "Desativar o tamanho M" })
    );

    await waitFor(() =>
      expect(tabelaWrapper()).toHaveAttribute("aria-busy", "true")
    );
    expect(screen.queryAllByTestId("entity-skeleton-row")).toHaveLength(0);
    expect(linha("M")).toBeInTheDocument();

    await act(async () => {
      recarga.resolve(db.map((s) => ({ ...s })));
    });

    expect(tabelaWrapper()).not.toHaveAttribute("aria-busy");
  });
});

describe("Tamanhos — cadastro", () => {
  test("cadastra com slug automático e envia só os campos do contrato", async () => {
    db = criarGrade().filter((s) => s.nome !== "4XL");
    montar();
    await screen.findByText("3XL", { selector: ".sizes-nome" });

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "4XL");
    expect(campo("Ex.: 3xl")).toHaveValue("4xl");

    await user.type(campo("Ex.: 6"), "7");
    await user.type(campo("Ex.: XXXL"), " XXXXL ");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.createSize).toHaveBeenCalledTimes(1));
    expect(api.createSize).toHaveBeenCalledWith({
      nome: "4XL",
      slug: "4xl",
      codigoFornecedor: "XXXXL",
      ordem: 7,
      ativo: true,
    });

    expect(toast.success).toHaveBeenCalledWith("Tamanho 4XL cadastrado.");
    expect(
      screen.queryByRole("heading", { name: "Novo Tamanho" })
    ).not.toBeInTheDocument();
    expect(celulas("4XL")[2]).toHaveTextContent("Especial");
  });

  test("cadastro sem código do fornecedor envia null", async () => {
    db = [];
    montar();
    await screen.findByText("Nenhum tamanho cadastrado.");

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "P");
    await user.type(campo("Ex.: 6"), "1");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.createSize).toHaveBeenCalledWith({
        nome: "P",
        slug: "p",
        codigoFornecedor: null,
        ordem: 1,
        ativo: true,
      })
    );
  });

  test("prévia da ordem: até 5 normal, acima de 5 especial com adicional", async () => {
    await montarComLista();
    await abrirCadastro(user);

    expect(screen.queryByTestId("size-ordem-preview")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Não é a numeração do tamanho/)
    ).toBeInTheDocument();

    await preencher(user, "Ex.: 6", "5");
    expect(screen.getByTestId("size-ordem-preview")).toHaveTextContent(
      "Normal"
    );
    expect(screen.getByTestId("size-ordem-preview")).toHaveTextContent(
      "sem adicional"
    );

    await preencher(user, "Ex.: 6", "6");
    expect(screen.getByTestId("size-ordem-preview")).toHaveTextContent(
      "Especial"
    );
    expect(screen.getByTestId("size-ordem-preview")).toHaveTextContent(
      "recebe o adicional de tamanho especial"
    );
  });

  test("cadastra como inativo quando o status é desligado", async () => {
    db = [];
    montar();
    await screen.findByText("Nenhum tamanho cadastrado.");

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "G");
    await user.type(campo("Ex.: 6"), "3");
    await user.click(screen.getByRole("checkbox", { name: "Tamanho ativo" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.createSize).toHaveBeenCalledWith(
        expect.objectContaining({ nome: "G", ativo: false })
      )
    );
  });

  test("reabrir o cadastro não reaproveita o que foi digitado", async () => {
    await montarComLista();

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "5XL");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await abrirCadastro(user);
    expect(campo("Ex.: 3XL")).toHaveValue("");
    expect(campo("Ex.: 6")).toHaveValue(null);
  });
});

describe("Tamanhos — validação", () => {
  test("campos obrigatórios", async () => {
    await montarComLista();
    await abrirCadastro(user);

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Informe o tamanho.")).toBeInTheDocument();
    expect(screen.getByText("Informe o slug.")).toBeInTheDocument();
    expect(screen.getByText("Informe a posição na grade.")).toBeInTheDocument();
    expect(api.createSize).not.toHaveBeenCalled();
  });

  test.each([
    ["0", "Use um número de 1 a 999."],
    ["1000", "Use um número de 1 a 999."],
    ["2.5", "Use um número inteiro, sem vírgula."],
    ["3", "A posição 3 já é usada pelo tamanho G."],
  ])("ordem %s é recusada", async (ordem, mensagem) => {
    await montarComLista();
    await abrirCadastro(user);

    await user.type(campo("Ex.: 3XL"), "5XL");
    await preencher(user, "Ex.: 6", ordem);
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText(mensagem)).toBeInTheDocument();
    expect(api.createSize).not.toHaveBeenCalled();
  });

  test("nome e slug duplicados (sem diferenciar maiúsculas) e slug inválido", async () => {
    await montarComLista();
    await abrirCadastro(user);

    await user.type(campo("Ex.: 3XL"), "gg");
    await user.type(campo("Ex.: 6"), "8");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Já existe um tamanho com este nome.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Já existe um tamanho com este slug.")
    ).toBeInTheDocument();

    await preencher(user, "Ex.: 3XL", "5XL");
    await preencher(user, "Ex.: 3xl", "5 XL");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Use apenas letras minúsculas, números e hífen.")
    ).toBeInTheDocument();
    expect(api.createSize).not.toHaveBeenCalled();
  });

  test("nome com mais de 30 caracteres", async () => {
    await montarComLista();
    await abrirCadastro(user);

    await user.type(campo("Ex.: 3XL"), "X".repeat(31));
    await preencher(user, "Ex.: 3xl", "xg");
    await user.type(campo("Ex.: 6"), "8");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Use no máximo 30 caracteres.")
    ).toBeInTheDocument();
    expect(api.createSize).not.toHaveBeenCalled();
  });
});

describe("Tamanhos — edição", () => {
  test("carrega os dados, mantém o slug e salva pelo id", async () => {
    await montarComLista();
    await abrirEdicao(user, "3XL");

    expect(campo("Ex.: 3XL")).toHaveValue("3XL");
    expect(campo("Ex.: 3xl")).toHaveValue("3xl");
    expect(campo("Ex.: 6")).toHaveValue(6);
    expect(campo("Ex.: XXXL")).toHaveValue("XXXL");

    await preencher(user, "Ex.: 3XL", "XGG");
    expect(campo("Ex.: 3xl")).toHaveValue("3xl");

    await preencher(user, "Ex.: 6", "9");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.updateSize).toHaveBeenCalledTimes(1));
    expect(api.updateSize).toHaveBeenCalledWith(6, {
      nome: "XGG",
      slug: "3xl",
      codigoFornecedor: "XXXL",
      ordem: 9,
      ativo: true,
    });
    expect(toast.success).toHaveBeenCalledWith("Tamanho XGG atualizado.");
    expect(celulas("XGG")[1]).toHaveTextContent("9");
  });

  test("a própria ordem e o próprio nome não contam como duplicados", async () => {
    await montarComLista();
    await abrirEdicao(user, "2XL");

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.updateSize).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ nome: "2XL", ordem: 5 })
      )
    );
  });

  test("mudar a ordem de 5 para 6 transforma o tamanho em especial", async () => {
    db = criarGrade().filter((s) => s.nome !== "3XL");
    montar();
    await screen.findByText("2XL", { selector: ".sizes-nome" });

    expect(celulas("2XL")[2]).toHaveTextContent("Normal");

    await abrirEdicao(user, "2XL");
    await preencher(user, "Ex.: 6", "6");
    expect(screen.getByTestId("size-ordem-preview")).toHaveTextContent(
      "Especial"
    );
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(celulas("2XL")[2]).toHaveTextContent("Especial")
    );
  });
});

describe("Tamanhos — ativação e desativação", () => {
  test("desativa e reativa enviando somente o status", async () => {
    await montarComLista();

    await user.click(
      screen.getByRole("button", { name: "Desativar o tamanho M" })
    );

    await waitFor(() => expect(celulas("M")[4]).toHaveTextContent("Inativo"));
    expect(api.updateSize).toHaveBeenLastCalledWith(2, { ativo: false });
    expect(toast.success).toHaveBeenCalledWith("Tamanho M desativado.");

    await user.click(
      screen.getByRole("button", { name: "Ativar o tamanho M" })
    );

    await waitFor(() => expect(celulas("M")[4]).toHaveTextContent("Ativo"));
    expect(api.updateSize).toHaveBeenLastCalledWith(2, { ativo: true });
    expect(toast.success).toHaveBeenCalledWith("Tamanho M ativado.");
  });

  test("falha ao desativar mostra a mensagem e mantém o status", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    await montarComLista();

    api.updateSize.mockRejectedValueOnce(erroApi(500, undefined));

    await user.click(
      screen.getByRole("button", { name: "Desativar o tamanho M" })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível desativar o tamanho."
      )
    );
    expect(celulas("M")[4]).toHaveTextContent("Ativo");

    console.error.mockRestore();
  });
});

describe("Tamanhos — exclusão", () => {
  test("pede confirmação; cancelar não exclui", async () => {
    await montarComLista();

    await user.click(within(linha("4XL")).getByTitle("Excluir"));

    expect(
      screen.getByRole("heading", { name: "Excluir Tamanho" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tem certeza que deseja excluir o tamanho "4XL"\?/)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(api.deleteSize).not.toHaveBeenCalled();
    expect(linha("4XL")).toBeInTheDocument();
  });

  test("confirmar exclui e recarrega a lista", async () => {
    await montarComLista();

    await user.click(within(linha("4XL")).getByTitle("Excluir"));
    await user.click(
      screen.getByText("Excluir", { selector: ".ui-button__label" })
    );

    await waitFor(() =>
      expect(
        screen.queryByText("4XL", { selector: ".sizes-nome" })
      ).not.toBeInTheDocument()
    );
    expect(api.deleteSize).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith("Tamanho 4XL excluído.");
    expect(
      screen.queryByRole("heading", { name: "Excluir Tamanho" })
    ).not.toBeInTheDocument();
  });

  test("tamanho usado em produto (409): mensagem do backend e sugestão de desativar", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    vinculados.add(2);
    await montarComLista();

    await user.click(within(linha("M")).getByTitle("Excluir"));
    await user.click(
      screen.getByText("Excluir", { selector: ".ui-button__label" })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não é possível excluir um tamanho que está vinculado a variantes de produtos. Desative-o para deixar de oferecê-lo."
      )
    );
    expect(linha("M")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Excluir Tamanho" })
    ).not.toBeInTheDocument();

    console.error.mockRestore();
  });
});

describe("Tamanhos — permissões e erros da API", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    console.error.mockRestore();
  });

  async function tentarCadastrar(user) {
    await montarComLista();
    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "5XL");
    await user.type(campo("Ex.: 6"), "8");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
  }

  test("403 (não administrador): mensagem do backend e modal continua aberto", async () => {
    api.createSize.mockRejectedValueOnce(
      erroApi(403, "Acesso restrito a administradores.")
    );

    await tentarCadastrar(user);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Acesso restrito a administradores."
      )
    );
    expect(
      screen.getByRole("heading", { name: "Novo Tamanho" })
    ).toBeInTheDocument();
    expect(campo("Ex.: 3XL")).toHaveValue("5XL");
    expect(toast.success).not.toHaveBeenCalled();
  });

  test("409 do backend (nome/slug cadastrado por outra pessoa)", async () => {
    await montarComLista();

    // Outro administrador cadastrou 5XL depois que a lista foi carregada
    db.push({
      id: 50,
      nome: "5XL",
      slug: "5xl",
      codigoFornecedor: null,
      ordem: 8,
      ativo: true,
    });

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "5XL");
    await user.type(campo("Ex.: 6"), "9");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Já existe um tamanho com este nome ou slug."
      )
    );
    expect(
      screen.getByRole("heading", { name: "Novo Tamanho" })
    ).toBeInTheDocument();
  });

  test("400 com lista de validação usa a mensagem padrão", async () => {
    api.createSize.mockRejectedValueOnce(
      erroApi(400, ["ordem must be an integer number"])
    );

    await tentarCadastrar(user);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível salvar o tamanho."
      )
    );
  });

  test("falha de rede ao excluir usa a mensagem padrão", async () => {
    await montarComLista();
    api.deleteSize.mockRejectedValueOnce(new Error("Network Error"));

    await user.click(within(linha("P")).getByTitle("Excluir"));
    await user.click(
      screen.getByText("Excluir", { selector: ".ui-button__label" })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível excluir o tamanho."
      )
    );
    expect(linha("P")).toBeInTheDocument();
  });
});

describe("Tamanhos — código do fornecedor opcional na edição", () => {
  test("limpar o código na edição envia null", async () => {
    await montarComLista();
    await abrirEdicao(user, "3XL");

    expect(campo("Ex.: XXXL")).toHaveValue("XXXL");
    await preencher(user, "Ex.: XXXL", "");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.updateSize).toHaveBeenCalledWith(
        6,
        expect.objectContaining({ codigoFornecedor: null })
      )
    );
    expect(celulas("3XL")[3]).toHaveTextContent("-");
  });

  test("editar tamanho que não tem código mantém null", async () => {
    await montarComLista();
    await abrirEdicao(user, "M");

    expect(campo("Ex.: XXXL")).toHaveValue("");
    await preencher(user, "Ex.: 6", "9");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(api.updateSize).toHaveBeenCalledWith(2, {
        nome: "M",
        slug: "m",
        codigoFornecedor: null,
        ordem: 9,
        ativo: true,
      })
    );
  });
});

describe("Tamanhos — ordem já usada recusada pelo backend (lista desatualizada)", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    console.error.mockRestore();
  });

  test("cadastro (POST): 409 com o tamanho que ocupa a posição; modal continua aberto", async () => {
    await montarComLista();

    // Outro administrador ocupou a posição 8 depois que a lista foi carregada
    db.push({
      id: 60,
      nome: "5XL",
      slug: "5xl",
      codigoFornecedor: null,
      ordem: 8,
      ativo: true,
    });

    await abrirCadastro(user);
    await user.type(campo("Ex.: 3XL"), "6XL");
    await user.type(campo("Ex.: 6"), "8");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "A posição 8 já é usada pelo tamanho 5XL."
      )
    );
    expect(api.createSize).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("heading", { name: "Novo Tamanho" })
    ).toBeInTheDocument();
    expect(campo("Ex.: 6")).toHaveValue(8);
    expect(toast.success).not.toHaveBeenCalled();
  });

  test("edição (PATCH): alterar para posição ocupada nesse meio-tempo → 409; nada muda na lista", async () => {
    await montarComLista();

    db.push({
      id: 61,
      nome: "5XL",
      slug: "5xl",
      codigoFornecedor: null,
      ordem: 9,
      ativo: true,
    });

    await abrirEdicao(user, "2XL");
    await preencher(user, "Ex.: 6", "9");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "A posição 9 já é usada pelo tamanho 5XL."
      )
    );
    expect(
      screen.getByRole("heading", { name: "Editar Tamanho" })
    ).toBeInTheDocument();
    expect(db.find((s) => s.nome === "2XL").ordem).toBe(5);
  });
});

describe("Tamanhos — adicional de tamanho especial (Configurações)", () => {
  function blocoAdicional() {
    return within(screen.getByRole("note"));
  }

  test("configurado: mostra o valor atual e o link para Configurações", async () => {
    getAdminSettings.mockResolvedValue(
      configuracoes({ tamanhoEspecialPreco: 15 })
    );
    await montarComLista();

    const valor = await screen.findByTestId("sizes-adicional-valor");
    expect(valor.textContent.replace(/\s/g, " ")).toBe("R$ 15,00");
    expect(
      blocoAdicional().getByText(/Adicional atual por peça/)
    ).toBeInTheDocument();
    expect(
      blocoAdicional().getAllByRole("link", { name: "Configurações" })
    ).toHaveLength(2);
    expect(screen.queryByText(/não configurado/)).not.toBeInTheDocument();
  });

  test("configurado com zero: deixa claro que não há adicional", async () => {
    getAdminSettings.mockResolvedValue(
      configuracoes({ tamanhoEspecialPreco: 0 })
    );
    await montarComLista();

    expect(await screen.findByText(/\(sem adicional\)/)).toBeInTheDocument();
  });

  test("ausente: avisa que nenhum preço pode ser calculado e aponta Configurações", async () => {
    getAdminSettings.mockResolvedValue(
      configuracoes({
        tamanhoEspecialPreco: null,
        ausentes: ["tamanhoEspecialPreco"],
      })
    );
    await montarComLista();

    const aviso = await screen.findByText(
      "Adicional de tamanho especial não configurado."
    );
    expect(aviso).toBeInTheDocument();
    expect(
      blocoAdicional().getByText(/não consegue calcular o preço de nenhum/)
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("sizes-adicional-valor")
    ).not.toBeInTheDocument();
  });

  test("valor inválido gravado: avisa como pendência", async () => {
    getAdminSettings.mockResolvedValue(
      configuracoes({
        tamanhoEspecialPreco: null,
        invalidas: ["tamanhoEspecialPreco"],
      })
    );
    await montarComLista();

    expect(
      await screen.findByText(
        "Adicional de tamanho especial com valor inválido."
      )
    ).toBeInTheDocument();
  });

  test("carregando: skeleton próprio, sem valor nem aviso", async () => {
    const resposta = adiado();
    getAdminSettings.mockReturnValueOnce(resposta.promise);
    await montarComLista();

    expect(
      screen
        .getAllByRole("status")
        .some((el) =>
          el.textContent.includes(
            "Consultando o adicional de tamanho especial..."
          )
        )
    ).toBe(true);
    expect(
      screen.queryByTestId("sizes-adicional-valor")
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/não configurado/)).not.toBeInTheDocument();

    await act(async () => {
      resposta.resolve(configuracoes({ tamanhoEspecialPreco: 20 }));
    });

    expect(screen.getByTestId("sizes-adicional-valor")).toHaveTextContent(
      "20,00"
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("falha ao consultar: mensagem, 'Tentar novamente' consulta de novo e a lista continua", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getAdminSettings.mockRejectedValueOnce(
      erroApi(403, "Acesso restrito a administradores.")
    );
    await montarComLista();

    expect(
      await screen.findByText(
        "Não foi possível consultar o adicional de tamanho especial."
      )
    ).toBeInTheDocument();
    expect(linha("3XL")).toBeInTheDocument();

    await user.click(
      blocoAdicional().getByRole("button", { name: "Tentar novamente" })
    );

    expect(
      await screen.findByTestId("sizes-adicional-valor")
    ).toHaveTextContent("15,00");
    expect(getAdminSettings).toHaveBeenCalledTimes(2);

    console.error.mockRestore();
  });

  test("consulta a configuração uma única vez e nunca a altera", async () => {
    await montarComLista();
    await screen.findByTestId("sizes-adicional-valor");

    // Salvar e ativar/desativar tamanhos não consultam de novo
    await user.click(
      screen.getByRole("button", { name: "Desativar o tamanho M" })
    );
    await waitFor(() => expect(celulas("M")[4]).toHaveTextContent("Inativo"));

    const { updateAdminSettings } = jest.requireMock(
      "../../../api/adminSettings"
    );
    expect(getAdminSettings).toHaveBeenCalledTimes(1);
    expect(updateAdminSettings).not.toHaveBeenCalled();
  });
});
