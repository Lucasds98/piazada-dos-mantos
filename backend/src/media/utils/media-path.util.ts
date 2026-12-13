import * as path from 'path';

export function buildProductMediaPath(product: any): string {
  return path.join(
    process.cwd(),
    'public',
    'images',
    product.team.league.country.slug,
    product.team.league.slug,
    product.team.slug,
    product.folder,
  );
}
