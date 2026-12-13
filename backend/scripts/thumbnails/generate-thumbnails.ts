/**
 * Gera miniaturas (thumbnails) das imagens de produto para a listagem.
 *
 * Para cada ProductImage cadastrado:
 *   public/images/{country}/{league}/{team}/{folder}/{fileName}
 * gera:
 *   public/images/{country}/{league}/{team}/{folder}/thumbs/{nome}.webp
 *
 * - No máximo 600px no maior lado (sem ampliar imagens menores), WebP q80.
 * - Os originais são apenas lidos; nada é alterado, movido ou apagado.
 * - Nunca sobrescreve: miniaturas existentes são puladas.
 * - O banco é apenas lido.
 *
 * Padrão: DRY-RUN. Para gravar, usar --execute.
 *
 * Uso (a partir de backend/):
 *   npx ts-node scripts/thumbnails/generate-thumbnails.ts
 *   npx ts-node scripts/thumbnails/generate-thumbnails.ts --team athletico-paranaense
 *   npx ts-node scripts/thumbnails/generate-thumbnails.ts --execute
 */
import * as fs from 'fs';
import * as path from 'path';

import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const IMAGES_ROOT = path.join(PROJECT_ROOT, 'public', 'images');

const THUMB_DIR = 'thumbs';
const THUMB_MAX_SIZE = 600;
const THUMB_QUALITY = 80;

interface CliOptions {
  team?: string;
  execute: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { execute: false };

  for (let index = 0; index < argv.length; index++) {
    const [flag, inlineValue] = argv[index].split(/=(.*)/s, 2);

    switch (flag) {
      case '--team':
        options.team = inlineValue ?? argv[++index];

        if (!options.team || options.team.startsWith('--')) {
          throw new Error('A opção --team precisa de um valor (team.slug).');
        }
        break;
      case '--execute':
        options.execute = true;
        break;
      default:
        throw new Error(`Opção desconhecida: ${argv[index]}`);
    }
  }

  return options;
}

function relative(fullPath: string): string {
  return path.relative(PROJECT_ROOT, fullPath).split(path.sep).join('/');
}

/** Mesmo nome da imagem, com extensão .webp (ex.: 00.jpg → 00.webp). */
function thumbFileName(fileName: string): string {
  return `${path.basename(fileName, path.extname(fileName))}.webp`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  const stats = {
    generated: 0,
    skippedExisting: 0,
    missingOriginal: 0,
    errors: 0,
    originalBytes: 0,
    thumbBytes: 0,
  };

  try {
    const products = await prisma.product.findMany({
      where: {
        deletedAt: null,
        ...(options.team && { team: { slug: options.team } }),
      },
      select: {
        id: true,
        folder: true,
        team: {
          select: {
            slug: true,
            league: {
              select: { slug: true, country: { select: { slug: true } } },
            },
          },
        },
        images: {
          select: { fileName: true },
          orderBy: { ordem: 'asc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    console.log(
      `${options.execute ? 'EXECUTE' : 'DRY-RUN'} — ${products.length} produto(s)${
        options.team ? ` do time ${options.team}` : ''
      }\n`,
    );

    for (const product of products) {
      const productDir = path.join(
        IMAGES_ROOT,
        product.team.league.country.slug,
        product.team.league.slug,
        product.team.slug,
        product.folder,
      );
      const thumbsDir = path.join(productDir, THUMB_DIR);

      for (const image of product.images) {
        const source = path.join(productDir, image.fileName);
        const target = path.join(thumbsDir, thumbFileName(image.fileName));
        const label = `produto ${product.id} | ${relative(source)}`;

        if (!fs.existsSync(source)) {
          stats.missingOriginal++;
          console.log(`  ? original ausente: ${label}`);
          continue;
        }

        if (fs.existsSync(target)) {
          stats.skippedExisting++;
          console.log(`  = já existe: ${relative(target)}`);
          continue;
        }

        const originalSize = fs.statSync(source).size;

        if (!options.execute) {
          console.log(
            `  + geraria: ${relative(target)} (original ${Math.round(originalSize / 1024)} KB)`,
          );
          continue;
        }

        try {
          const buffer = await sharp(source)
            .rotate()
            .resize(THUMB_MAX_SIZE, THUMB_MAX_SIZE, {
              fit: 'inside',
              withoutEnlargement: true,
            })
            .webp({ quality: THUMB_QUALITY })
            .toBuffer();

          fs.mkdirSync(thumbsDir, { recursive: true });
          // 'wx': falha se o arquivo já existir (nunca sobrescreve)
          fs.writeFileSync(target, buffer, { flag: 'wx' });

          stats.generated++;
          stats.originalBytes += originalSize;
          stats.thumbBytes += buffer.length;

          console.log(
            `  + ${relative(target)} — ${Math.round(originalSize / 1024)} KB → ${Math.round(buffer.length / 1024)} KB`,
          );
        } catch (error) {
          stats.errors++;
          console.log(`  x erro em ${label}: ${(error as Error).message}`);
        }
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log('\nRESUMO');
  console.log(`  miniaturas geradas:        ${stats.generated}`);
  console.log(`  já existentes (puladas):   ${stats.skippedExisting}`);
  console.log(`  originais ausentes:        ${stats.missingOriginal}`);
  console.log(`  erros:                     ${stats.errors}`);

  if (stats.generated) {
    console.log(
      `  originais processados:     ${Math.round(stats.originalBytes / 1024)} KB`,
    );
    console.log(
      `  miniaturas geradas:        ${Math.round(stats.thumbBytes / 1024)} KB`,
    );
  }

  if (stats.errors) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(
    `\nErro: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
