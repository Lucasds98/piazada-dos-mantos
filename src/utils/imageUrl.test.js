import fs from "fs";
import path from "path";

import {
  PLACEHOLDER_IMAGE,
  legacyProductImageUrl,
  legacyProductThumbUrl,
  resolveImageUrl,
} from "./imageUrl";

const R2 =
  "https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg";

describe("resolveImageUrl", () => {
  it("mantém URLs absolutas do R2 como vieram da API", () => {
    expect(resolveImageUrl(R2)).toBe(R2);
    expect(resolveImageUrl(`  ${R2}  `)).toBe(R2);
    expect(resolveImageUrl("http://localhost:9000/x.jpg")).toBe(
      "http://localhost:9000/x.jpg"
    );
  });

  it("mantém caminhos antigos /images, sem migração", () => {
    const antigo = "/images/brasil/serie-a/flamengo/24-25-01/variants/7/00.jpg";

    expect(resolveImageUrl(antigo)).toBe(antigo);
  });

  it("caminho relativo sem barra passa a partir da raiz do site", () => {
    expect(resolveImageUrl("images/x.jpg")).toBe("/images/x.jpg");
  });

  it("pré-visualização local (blob:) é mantida", () => {
    expect(resolveImageUrl("blob:http://localhost/abc")).toBe(
      "blob:http://localhost/abc"
    );
  });

  it.each([[null], [undefined], [""], ["   "], [42], [{}]])(
    "sem imagem (%p): devolve o fallback",
    (valor) => {
      // Padrão: placeholder da loja; null quando a tela pede a própria reserva
      expect(resolveImageUrl(valor)).toBe(PLACEHOLDER_IMAGE);
      expect(resolveImageUrl(valor, null)).toBeNull();
    }
  );

  it.each([
    // Montado para não parecer uma URL de script no código
    [["javascript", "alert(1)"].join(":")],
    ["data:text/html,<b>x</b>"],
    ["//outro-host.com/x.jpg"],
    ["file:///C:/x.jpg"],
  ])("recusa esquemas que não são imagens da loja (%s)", (valor) => {
    expect(resolveImageUrl(valor)).toBe(PLACEHOLDER_IMAGE);
    expect(resolveImageUrl(valor, null)).toBeNull();
  });

  it("o placeholder aponta para um arquivo PNG que existe em public/", () => {
    const arquivo = path.join(process.cwd(), "public", PLACEHOLDER_IMAGE);

    expect(PLACEHOLDER_IMAGE).toBe("/images/logo.png");
    expect(fs.existsSync(arquivo)).toBe(true);
    // Assinatura PNG: é uma imagem de verdade, não um arquivo vazio
    expect(fs.readFileSync(arquivo).subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  });
});

describe("imagens antigas do produto (legado)", () => {
  const product = {
    folder: "23-24-01",
    team: {
      slug: "athletico-paranaense",
      league: { slug: "brasileirao-serie-a", country: { slug: "brasil" } },
    },
  };

  it("monta o caminho /images a partir de time, liga, país e pasta", () => {
    expect(legacyProductImageUrl(product, "00.jpg")).toBe(
      "/images/brasil/brasileirao-serie-a/athletico-paranaense/23-24-01/00.jpg"
    );
  });

  it("miniatura em thumbs/{nome}.webp", () => {
    expect(legacyProductThumbUrl(product, "00.jpg")).toBe(
      "/images/brasil/brasileirao-serie-a/athletico-paranaense/23-24-01/thumbs/00.webp"
    );
  });

  it("sem time/liga/país ou sem arquivo: null", () => {
    expect(legacyProductImageUrl({ folder: "x" }, "00.jpg")).toBeNull();
    expect(legacyProductImageUrl(product, undefined)).toBeNull();
    expect(legacyProductThumbUrl(product, null)).toBeNull();
  });
});
