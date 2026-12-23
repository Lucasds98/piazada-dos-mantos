import 'reflect-metadata';

import {
  MODULE_METADATA,
  SELF_DECLARED_DEPS_METADATA,
} from '@nestjs/common/constants';

// Importa o módulo como a aplicação importa (a ordem de carga dos arquivos é
// a mesma da produção). Um import circular entre services deixa o tipo de um
// parâmetro do construtor `undefined` e a API não sobe
// ("UndefinedDependencyException"), mesmo com o TypeScript compilando.
// No build do Nest o tipo fica `undefined`; no ts-jest a mesma referência
// vira `Object` — os dois indicam dependência não resolvida.
import { PaymentModule } from './payment.module';

type Provider = { name: string };

function providersOf(module: object): Provider[] {
  const providers = (Reflect.getMetadata(MODULE_METADATA.PROVIDERS, module) ??
    []) as unknown[];

  return providers.filter(
    (provider): provider is Provider => typeof provider === 'function',
  );
}

describe('PaymentModule — injeção de dependências', () => {
  it('nenhum provider tem dependência indefinida (import circular)', () => {
    const indefinidas = providersOf(PaymentModule).flatMap((provider) => {
      const tipos = (Reflect.getMetadata('design:paramtypes', provider) ??
        []) as unknown[];
      // Parâmetros com @Inject(TOKEN) não dependem do tipo emitido
      const comToken = new Set(
        (
          (Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, provider) ??
            []) as { index: number }[]
        ).map(({ index }) => index),
      );

      return tipos
        .map((tipo, indice) =>
          !comToken.has(indice) && (tipo === undefined || tipo === Object)
            ? indice
            : null,
        )
        .filter((indice) => indice !== null)
        .map((indice) => `${provider.name}[${indice}]`);
    });

    expect(indefinidas).toEqual([]);
  });
});
