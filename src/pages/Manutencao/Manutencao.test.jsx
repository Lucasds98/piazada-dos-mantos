import fs from "fs";
import path from "path";

import { render, screen } from "@testing-library/react";

import Manutencao from "./Manutencao";

const TITULO = "Estamos preparando um novo manto para você!";
const MENSAGEM =
  "Nossa loja está passando por uma reformulação. Em breve estaremos de volta!";

const RAIZ = path.resolve(__dirname, "..", "..", "..");
const PAGINA_ESTATICA = fs.readFileSync(
  path.join(RAIZ, "public", "404.html"),
  "utf8"
);
const CSS = fs.readFileSync(path.join(__dirname, "Manutencao.css"), "utf8");

test("mostra logo, 404, título e mensagem", () => {
  render(<Manutencao />);

  expect(
    screen.getByRole("heading", { level: 1, name: TITULO })
  ).toBeInTheDocument();
  expect(screen.getByText(MENSAGEM)).toBeInTheDocument();
  expect(
    screen.getByRole("img", { name: "Piazada dos Mantos" })
  ).toHaveAttribute("src", "/images/logo.png");
  expect(
    screen.getByText("Erro 404: página indisponível no momento.")
  ).toBeInTheDocument();
});

test("não tem links nem botões (nada leva à loja ou ao painel)", () => {
  render(<Manutencao />);

  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});

// A meta tag fica no <head>, fora do alcance das consultas da Testing Library
function metaRobots() {
  // eslint-disable-next-line testing-library/no-node-access
  return [...document.head.getElementsByTagName("meta")]
    .filter((meta) => meta.name === "robots")
    .map((meta) => meta.content);
}

test("título da aba e noindex, removido ao sair da página", () => {
  document.title = "Antes";

  const { unmount } = render(<Manutencao />);

  expect(document.title).toBe("Piazada dos Mantos — Em breve");
  expect(metaRobots()).toEqual(["noindex"]);

  unmount();

  expect(document.title).toBe("Antes");
  expect(metaRobots()).toEqual([]);
});

describe("public/404.html (servida pela Vercel com HTTP 404)", () => {
  test("usa o mesmo CSS da versão React", () => {
    // Compara sem espaços: o Prettier reindenta o CSS dentro de <style>
    const semEspacos = (texto) => texto.replace(/\s+/g, "");
    const inicio = '<style id="manut-css">';
    const corpo = PAGINA_ESTATICA.slice(
      PAGINA_ESTATICA.indexOf(inicio) + inicio.length
    );

    expect(semEspacos(corpo.slice(0, corpo.indexOf("</style>")))).toBe(
      semEspacos(CSS)
    );
  });

  test("tem os mesmos textos, noindex e nenhum script", () => {
    const texto = PAGINA_ESTATICA.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

    expect(texto).toContain(TITULO);
    expect(texto).toContain(MENSAGEM);
    expect(texto).toContain("Erro 404: página indisponível no momento.");
    expect(PAGINA_ESTATICA).toContain('<html lang="pt-BR">');
    expect(PAGINA_ESTATICA).toContain(
      '<meta name="robots" content="noindex" />'
    );
    expect(PAGINA_ESTATICA).not.toMatch(/<script/i);
    expect(PAGINA_ESTATICA).not.toMatch(/<a\s/i);
  });
});
