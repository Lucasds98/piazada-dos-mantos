import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  CEP_LOCATION_RESOLVER,
  type CepLocationResolver,
} from '../../shipping/cep-location.resolver';
import {
  ADMIN_SETTING_FIELDS,
  ADMIN_SETTING_KEYS,
  ADMIN_SETTING_NAMES,
  AdminSettingField,
  StoredSetting,
  serializeSetting,
  settingsVersion,
  toAdminSettings,
} from '../admin-settings.fields';
import { UpdateAdminSettingsDto } from '../dto/update-admin-settings.dto';

import { FindAdminSettingsService } from './find-admin-settings.service';

/**
 * Grava as configurações comerciais alteradas pelo ADMIN.
 *
 * - Somente as chaves de ADMIN_SETTING_FIELDS (o DTO recusa as demais).
 * - O resultado precisa continuar válido para o frete (mesmas regras do
 *   ShippingSettingsService): faixa 1 < faixa 2 < faixa 3, CEP de origem
 *   existente e valor informado quando o frete grátis está ligado.
 * - Concorrência: as linhas ficam travadas (FOR UPDATE) durante a gravação
 *   e, se a versão mudou desde que o admin abriu, responde 409 sem gravar.
 */
@Injectable()
export class UpdateAdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CEP_LOCATION_RESOLVER)
    private readonly locationResolver: CepLocationResolver,
    private readonly findAdminSettingsService: FindAdminSettingsService,
  ) {}

  async execute({ versao, ...dados }: UpdateAdminSettingsDto) {
    const alterados = ADMIN_SETTING_NAMES.filter(
      (name) => dados[name] !== undefined,
    );

    if (!alterados.length) {
      throw new BadRequestException('Nenhuma alteração informada.');
    }

    // Chamada externa: fora da transação (que mantém as linhas travadas)
    if (dados.origemCep !== undefined) {
      await this.validarCepOrigem(dados.origemCep);
    }

    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<StoredSetting[]>`
        SELECT chave, valor, "updatedAt"
        FROM settings
        WHERE chave IN (${Prisma.join(ADMIN_SETTING_KEYS)})
        FOR UPDATE
      `;

      if (settingsVersion(rows) !== versao) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          code: 'CONFLITO_CONFIGURACAO',
          message:
            'As configurações foram alteradas por outra pessoa depois que você abriu a página. Recarregue para ver os valores atuais antes de salvar.',
        });
      }

      // Valores finais: os atuais + SÓ os enviados (a instância do DTO traz
      // os demais campos como undefined, que não podem apagar os atuais)
      this.validarFaixas({
        ...toAdminSettings(rows).valores,
        ...Object.fromEntries(alterados.map((name) => [name, dados[name]])),
      });

      const atuais = new Map(rows.map((row) => [row.chave, row.valor]));

      for (const name of alterados) {
        const { chave, tipo, descricao } = ADMIN_SETTING_FIELDS[name];
        const valor = serializeSetting(tipo, dados[name]!);

        // Igual ao gravado: não toca (a versão não muda à toa)
        if (atuais.get(chave) === valor) continue;

        await tx.setting.upsert({
          where: { chave },
          update: { valor },
          create: { chave, valor, descricao },
        });
      }
    });

    return this.findAdminSettingsService.execute();
  }

  /**
   * Faixas do frete, compatíveis com freteByDistance (limites superiores
   * inclusivos): 0 < faixa 1 < faixa 2 < faixa 3; acima da faixa 3 o frete
   * é a combinar. O preço não diminui com a distância.
   * Valores atuais ilegíveis (null) ficam de fora da comparação.
   */
  private validarFaixas(valores: Partial<Record<AdminSettingField, unknown>>) {
    const numero = (value: unknown): value is number =>
      typeof value === 'number';
    const {
      faixa1MaxKm,
      faixa2MaxKm,
      faixa3MaxKm,
      faixa1Valor,
      faixa2Valor,
      faixa3Valor,
    } = valores;
    const erros: string[] = [];

    if (
      numero(faixa1MaxKm) &&
      numero(faixa2MaxKm) &&
      faixa1MaxKm >= faixa2MaxKm
    ) {
      erros.push(
        'A distância máxima da faixa 1 deve ser menor que a da faixa 2.',
      );
    }

    if (
      numero(faixa2MaxKm) &&
      numero(faixa3MaxKm) &&
      faixa2MaxKm >= faixa3MaxKm
    ) {
      erros.push(
        'A distância máxima da faixa 2 deve ser menor que a da faixa 3.',
      );
    }

    if (
      numero(faixa1Valor) &&
      numero(faixa2Valor) &&
      faixa1Valor > faixa2Valor
    ) {
      erros.push('O valor da faixa 1 deve ser menor ou igual ao da faixa 2.');
    }

    if (
      numero(faixa2Valor) &&
      numero(faixa3Valor) &&
      faixa2Valor > faixa3Valor
    ) {
      erros.push('O valor da faixa 2 deve ser menor ou igual ao da faixa 3.');
    }

    if (
      valores.freteGratisAtivo === true &&
      !numero(valores.freteGratisAcimaDe)
    ) {
      erros.push(
        'Informe o valor "Frete grátis acima de" para ligar o frete grátis.',
      );
    }

    if (erros.length) {
      throw new BadRequestException(erros.length === 1 ? erros[0] : erros);
    }
  }

  /** O frete localiza o CEP de origem em todo cálculo: precisa existir. */
  private async validarCepOrigem(cep: string) {
    try {
      await this.locationResolver.locate(cep);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;

      // O resolvedor responde 400 para CEP inexistente; o resto é indisponibilidade
      if (error instanceof BadRequestException) {
        throw new BadRequestException(
          'CEP de origem não encontrado. Confira o CEP da loja.',
        );
      }

      throw new ServiceUnavailableException(
        'Não foi possível validar o CEP de origem agora. Tente novamente em instantes.',
      );
    }
  }
}
