import { Product } from '@prisma/client';

export class ProductMapper {
  static toResponse(product: any) {
    return {
      id: product.id,

      nome: product.nome,

      slug: product.slug,

      descricao: product.descricao,

      descricaoCurta: product.descricaoCurta,

      sku: product.sku,

      folder: product.folder,

      imageCount: product.imageCount,

      tipo: product.tipo ?? null,

      ativo: product.ativo,

      destaque: product.destaque,

      lancamento: product.lancamento,

      views: product.views,

      vendidos: product.vendidos,

      favoritosCount: product.favoritosCount,

      metaTitle: product.metaTitle,

      metaDescription: product.metaDescription,

      searchKeywords: product.searchKeywords,

      brand: product.brand,

      category: product.category,

      team: product.team,

      season: product.season,

      competition: product.competition,

      supplier: product.supplier,

      images:
        product.images?.map((image: any) => ({
          id: image.id,
          fileName: image.fileName,
          ordem: image.ordem,
        })) ?? [],

      variants: product.variants ?? [],

      createdAt: product.createdAt,

      updatedAt: product.updatedAt,
    };
  }

  static toList(products: Product[]) {
    return products.map((product) => ProductMapper.toResponse(product));
  }
}
