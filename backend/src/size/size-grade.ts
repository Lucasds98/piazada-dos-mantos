import { ProductType, SizeGrade } from '@prisma/client';

export const NOME_DA_GRADE: Record<SizeGrade, string> = {
  ADULTO: 'adulto',
  INFANTIL: 'infantil',
};

/**
 * Grade de tamanhos do produto, definida só pelo tipo: KIT_INFANTIL usa a
 * infantil; qualquer outro tipo, ou produto sem tipo, usa a adulto.
 */
export function gradeDoProduto(
  tipo: ProductType | null | undefined,
): SizeGrade {
  return tipo === ProductType.KIT_INFANTIL
    ? SizeGrade.INFANTIL
    : SizeGrade.ADULTO;
}

/**
 * Tamanho à venda no produto. Quando o tipo do produto muda, os tamanhos da
 * grade anterior continuam vinculados (SKU e pedidos), mas fora da loja.
 */
export function tamanhoDaGradeDoProduto(
  size: { grade: SizeGrade },
  tipo: ProductType | null | undefined,
): boolean {
  return size.grade === gradeDoProduto(tipo);
}
