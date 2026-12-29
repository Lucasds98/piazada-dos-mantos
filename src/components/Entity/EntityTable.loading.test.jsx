import fs from "fs";
import path from "path";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Skeleton, SkeletonRegion } from "../Ui";
import EntityPage from "./EntityPage";
import EntityTable from "./EntityTable";

const COLUMNS = [
  { key: "nome", label: "Nome", width: "40%" },
  { key: "sigla", label: "Sigla" },
  { key: "ativo", label: "Status", align: "center", type: "status" },
];

const ROWS = [
  { id: 1, nome: "Registro A", sigla: "AA", ativo: true },
  { id: 2, nome: "Registro B", sigla: "BB", ativo: false },
];

const skeletonRows = () => screen.queryAllByTestId("entity-skeleton-row");

describe("Ui/Skeleton", () => {
  test("bloco é decorativo (aria-hidden) e mantém classe e estilos de quem já usa", () => {
    const { container } = render(
      <Skeleton variant="rect" height={52} radius={10} />
    );
    const bloco = container.firstChild;

    expect(bloco).toHaveAttribute("aria-hidden", "true");
    expect(bloco).toHaveClass(
      "mantos-skeleton",
      "mantos-skeleton--rect",
      "mantos-skeleton--animation"
    );
    expect(bloco).toHaveStyle({ height: "52px", borderRadius: "10px" });
  });

  test("SkeletonRegion anuncia o carregamento para leitores de tela", () => {
    render(
      <SkeletonRegion label="Carregando países...">
        <Skeleton />
      </SkeletonRegion>
    );

    const regiao = screen.getByRole("status");
    expect(regiao).toHaveTextContent("Carregando países...");
    expect(regiao).toHaveAttribute("aria-busy", "true");
  });

  test("CSS respeita prefers-reduced-motion e esconde o texto só visualmente", () => {
    const css = fs.readFileSync(
      path.join(__dirname, "../Ui/Skeleton/Skeleton.css"),
      "utf8"
    );

    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.mantos-skeleton--animation\s*\{\s*animation: none;/
    );
    expect(css).toMatch(/\.mantos-skeleton-region__label\s*\{[^}]*clip:/);
    // "rect" segue sem estilo próprio: o visual atual vem só das props
    expect(css).not.toMatch(/\.mantos-skeleton--rect\b/);
  });
});

describe("EntityTable — estados de carregamento", () => {
  test("loading: skeleton com o cabeçalho real e a quantidade de linhas pedida", () => {
    render(
      <EntityTable
        columns={COLUMNS}
        rows={[]}
        loading
        skeletonRows={5}
        loadingLabel="Carregando registros..."
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Carregando registros..."
    );
    const cabecalhos = screen
      .getAllByRole("columnheader")
      .map((th) => th.textContent);
    expect(cabecalhos).toEqual(["Nome", "Sigla", "Status", "Ações"]);
    expect(skeletonRows()).toHaveLength(5);
    expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Nenhum registro encontrado.")
    ).not.toBeInTheDocument();
  });

  test("padrão: 8 linhas", () => {
    render(<EntityTable columns={COLUMNS} rows={[]} loading />);
    expect(skeletonRows()).toHaveLength(8);
  });

  test("loading com linhas antigas também mostra skeleton (troca de página/filtro)", () => {
    render(<EntityTable columns={COLUMNS} rows={ROWS} loading />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText("Registro A")).not.toBeInTheDocument();
  });

  test("refreshing: mantém as linhas esmaecidas, sem skeleton", () => {
    const { container } = render(
      <EntityTable columns={COLUMNS} rows={ROWS} refreshing />
    );

    expect(screen.getByText("Registro A")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    const wrapper = container.querySelector(".entity-table-wrapper");
    expect(wrapper).toHaveClass("entity-resultado--carregando");
    expect(wrapper).toHaveAttribute("aria-busy", "true");
  });

  test("resposta recebida: tabela real, sem skeleton nem aria-busy", () => {
    const { container } = render(<EntityTable columns={COLUMNS} rows={ROWS} />);

    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      container.querySelector(".entity-table-wrapper")
    ).not.toHaveAttribute("aria-busy");
  });

  test("vazio: mensagem, sem skeleton", () => {
    render(<EntityTable columns={COLUMNS} rows={[]} />);
    expect(screen.getByText("Nenhum registro encontrado.")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("EntityPage — erro separado de vazio", () => {
  const base = {
    title: "Registros",
    buttonLabel: "Novo",
    search: "",
    setSearch: () => {},
    columns: COLUMNS,
    rows: [],
  };

  test("erro: mensagem e 'Tentar novamente', sem skeleton nem 'lista vazia'", () => {
    const onRetry = jest.fn();
    render(
      <EntityPage
        {...base}
        loading={false}
        error={new Error("falha")}
        errorTitle="Não foi possível carregar os registros."
        onRetry={onRetry}
      />
    );

    expect(
      screen.getByText("Não foi possível carregar os registros.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Nenhum registro encontrado.")
    ).not.toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test("título, busca e botão de criar continuam visíveis durante o skeleton", () => {
    render(<EntityPage {...base} loading loadingLabel="Carregando..." />);

    expect(
      screen.getByRole("heading", { name: "Registros" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo" })).toBeInTheDocument();
    expect(within(screen.getByRole("status")).getAllByRole("row").length).toBe(
      9
    );
  });
});
