export default function productMapper(product) {
  if (!product) return null;

  return {
    id: product.id,

    nome: product.nome,

    slug: product.slug,

    imagem: product.imagem ?? product.imagens?.[0] ?? "",

    imagens: product.imagens ?? (product.imagem ? [product.imagem] : []),

    clube: product.clube,

    liga: product.liga,

    temporada: product.temporada,

    novo: product.novo ?? false,

    destaque: product.destaque ?? false,

    preco: product.preco,

    descricao: product.descricao,
  };
}
