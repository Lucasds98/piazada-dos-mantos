/**
 * Importador da estrutura antiga de imagens:
 *   public/images/brasil/serie-a/{time}/{produto}/
 * para a estrutura atual do catálogo:
 *   public/images/{country.slug}/{league.slug}/{team.slug}/{folder}/
 *
 * Regras:
 * - Somente pastas "base" no formato AA-BB-NN (ex.: 24-25-01) são importadas.
 *   Pastas com qualquer sufixo (ex.: -mc, -f, -cinza, -es-f) são ignoradas e
 *   ficam para cadastro manual.
 * - Temporada: AA-BB → Season "20AA-20BB" (ex.: 24-25 → 2024-2025).
 * - Marca: definida por time em legacy-team-map.ts.
 * - Categoria: regras explícitas em CATEGORY_RULES, usando categorias existentes.
 *
 * Modo padrão: DRY-RUN. Nenhum arquivo é copiado, movido ou apagado e nenhum
 * registro é criado ou alterado no banco; o banco é apenas lido.
 *
 * Modo --execute (exige --team e time em EXECUTE_ALLOWED_TEAMS):
 * - gera o mesmo plano do DRY-RUN e executa somente itens PRONTO;
 * - cria/reutiliza Seasons e Categories necessárias (sem duplicar);
 * - por item: revalida, copia as imagens para uma pasta temporária, cria
 *   Product + ProductImage em uma transação e só então renomeia a pasta
 *   temporária para o destino final;
 * - em falha, desfaz o produto criado no próprio item e remove a pasta
 *   temporária; nunca sobrescreve arquivos nem altera a origem.
 * - idempotente: itens já importados aparecem como conflito e são pulados.
 *
 * Uso (a partir de backend/):
 *   npx ts-node scripts/legacy-import/import-legacy-images.ts --team athletico-paranaense
 *   npx ts-node scripts/legacy-import/import-legacy-images.ts --team athletico-paranaense --json ../relatorio.json
 *   npx ts-node scripts/legacy-import/import-legacy-images.ts --team athletico-paranaense --execute
 *   npx ts-node scripts/legacy-import/import-legacy-images.ts --help
 */
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';

import { PrismaClient } from '@prisma/client';

import { LEGACY_TEAM_MAP, LegacyTeamMapping } from './legacy-team-map';

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const IMAGES_ROOT = path.join(PROJECT_ROOT, 'public', 'images');
const SOURCE_ROOT = path.join(IMAGES_ROOT, 'brasil', 'serie-a');
const METADATA_DIR = path.join(PROJECT_ROOT, 'src', 'data', 'brasileirao');

const EXPECTED_COUNTRY_SLUG = 'brasil';
const EXPECTED_LEAGUE_SLUG = 'brasileirao-serie-a';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

const METADATA_IMAGE_PATTERN =
  /^\/images\/brasil\/serie-a\/([^/]+)\/([^/]+)\/[^/]+$/;

/** Pasta base importável: AA-BB-NN, sem nenhum sufixo. */
const BASE_FOLDER_PATTERN = /^(\d{2})-(\d{2})-(\d{2})$/;

/** Maior ano inicial aceito pela convenção 20AA (ano atual + 1). */
const MAX_SEASON_START_YEAR = new Date().getFullYear() + 1;

interface CategoryRule {
  slug: string;
  nome: string;
  /** Só regras marcadas podem gerar criação de categoria. */
  allowCreate: boolean;
  description: string;
  matches: (
    metadata: Pick<LegacyMetadata, 'nome' | 'tipo' | 'categoria'>,
  ) => boolean;
}

/**
 * Regras de categoria, avaliadas em ordem. A primeira que casar é usada.
 * Pastas que não casam com nenhuma regra ficam BLOQUEADAS.
 */
const CATEGORY_RULES: CategoryRule[] = [
  {
    slug: 'camisas-retro',
    nome: 'Camisas Retrô',
    allowCreate: false,
    description: 'categoria "retro" ou nome contém "Retrô"',
    matches: (metadata) =>
      metadata.categoria === 'retro' || /retr[oô]/i.test(metadata.nome),
  },
  {
    slug: 'pre-jogo',
    nome: 'Pré-Jogo',
    allowCreate: true,
    description: 'nome contém "Pré Jogo"',
    matches: (metadata) => /pr[eé][\s-]*jogo/i.test(metadata.nome),
  },
  {
    slug: 'treino',
    nome: 'Treino',
    allowCreate: false,
    description: 'nome contém "Treino"',
    matches: (metadata) => /treino/i.test(metadata.nome),
  },
  {
    slug: 'goleiro',
    nome: 'Goleiro',
    allowCreate: false,
    description: 'nome contém "Goleiro"',
    matches: (metadata) => /goleiro/i.test(metadata.nome),
  },
  {
    slug: 'camisas',
    nome: 'Camisas',
    allowCreate: false,
    description: 'categoria "oficial" e tipo "masculino"',
    matches: (metadata) =>
      metadata.categoria === 'oficial' && metadata.tipo === 'masculino',
  },
];

/**
 * Times liberados para --execute. Qualquer outro time só roda em DRY-RUN.
 * Piloto: somente Athletico Paranaense.
 */
const EXECUTE_ALLOWED_TEAMS = ['athletico-paranaense'];

/** Prefixo das pastas temporárias criadas ao lado do destino final. */
const TEMP_DIR_PREFIX = '.tmp-legacy-import-';

const HELP = `
Importador de imagens legadas

Sem --execute o comportamento é sempre DRY-RUN (nada é alterado).

Opções:
  --team <pasta>   Limita a um time (nome da pasta em public/images/brasil/serie-a)
  --json <arquivo> Salva o relatório completo em JSON (não sobrescreve arquivo existente)
  --execute        Execução real — exige --team e time liberado (${EXECUTE_ALLOWED_TEAMS.join(', ')})
  --help           Mostra esta ajuda

Times mapeados:
${LEGACY_TEAM_MAP.map((item) => `  ${item.legacyDir} → Team ${item.teamId}${item.brandId ? ` (Brand ${item.brandId})` : ''}`).join('\n')}
`;

interface CliOptions {
  team?: string;
  json?: string;
  execute: boolean;
  help: boolean;
}

interface LegacyMetadata {
  sourceFile: string;
  id: unknown;
  nome: string;
  tipo: string | null;
  categoria: string | null;
  edicaoEspecial: boolean | null;
  aliases: string[];
  imagens: string[];
  folders: string[];
}

interface ImageCopy {
  from: string;
  to: string;
}

type FolderStatus = 'PRONTO' | 'CONFLITO' | 'BLOQUEADO';

interface SeasonPlan {
  slug: string;
  nome: string;
  anoInicio: number;
  anoFim: number;
  existingId: number | null;
}

interface CategoryPlan {
  slug: string;
  nome: string;
  existingId: number | null;
  rule: string;
}

interface ImportItem {
  legacyTeam: string;
  teamId: number;
  teamName: string | null;
  legacyFolder: string;
  sourcePath: string;
  targetPath: string | null;
  productFolder: string;
  status: FolderStatus;
  metadata: Omit<LegacyMetadata, 'imagens' | 'folders'> | null;
  metadataCount: number;
  season: SeasonPlan | null;
  brand: { id: number; nome: string } | null;
  category: CategoryPlan | null;
  proposedSlug: string | null;
  searchKeywords: string | null;
  ativo: boolean;
  imageCount: number;
  images: ImageCopy[];
  unexpectedFiles: string[];
  conflicts: string[];
  blocks: string[];
  warnings: string[];
}

interface IgnoredItem {
  legacyTeam: string;
  legacyFolder: string;
  sourcePath: string;
  reason: string;
}

interface ExecutionResult {
  startedAt: string;
  finishedAt: string | null;
  aborted: string | null;
  seasons: { id: number; nome: string; action: 'criada' | 'reutilizada' }[];
  categories: { id: number; nome: string; action: 'criada' | 'reutilizada' }[];
  created: {
    folder: string;
    productId: number;
    slug: string;
    finalPath: string;
    images: string[];
  }[];
  skipped: { folder: string; reasons: string[] }[];
  errors: { folder: string; error: string; rolledBack: boolean }[];
  imagesCopied: number;
}

interface ImportReport {
  mode: 'DRY-RUN' | 'EXECUTE';
  generatedAt: string;
  teamFilter: string | null;
  sourceRoot: string;
  unmappedDirs: string[];
  missingSourceDirs: string[];
  teamErrors: string[];
  items: ImportItem[];
  ignored: IgnoredItem[];
  seasons: SeasonPlan[];
  categories: CategoryPlan[];
  summary: {
    folders: number;
    toImport: number;
    ignored: number;
    conflicts: number;
    blocked: number;
    imagesToCopy: number;
    seasonsToCreate: number;
    categoriesToCreate: number;
  };
  pendingDecisions: string[];
  execution: ExecutionResult | null;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { execute: false, help: false };

  for (let index = 0; index < argv.length; index++) {
    const [flag, inlineValue] = argv[index].split(/=(.*)/s, 2);

    const readValue = () => {
      const value = inlineValue ?? argv[++index];

      if (!value || value.startsWith('--')) {
        throw new Error(`A opção ${flag} precisa de um valor.`);
      }

      return value;
    };

    switch (flag) {
      case '--team':
        options.team = readValue();
        break;
      case '--json':
        options.json = readValue();
        break;
      case '--execute':
        options.execute = true;
        break;
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error(`Opção desconhecida: ${argv[index]}`);
    }
  }

  return options;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function relative(fullPath: string): string {
  return path.relative(PROJECT_ROOT, fullPath).split(path.sep).join('/');
}

/**
 * Mesma regra do cadastro de produto no admin
 * (src/pages/admin/Products/components/ProductBasicInfo.jsx),
 * com hífens repetidos unidos no resultado final.
 */
function toProductSlug(nome: string): string {
  return nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Normalização usada só para comparar nomes (ex.: categorias). */
function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Lê src/data/brasileirao/*.js em um contexto isolado (vm) e indexa as
 * entradas por "{pasta-do-time}/{pasta-do-produto}" a partir dos caminhos
 * das imagens.
 */
function loadMetadata(warnings: string[]): Map<string, LegacyMetadata[]> {
  const index = new Map<string, LegacyMetadata[]>();

  for (const file of fs.readdirSync(METADATA_DIR).sort()) {
    if (!file.endsWith('.js')) continue;

    const source = fs.readFileSync(path.join(METADATA_DIR, file), 'utf8');
    const variable = /const\s+(\w+)\s*=/.exec(source)?.[1];

    if (!variable) {
      warnings.push(`Metadados: ${file} sem "const <nome> =" reconhecível.`);
      continue;
    }

    const code = source.replace(/^\s*export\s+default\s+\w+\s*;?\s*$/m, '');

    let entries: unknown;

    try {
      entries = vm.runInNewContext(
        `${code}\n;${variable}`,
        {},
        {
          timeout: 1000,
        },
      );
    } catch (error) {
      warnings.push(
        `Metadados: falha ao ler ${file}: ${(error as Error).message}`,
      );
      continue;
    }

    if (!Array.isArray(entries)) {
      warnings.push(`Metadados: ${file} não exporta uma lista.`);
      continue;
    }

    for (const entry of entries as unknown[]) {
      if (!isRecord(entry) || typeof entry.nome !== 'string') {
        warnings.push(`Metadados: entrada inválida em ${file}.`);
        continue;
      }

      const imagens = Array.isArray(entry.imagens)
        ? entry.imagens.filter(
            (item): item is string => typeof item === 'string',
          )
        : [];

      const folders = new Set<string>();

      for (const image of imagens) {
        const match = METADATA_IMAGE_PATTERN.exec(image);

        if (match) folders.add(`${match[1]}/${match[2]}`);
      }

      const metadata: LegacyMetadata = {
        sourceFile: `src/data/brasileirao/${file}`,
        id: entry.id,
        nome: entry.nome.trim(),
        tipo: typeof entry.tipo === 'string' ? entry.tipo : null,
        categoria: typeof entry.categoria === 'string' ? entry.categoria : null,
        edicaoEspecial:
          typeof entry.edicaoEspecial === 'boolean'
            ? entry.edicaoEspecial
            : null,
        aliases: Array.isArray(entry.aliases)
          ? [
              ...new Set(
                entry.aliases
                  .filter((item): item is string => typeof item === 'string')
                  .map((item) => item.trim())
                  .filter(Boolean),
              ),
            ]
          : [],
        imagens,
        folders: [...folders],
      };

      for (const key of folders) {
        index.set(key, [...(index.get(key) ?? []), metadata]);
      }
    }
  }

  return index;
}

/**
 * Lista as imagens de uma pasta antiga e define o novo nome (00.jpg, 01.jpg...)
 * seguindo a ordem numérica do nome original (ex.: cap0.jpg, cap1.jpg...).
 */
function planImages(folderPath: string, item: ImportItem) {
  const candidates: { name: string; index: number; ext: string }[] = [];

  for (const entry of fs.readdirSync(folderPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      item.unexpectedFiles.push(`${entry.name}/ (subpasta)`);
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    const match = /(\d+)$/.exec(
      path.basename(entry.name, path.extname(entry.name)),
    );

    if (!IMAGE_EXTENSIONS.includes(ext)) {
      item.unexpectedFiles.push(`${entry.name} (extensão não suportada)`);
      continue;
    }

    if (!match) {
      item.unexpectedFiles.push(`${entry.name} (sem índice numérico)`);
      continue;
    }

    candidates.push({ name: entry.name, index: Number(match[1]), ext });
  }

  candidates.sort((a, b) => a.index - b.index || a.name.localeCompare(b.name));

  const indexes = candidates.map((candidate) => candidate.index);

  if (new Set(indexes).size !== indexes.length) {
    item.warnings.push('Índices de imagem repetidos na pasta de origem.');
  }

  const prefixes = new Set(
    candidates.map((candidate) => candidate.name.replace(/\d+\.[^.]+$/, '')),
  );

  if (prefixes.size > 1) {
    item.warnings.push(
      `Prefixos de arquivo diferentes na mesma pasta: ${[...prefixes].join(', ')}`,
    );
  }

  item.images = candidates.map((candidate, position) => ({
    from: candidate.name,
    to: `${String(position).padStart(2, '0')}${candidate.ext}`,
  }));

  item.imageCount = item.images.length;
}

/** AA-BB → Season 20AA-20BB, conforme a convenção definida para o projeto. */
function parseSeason(
  folder: string,
): Omit<SeasonPlan, 'existingId'> | { error: string } {
  const match = BASE_FOLDER_PATTERN.exec(folder);

  if (!match) return { error: 'pasta fora do padrão AA-BB-NN' };

  const anoInicio = 2000 + Number(match[1]);
  const anoFim = 2000 + Number(match[2]);

  if (anoFim !== anoInicio + 1 || anoInicio > MAX_SEASON_START_YEAR) {
    return {
      error: `temporada "${match[1]}-${match[2]}" fora da convenção 20AA-20BB (anos consecutivos até ${MAX_SEASON_START_YEAR})`,
    };
  }

  const nome = `${anoInicio}-${anoFim}`;

  return { slug: nome, nome, anoInicio, anoFim };
}

function selectMappings(team?: string): LegacyTeamMapping[] {
  if (!team) return LEGACY_TEAM_MAP;

  const mapping = LEGACY_TEAM_MAP.find((item) => item.legacyDir === team);

  if (!mapping) {
    throw new Error(
      `Time "${team}" não está no mapeamento. Use --help para ver os times mapeados.`,
    );
  }

  return [mapping];
}

async function buildReport(
  prisma: PrismaClient,
  options: CliOptions,
): Promise<ImportReport> {
  const mappings = selectMappings(options.team);

  const report: ImportReport = {
    mode: 'DRY-RUN',
    generatedAt: new Date().toISOString(),
    teamFilter: options.team ?? null,
    sourceRoot: relative(SOURCE_ROOT),
    unmappedDirs: [],
    missingSourceDirs: [],
    teamErrors: [],
    items: [],
    ignored: [],
    seasons: [],
    categories: [],
    summary: {
      folders: 0,
      toImport: 0,
      ignored: 0,
      conflicts: 0,
      blocked: 0,
      imagesToCopy: 0,
      seasonsToCreate: 0,
      categoriesToCreate: 0,
    },
    pendingDecisions: [],
    execution: null,
  };

  const sourceDirs = fs
    .readdirSync(SOURCE_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  if (!options.team) {
    report.unmappedDirs = sourceDirs.filter(
      (dir) => !LEGACY_TEAM_MAP.some((item) => item.legacyDir === dir),
    );
  }

  const metadataWarnings: string[] = [];
  const metadataIndex = loadMetadata(metadataWarnings);

  report.teamErrors.push(...metadataWarnings);

  const teamIds = mappings.map((item) => item.teamId);

  const [teams, existingProducts, brands, categories, seasons] =
    await Promise.all([
      prisma.team.findMany({
        where: { id: { in: teamIds } },
        include: { league: { include: { country: true } } },
      }),
      prisma.product.findMany({
        where: { teamId: { in: teamIds } },
        select: {
          id: true,
          slug: true,
          folder: true,
          teamId: true,
          deletedAt: true,
        },
      }),
      prisma.brand.findMany({
        select: { id: true, nome: true, ativo: true, deletedAt: true },
      }),
      prisma.category.findMany({
        select: {
          id: true,
          nome: true,
          slug: true,
          ativo: true,
          deletedAt: true,
        },
      }),
      prisma.season.findMany({
        select: {
          id: true,
          nome: true,
          slug: true,
          anoInicio: true,
          anoFim: true,
        },
      }),
    ]);

  const seasonPlans = new Map<string, SeasonPlan>();
  const categoryPlans = new Map<string, CategoryPlan>();

  for (const mapping of mappings) {
    const sourceTeamPath = path.join(SOURCE_ROOT, mapping.legacyDir);

    if (!sourceDirs.includes(mapping.legacyDir)) {
      report.missingSourceDirs.push(mapping.legacyDir);
      continue;
    }

    const team = teams.find((item) => item.id === mapping.teamId);
    const teamBlocks: string[] = [];

    if (!team) {
      teamBlocks.push(`Team ${mapping.teamId} não encontrado no banco.`);
    } else {
      if (team.deletedAt || !team.ativo) {
        teamBlocks.push(
          `Team ${team.id} (${team.nome}) está inativo ou excluído.`,
        );
      }

      if (team.league.slug !== EXPECTED_LEAGUE_SLUG) {
        teamBlocks.push(
          `Team ${team.id} pertence à liga "${team.league.slug}", esperado "${EXPECTED_LEAGUE_SLUG}".`,
        );
      }

      if (team.league.country.slug !== EXPECTED_COUNTRY_SLUG) {
        teamBlocks.push(
          `Liga de Team ${team.id} pertence ao país "${team.league.country.slug}", esperado "${EXPECTED_COUNTRY_SLUG}".`,
        );
      }
    }

    const brand = mapping.brandId
      ? brands.find((item) => item.id === mapping.brandId)
      : undefined;

    if (!mapping.brandId) {
      teamBlocks.push('Marca (brandId) não definida no mapeamento do time.');
    } else if (!brand || brand.deletedAt || !brand.ativo) {
      teamBlocks.push(
        `Brand ${mapping.brandId} não encontrada, inativa ou excluída.`,
      );
    }

    report.teamErrors.push(
      ...teamBlocks.map((error) => `${mapping.legacyDir}: ${error}`),
    );

    const targetTeamPath = team
      ? path.join(
          IMAGES_ROOT,
          team.league.country.slug,
          team.league.slug,
          team.slug,
        )
      : null;

    const metadataDirs = [mapping.legacyDir, ...(mapping.metadataDirs ?? [])];

    const entries = fs.readdirSync(sourceTeamPath, { withFileTypes: true });

    const looseFiles = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);

    if (looseFiles.length) {
      report.teamErrors.push(
        `${mapping.legacyDir}: arquivos soltos fora de pastas de produto: ${looseFiles.join(', ')}`,
      );
    }

    const productFolders = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

    for (const legacyFolder of productFolders) {
      const folderPath = path.join(sourceTeamPath, legacyFolder);

      // Pastas com sufixo especial: somente relatadas, para cadastro manual
      if (!BASE_FOLDER_PATTERN.test(legacyFolder)) {
        const suffix = /^\d{2}-\d{2}-\d{2}-(.+)$/.exec(legacyFolder)?.[1];

        report.ignored.push({
          legacyTeam: mapping.legacyDir,
          legacyFolder,
          sourcePath: relative(folderPath),
          reason: suffix
            ? `sufixo especial "-${suffix}"`
            : 'nome fora do padrão base AA-BB-NN',
        });

        continue;
      }

      const targetPath = targetTeamPath
        ? path.join(targetTeamPath, legacyFolder)
        : null;

      const item: ImportItem = {
        legacyTeam: mapping.legacyDir,
        teamId: mapping.teamId,
        teamName: team?.nome ?? null,
        legacyFolder,
        sourcePath: relative(folderPath),
        targetPath: targetPath ? relative(targetPath) : null,
        productFolder: legacyFolder,
        status: 'PRONTO',
        metadata: null,
        metadataCount: 0,
        season: null,
        brand: brand ? { id: brand.id, nome: brand.nome } : null,
        category: null,
        proposedSlug: null,
        searchKeywords: null,
        ativo: true,
        imageCount: 0,
        images: [],
        unexpectedFiles: [],
        conflicts: [],
        blocks: [...teamBlocks],
        warnings: [],
      };

      planImages(folderPath, item);

      if (!item.imageCount) {
        item.blocks.push('Nenhuma imagem válida na pasta.');
      }

      // Temporada
      const season = parseSeason(legacyFolder);

      if ('error' in season) {
        item.blocks.push(`Temporada: ${season.error}.`);
      } else {
        const existing = seasons.find(
          (row) =>
            row.slug === season.slug ||
            (row.anoInicio === season.anoInicio &&
              row.anoFim === season.anoFim),
        );

        const plan: SeasonPlan = seasonPlans.get(season.slug) ?? {
          ...season,
          existingId: existing?.id ?? null,
        };

        seasonPlans.set(season.slug, plan);
        item.season = plan;
      }

      // Metadados
      const metadataList = metadataDirs.flatMap(
        (dir) => metadataIndex.get(`${dir}/${legacyFolder}`) ?? [],
      );

      item.metadataCount = metadataList.length;

      if (!metadataList.length) {
        item.blocks.push('Metadados ausentes em src/data/brasileirao.');
      } else {
        const { imagens, folders, ...metadata } = metadataList[0];

        item.metadata = metadata;
        item.proposedSlug = toProductSlug(metadata.nome);
        item.searchKeywords = metadata.aliases.length
          ? metadata.aliases.join(', ')
          : null;

        if (metadataList.length > 1) {
          item.conflicts.push(
            `Metadados duplicados (${metadataList.length} entradas): ${metadataList
              .map((entry) => `"${entry.nome}"`)
              .join(', ')}`,
          );
        }

        if (folders.length > 1) {
          item.warnings.push(
            `A entrada de metadados referencia mais de uma pasta: ${folders.join(', ')}`,
          );
        }

        const missingRefs = imagens.filter((image) => {
          const fileName = image.split('/').pop() ?? '';
          return !item.images.some((planned) => planned.from === fileName);
        });

        if (missingRefs.length) {
          item.warnings.push(
            `Imagens citadas nos metadados que não existem na pasta: ${missingRefs
              .map((image) => image.split('/').pop())
              .join(', ')}`,
          );
        }

        // Categoria
        const rule = CATEGORY_RULES.find((candidate) =>
          candidate.matches(metadata),
        );

        if (!rule) {
          item.blocks.push(
            `Nenhuma regra de categoria para tipo "${metadata.tipo}" / categoria "${metadata.categoria}".`,
          );
        } else {
          const existing = categories.find(
            (row) =>
              row.slug === rule.slug ||
              slugify(row.nome) === slugify(rule.nome),
          );

          if (existing && (existing.deletedAt || !existing.ativo)) {
            item.blocks.push(
              `Categoria "${existing.nome}" (id ${existing.id}) está inativa ou excluída.`,
            );
          } else if (!existing && !rule.allowCreate) {
            item.blocks.push(
              `Categoria "${rule.nome}" não existe e não está autorizada para criação.`,
            );
          } else {
            const plan: CategoryPlan = categoryPlans.get(rule.slug) ?? {
              slug: existing?.slug ?? rule.slug,
              nome: existing?.nome ?? rule.nome,
              existingId: existing?.id ?? null,
              rule: rule.description,
            };

            categoryPlans.set(rule.slug, plan);
            item.category = plan;
          }
        }
      }

      if (targetPath && fs.existsSync(targetPath)) {
        const count = fs.readdirSync(targetPath).length;

        item.conflicts.push(
          `Destino já existe (${count} item(ns)): ${relative(targetPath)} — não será sobrescrito.`,
        );
      }

      const existingProduct = existingProducts.find(
        (product) =>
          product.teamId === mapping.teamId && product.folder === legacyFolder,
      );

      if (existingProduct) {
        item.conflicts.push(
          `Produto já existe para este time e pasta: id ${existingProduct.id} (${existingProduct.slug})${
            existingProduct.deletedAt ? ' [excluído]' : ''
          } — não será duplicado nem alterado.`,
        );
      }

      report.items.push(item);
    }
  }

  // Conflitos de slug (Product.slug é único em todo o banco)
  const proposedSlugs = report.items
    .map((item) => item.proposedSlug)
    .filter((slug): slug is string => !!slug);

  const slugOwners = await prisma.product.findMany({
    where: { slug: { in: proposedSlugs } },
    select: { id: true, slug: true },
  });

  for (const item of report.items) {
    if (!item.proposedSlug) continue;

    const owner = slugOwners.find(
      (product) => product.slug === item.proposedSlug,
    );

    if (owner) {
      item.conflicts.push(
        `Slug proposto "${item.proposedSlug}" já usado pelo produto id ${owner.id}.`,
      );
    }

    const duplicates = report.items.filter(
      (other) => other !== item && other.proposedSlug === item.proposedSlug,
    );

    if (duplicates.length) {
      item.conflicts.push(
        `Slug proposto "${item.proposedSlug}" repetido em: ${duplicates
          .map((other) => `${other.legacyTeam}/${other.legacyFolder}`)
          .join(', ')}`,
      );
    }
  }

  for (const item of report.items) {
    item.status = item.blocks.length
      ? 'BLOQUEADO'
      : item.conflicts.length
        ? 'CONFLITO'
        : 'PRONTO';
  }

  // Temporadas e categorias só entram no plano se algum item PRONTO usar
  const readyItems = report.items.filter((item) => item.status === 'PRONTO');

  report.seasons = [...seasonPlans.values()]
    .filter((plan) => readyItems.some((item) => item.season === plan))
    .sort((a, b) => a.anoInicio - b.anoInicio);

  report.categories = [...categoryPlans.values()].filter((plan) =>
    readyItems.some((item) => item.category === plan),
  );

  report.summary = {
    folders: report.items.length + report.ignored.length,
    toImport: readyItems.length,
    ignored: report.ignored.length,
    conflicts: report.items.filter((item) => item.status === 'CONFLITO').length,
    blocked: report.items.filter((item) => item.status === 'BLOQUEADO').length,
    imagesToCopy: readyItems.reduce(
      (total, item) => total + item.imageCount,
      0,
    ),
    seasonsToCreate: report.seasons.filter((plan) => !plan.existingId).length,
    categoriesToCreate: report.categories.filter((plan) => !plan.existingId)
      .length,
  };

  report.pendingDecisions = [
    'Produtos criados com ativo=true e sem variantes: ficam sem disponibilidade de compra até o cadastro manual das variantes.',
    'Campos sem fonte ficam vazios: descricao, descricaoCurta, sku, competitionId, supplierId, metaTitle, metaDescription.',
  ];

  return report;
}

function printReport(report: ImportReport) {
  const log = (line = '') => console.log(line);

  log('==============================================================');
  log(` IMPORTADOR DE IMAGENS LEGADAS — ${report.mode}`);
  log(
    report.mode === 'DRY-RUN'
      ? ' Nenhum arquivo ou registro é alterado neste modo.'
      : ' Plano validado abaixo; a execução começa em seguida (somente itens PRONTO).',
  );
  log('==============================================================');
  log(`Origem: ${report.sourceRoot}`);
  log(`Filtro de time: ${report.teamFilter ?? '(todos os mapeados)'}`);

  log();
  log('### IMPORTAR');

  for (const item of report.items) {
    const season = item.season
      ? `${item.season.nome}${item.season.existingId ? ` (Season ${item.season.existingId})` : ' (nova)'}`
      : '—';
    const brand = item.brand ? `${item.brand.id} ${item.brand.nome}` : '—';
    const category = item.category
      ? `${item.category.existingId ?? 'nova'} ${item.category.nome}`
      : '—';

    log();
    log(`[${item.status}] ${item.legacyTeam}/${item.legacyFolder}`);
    log(`   nome:       ${item.metadata?.nome ?? 'SEM METADADOS'}`);
    log(
      `   tipo:       ${item.metadata?.tipo ?? '—'} | categoria legada: ${item.metadata?.categoria ?? '—'} | edição especial: ${
        item.metadata?.edicaoEspecial === null ||
        item.metadata?.edicaoEspecial === undefined
          ? '—'
          : item.metadata.edicaoEspecial
            ? 'sim'
            : 'não'
      }`,
    );
    log(`   temporada:  ${season}`);
    log(`   brand:      ${brand}`);
    log(
      `   category:   ${category}${item.category ? ` [regra: ${item.category.rule}]` : ''}`,
    );
    log(`   slug:       ${item.proposedSlug ?? '—'}`);
    log(
      `   ativo:      ${item.ativo} | searchKeywords: ${item.searchKeywords ?? '—'}`,
    );
    log(`   destino:    ${item.targetPath ?? '(indefinido)'}`);
    log(
      `   imagens (${item.imageCount}): ${
        item.images.map((image) => `${image.from}→${image.to}`).join(', ') ||
        '—'
      }`,
    );

    item.unexpectedFiles.forEach((file) =>
      log(`   ? arquivo inesperado: ${file}`),
    );
    item.blocks.forEach((block) => log(`   x bloqueio: ${block}`));
    item.conflicts.forEach((conflict) => log(`   ! conflito: ${conflict}`));
    item.warnings.forEach((warning) => log(`   ~ aviso: ${warning}`));
  }

  log();
  log('### IGNORAR — CADASTRO MANUAL');

  for (const item of report.ignored) {
    log(`   ${item.legacyTeam}/${item.legacyFolder} — ${item.reason}`);
  }

  log();
  log('--------------------------------------------------------------');
  log('RESUMO');
  log(`  pastas analisadas:              ${report.summary.folders}`);
  log(`  serão importadas (PRONTO):      ${report.summary.toImport}`);
  log(`  ignoradas (cadastro manual):    ${report.summary.ignored}`);
  log(`  com conflito:                   ${report.summary.conflicts}`);
  log(`  bloqueadas:                     ${report.summary.blocked}`);
  log(`  imagens que seriam copiadas:    ${report.summary.imagesToCopy}`);

  log();
  log('TEMPORADAS');
  report.seasons.forEach((plan) =>
    log(
      `  ${plan.nome} (anoInicio ${plan.anoInicio}, anoFim ${plan.anoFim}, slug ${plan.slug}) → ${
        plan.existingId ? `existente (id ${plan.existingId})` : 'SERÁ CRIADA'
      }`,
    ),
  );

  log();
  log('CATEGORIAS');
  report.categories.forEach((plan) =>
    log(
      `  ${plan.nome} (slug ${plan.slug}) → ${
        plan.existingId ? `existente (id ${plan.existingId})` : 'SERÁ CRIADA'
      } [regra: ${plan.rule}]`,
    ),
  );

  if (report.unmappedDirs.length) {
    log();
    log(`Pastas de time sem mapeamento: ${report.unmappedDirs.join(', ')}`);
  }

  if (report.missingSourceDirs.length) {
    log(
      `Times mapeados sem pasta na origem: ${report.missingSourceDirs.join(', ')}`,
    );
  }

  report.teamErrors.forEach((error) => log(`  ! ${error}`));

  log();
  log('OBSERVAÇÕES');
  report.pendingDecisions.forEach((item) => log(`  - ${item}`));
}

/* ------------------------------------------------------------------ */
/* EXECUÇÃO                                                            */
/* ------------------------------------------------------------------ */

/** Erro que torna inseguro continuar com os demais itens. */
class AbortImportError extends Error {}

/** Cria ou reutiliza as Seasons usadas pelos itens PRONTO. */
async function ensureSeasons(
  prisma: PrismaClient,
  report: ImportReport,
  result: ExecutionResult,
): Promise<Map<SeasonPlan, number>> {
  const ids = new Map<SeasonPlan, number>();

  for (const plan of report.seasons) {
    const existing = await prisma.season.findFirst({
      where: {
        OR: [
          { slug: plan.slug },
          { anoInicio: plan.anoInicio, anoFim: plan.anoFim },
        ],
      },
      select: { id: true, nome: true, deletedAt: true },
    });

    if (existing?.deletedAt) {
      throw new AbortImportError(
        `Season "${existing.nome}" (id ${existing.id}) existe mas está excluída.`,
      );
    }

    if (existing) {
      ids.set(plan, existing.id);
      result.seasons.push({
        id: existing.id,
        nome: existing.nome,
        action: 'reutilizada',
      });
      continue;
    }

    const created = await prisma.season.create({
      data: {
        nome: plan.nome,
        slug: plan.slug,
        anoInicio: plan.anoInicio,
        anoFim: plan.anoFim,
      },
      select: { id: true, nome: true },
    });

    ids.set(plan, created.id);
    result.seasons.push({
      id: created.id,
      nome: created.nome,
      action: 'criada',
    });
  }

  return ids;
}

/** Cria (somente as autorizadas) ou reutiliza as Categories usadas. */
async function ensureCategories(
  prisma: PrismaClient,
  report: ImportReport,
  result: ExecutionResult,
): Promise<Map<CategoryPlan, number>> {
  const ids = new Map<CategoryPlan, number>();

  const categories = await prisma.category.findMany({
    select: { id: true, nome: true, slug: true, ativo: true, deletedAt: true },
  });

  for (const plan of report.categories) {
    const existing = categories.find(
      (row) =>
        row.slug === plan.slug || slugify(row.nome) === slugify(plan.nome),
    );

    if (existing && (existing.deletedAt || !existing.ativo)) {
      throw new AbortImportError(
        `Categoria "${existing.nome}" (id ${existing.id}) está inativa ou excluída.`,
      );
    }

    if (existing) {
      ids.set(plan, existing.id);
      result.categories.push({
        id: existing.id,
        nome: existing.nome,
        action: 'reutilizada',
      });
      continue;
    }

    const rule = CATEGORY_RULES.find(
      (candidate) => candidate.slug === plan.slug,
    );

    if (!rule?.allowCreate) {
      throw new AbortImportError(
        `Categoria "${plan.nome}" não existe e não está autorizada para criação.`,
      );
    }

    const created = await prisma.category.create({
      data: { nome: rule.nome, slug: rule.slug },
      select: { id: true, nome: true },
    });

    ids.set(plan, created.id);
    result.categories.push({
      id: created.id,
      nome: created.nome,
      action: 'criada',
    });
  }

  return ids;
}

/** Revalida um item imediatamente antes da escrita. Retorna os conflitos. */
async function revalidateItem(
  prisma: PrismaClient,
  item: ImportItem,
  sourceDir: string,
  targetDir: string,
): Promise<string[]> {
  const reasons: string[] = [];

  if (!BASE_FOLDER_PATTERN.test(item.productFolder)) {
    reasons.push(`Pasta "${item.productFolder}" fora do padrão AA-BB-NN.`);
  }

  if (!item.proposedSlug || !item.metadata || !item.brand) {
    reasons.push('Plano incompleto (slug, metadados ou marca ausentes).');
  }

  if (fs.existsSync(targetDir)) {
    reasons.push(`Destino já existe: ${relative(targetDir)}.`);
  }

  for (const image of item.images) {
    const file = path.join(sourceDir, image.from);

    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      reasons.push(`Imagem de origem não encontrada: ${relative(file)}.`);
    }
  }

  if (!item.images.length) reasons.push('Nenhuma imagem para copiar.');

  const [team, brand, byFolder, bySlug] = await Promise.all([
    prisma.team.findUnique({
      where: { id: item.teamId },
      select: { id: true, ativo: true, deletedAt: true },
    }),
    item.brand
      ? prisma.brand.findUnique({
          where: { id: item.brand.id },
          select: { id: true, ativo: true, deletedAt: true },
        })
      : null,
    prisma.product.findUnique({
      where: {
        teamId_folder: { teamId: item.teamId, folder: item.productFolder },
      },
      select: { id: true },
    }),
    item.proposedSlug
      ? prisma.product.findUnique({
          where: { slug: item.proposedSlug },
          select: { id: true },
        })
      : null,
  ]);

  if (!team || team.deletedAt || !team.ativo) {
    reasons.push(`Team ${item.teamId} inexistente, inativo ou excluído.`);
  }

  if (!brand || brand.deletedAt || !brand.ativo) {
    reasons.push('Marca inexistente, inativa ou excluída.');
  }

  if (byFolder) {
    reasons.push(
      `Produto já existe para Team ${item.teamId} + folder "${item.productFolder}" (id ${byFolder.id}).`,
    );
  }

  if (bySlug) {
    reasons.push(
      `Slug "${item.proposedSlug}" já usado pelo produto id ${bySlug.id}.`,
    );
  }

  return reasons;
}

/**
 * Importa um item PRONTO:
 * cópia para pasta temporária → validação das cópias → transação
 * (Product + ProductImage) → renomeia a pasta temporária para o destino.
 */
async function importItem(
  prisma: PrismaClient,
  item: ImportItem,
  seasonId: number,
  categoryId: number,
  result: ExecutionResult,
) {
  const sourceDir = path.join(PROJECT_ROOT, item.sourcePath);
  const targetDir = path.join(PROJECT_ROOT, item.targetPath ?? '');

  if (!item.targetPath) {
    result.skipped.push({
      folder: item.productFolder,
      reasons: ['Destino indefinido.'],
    });
    return;
  }

  const reasons = await revalidateItem(prisma, item, sourceDir, targetDir);

  if (reasons.length) {
    result.skipped.push({ folder: item.productFolder, reasons });
    return;
  }

  const teamDir = path.dirname(targetDir);
  const tempDir = path.join(
    teamDir,
    `${TEMP_DIR_PREFIX}${item.productFolder}-${Date.now()}`,
  );

  let tempCreated = false;
  let productId: number | null = null;

  try {
    // 1. Cópia para a área temporária (nunca sobrescreve)
    fs.mkdirSync(teamDir, { recursive: true });
    fs.mkdirSync(tempDir);
    tempCreated = true;

    for (const image of item.images) {
      fs.copyFileSync(
        path.join(sourceDir, image.from),
        path.join(tempDir, image.to),
        fs.constants.COPYFILE_EXCL,
      );
    }

    // 2. Valida que todas as cópias foram concluídas
    for (const image of item.images) {
      const source = fs.statSync(path.join(sourceDir, image.from));
      const copy = fs.statSync(path.join(tempDir, image.to));

      if (source.size !== copy.size) {
        throw new Error(
          `Cópia incompleta de ${image.from} → ${image.to} (${copy.size}/${source.size} bytes).`,
        );
      }
    }

    // 3. Product + ProductImage em uma única transação
    const product = await prisma.$transaction(async (tx) => {
      const [byFolder, bySlug] = await Promise.all([
        tx.product.findUnique({
          where: {
            teamId_folder: {
              teamId: item.teamId,
              folder: item.productFolder,
            },
          },
          select: { id: true },
        }),
        tx.product.findUnique({
          where: { slug: item.proposedSlug ?? '' },
          select: { id: true },
        }),
      ]);

      if (byFolder || bySlug) {
        throw new Error('Conflito detectado dentro da transação.');
      }

      return tx.product.create({
        data: {
          nome: item.metadata?.nome ?? '',
          slug: item.proposedSlug ?? '',
          folder: item.productFolder,
          ativo: item.ativo,
          searchKeywords: item.searchKeywords,
          imageCount: item.images.length,
          teamId: item.teamId,
          brandId: item.brand?.id ?? 0,
          categoryId,
          seasonId,
          images: {
            create: item.images.map((image, ordem) => ({
              fileName: image.to,
              ordem,
            })),
          },
        },
        select: { id: true, slug: true },
      });
    });

    productId = product.id;

    // 4. Só após a transação: pasta temporária → destino final
    if (fs.existsSync(targetDir)) {
      throw new Error(
        `Destino passou a existir durante a importação: ${relative(targetDir)}.`,
      );
    }

    fs.renameSync(tempDir, targetDir);
    tempCreated = false;

    result.created.push({
      folder: item.productFolder,
      productId: product.id,
      slug: product.slug,
      finalPath: relative(targetDir),
      images: item.images.map((image) => image.to),
    });

    result.imagesCopied += item.images.length;
  } catch (error) {
    let rolledBack = productId === null;

    // Desfaz somente o produto criado por este item (ProductImage em cascata)
    if (productId !== null) {
      try {
        await prisma.product.delete({ where: { id: productId } });
        rolledBack = true;
      } catch (rollbackError) {
        result.errors.push({
          folder: item.productFolder,
          error: `${(error as Error).message} | FALHA AO DESFAZER produto id ${productId}: ${(rollbackError as Error).message}`,
          rolledBack: false,
        });

        throw new AbortImportError(
          `Não foi possível desfazer o produto id ${productId}; importação interrompida.`,
        );
      }
    }

    result.errors.push({
      folder: item.productFolder,
      error: (error as Error).message,
      rolledBack,
    });
  } finally {
    // Remove apenas a pasta temporária criada por este item
    if (
      tempCreated &&
      path.basename(tempDir).startsWith(TEMP_DIR_PREFIX) &&
      fs.existsSync(tempDir)
    ) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

async function executePlan(
  prisma: PrismaClient,
  report: ImportReport,
): Promise<ExecutionResult> {
  const result: ExecutionResult = {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    aborted: null,
    seasons: [],
    categories: [],
    created: [],
    skipped: [],
    errors: [],
    imagesCopied: 0,
  };

  const readyItems = report.items.filter((item) => item.status === 'PRONTO');

  // Itens fora de PRONTO nunca são executados
  report.items
    .filter((item) => item.status !== 'PRONTO')
    .forEach((item) =>
      result.skipped.push({
        folder: item.productFolder,
        reasons: [...item.blocks, ...item.conflicts],
      }),
    );

  try {
    // Resíduos de uma execução interrompida impedem nova execução
    const teamDirs = new Set(
      readyItems
        .filter((item) => item.targetPath)
        .map((item) =>
          path.dirname(path.join(PROJECT_ROOT, item.targetPath ?? '')),
        ),
    );

    for (const dir of teamDirs) {
      if (!fs.existsSync(dir)) continue;

      const leftovers = fs
        .readdirSync(dir)
        .filter((name) => name.startsWith(TEMP_DIR_PREFIX));

      if (leftovers.length) {
        throw new AbortImportError(
          `Pastas temporárias de execução anterior encontradas em ${relative(dir)}: ${leftovers.join(', ')}. Verifique e remova manualmente antes de executar.`,
        );
      }
    }

    if (!readyItems.length) return result;

    const seasonIds = await ensureSeasons(prisma, report, result);
    const categoryIds = await ensureCategories(prisma, report, result);

    for (const item of readyItems) {
      const seasonId = item.season ? seasonIds.get(item.season) : undefined;
      const categoryId = item.category
        ? categoryIds.get(item.category)
        : undefined;

      if (!seasonId || !categoryId) {
        result.skipped.push({
          folder: item.productFolder,
          reasons: ['Season ou categoria não resolvida.'],
        });
        continue;
      }

      await importItem(prisma, item, seasonId, categoryId, result);
    }
  } catch (error) {
    result.aborted = (error as Error).message;

    if (!(error instanceof AbortImportError)) {
      result.aborted = `Erro inesperado: ${result.aborted}`;
    }
  } finally {
    result.finishedAt = new Date().toISOString();
  }

  return result;
}

function printExecution(result: ExecutionResult) {
  const log = (line = '') => console.log(line);

  log();
  log('==============================================================');
  log(' RESULTADO DA EXECUÇÃO');
  log('==============================================================');

  log();
  log(`PRODUTOS CRIADOS (${result.created.length})`);
  result.created.forEach((item) =>
    log(
      `  + ${item.folder} → produto id ${item.productId} (${item.slug}) | ${item.images.length} imagens em ${item.finalPath}`,
    ),
  );

  log();
  log(`IGNORADOS / CONFLITOS (${result.skipped.length})`);
  result.skipped.forEach((item) =>
    log(`  - ${item.folder}: ${item.reasons.join(' | ')}`),
  );

  log();
  log(`ERROS (${result.errors.length})`);
  result.errors.forEach((item) =>
    log(
      `  x ${item.folder}: ${item.error} [${item.rolledBack ? 'nada ficou gravado' : 'ATENÇÃO: verificar manualmente'}]`,
    ),
  );

  log();
  log('TEMPORADAS');
  result.seasons.forEach((item) =>
    log(`  ${item.nome} (id ${item.id}) → ${item.action}`),
  );

  log();
  log('CATEGORIAS');
  result.categories.forEach((item) =>
    log(`  ${item.nome} (id ${item.id}) → ${item.action}`),
  );

  log();
  log(`IMAGENS COPIADAS: ${result.imagesCopied}`);

  if (result.aborted) {
    log();
    log(`EXECUÇÃO INTERROMPIDA: ${result.aborted}`);
  }
}

/** Valida o destino do relatório JSON antes de qualquer processamento. */
function resolveJsonTarget(target: string): string {
  const fullPath = path.resolve(process.cwd(), target);

  if (fullPath.startsWith(IMAGES_ROOT + path.sep)) {
    throw new Error('O relatório não pode ser salvo dentro de public/images.');
  }

  if (fs.existsSync(fullPath)) {
    throw new Error(`O arquivo ${fullPath} já existe e não será sobrescrito.`);
  }

  return fullPath;
}

function writeJsonReport(report: ImportReport, target: string) {
  const fullPath = resolveJsonTarget(target);

  fs.writeFileSync(fullPath, JSON.stringify(report, null, 2), { flag: 'wx' });

  console.log(`\nRelatório JSON salvo em: ${fullPath}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(HELP);
    return;
  }

  // Proteção: escrita só acontece com --execute explícito, --team e time liberado
  if (options.execute) {
    if (!options.team) {
      throw new Error('--execute exige --team <pasta>.');
    }

    if (!EXECUTE_ALLOWED_TEAMS.includes(options.team)) {
      throw new Error(
        `--execute não está liberado para "${options.team}". Liberados: ${EXECUTE_ALLOWED_TEAMS.join(', ')}.`,
      );
    }
  }

  if (options.json) resolveJsonTarget(options.json);

  if (!fs.existsSync(SOURCE_ROOT)) {
    throw new Error(`Pasta de origem não encontrada: ${SOURCE_ROOT}`);
  }

  const prisma = new PrismaClient();

  try {
    const report = await buildReport(prisma, options);

    if (options.execute) report.mode = 'EXECUTE';

    printReport(report);

    if (options.execute) {
      report.execution = await executePlan(prisma, report);

      printExecution(report.execution);

      if (report.execution.errors.length || report.execution.aborted) {
        process.exitCode = 1;
      }
    }

    if (options.json) writeJsonReport(report, options.json);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    `\nErro: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
