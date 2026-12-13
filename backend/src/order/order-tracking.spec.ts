import { TrackingEvent } from '@prisma/client';

import {
  TRACKING_CATALOG,
  currentTrackingEvent,
  resolveTracking,
} from './order-tracking';
import { OrderCodeService } from './services/order-code.service';

const at = (iso: string) => new Date(iso);

const event = (
  evento: TrackingEvent,
  createdAt: string,
  observacao: string | null = null,
) => ({ evento, observacao, createdAt: at(createdAt) });

describe('acompanhamento Piazada — catálogo e timeline', () => {
  it('catálogo fixo na ordem da timeline, com rótulo e frase', () => {
    expect(TRACKING_CATALOG.map((item) => item.evento)).toEqual([
      'COMPRA_CONFIRMADA',
      'VALIDACAO_FORNECEDOR',
      'VALIDACAO_FORNECEDOR_CONFIRMADA',
      'EM_PRODUCAO',
      'DESPACHADO',
      'CHEGOU_BRASIL',
      'EM_CURITIBA',
      'SAIU_PARA_ENTREGA',
      'ENTREGUE',
    ]);
    expect(TRACKING_CATALOG.find((i) => i.evento === 'EM_PRODUCAO')).toEqual({
      evento: 'EM_PRODUCAO',
      rotulo: 'Em produção',
      frase: 'Seu pedido está em produção',
    });
    expect(TRACKING_CATALOG.every((i) => i.rotulo && i.frase)).toBe(true);
  });

  it('só a compra confirmada: atual + todas as etapas seguintes como futuras', () => {
    const tracking = resolveTracking('PIAZADA#7K4M9X', [
      event('COMPRA_CONFIRMADA', '2026-10-03T10:00:00Z'),
    ]);

    expect(tracking.codigo).toBe('PIAZADA#7K4M9X');
    expect(tracking.atual).toMatchObject({
      evento: 'COMPRA_CONFIRMADA',
      rotulo: 'Compra confirmada',
      frase: 'Recebemos o seu pedido',
    });
    expect(tracking.etapas).toHaveLength(9);
    expect(tracking.etapas[0].estado).toBe('atual');
    expect(tracking.etapas.slice(1).every((e) => e.estado === 'futura')).toBe(
      true,
    );
    expect(tracking.etapas[1]).toMatchObject({
      observacao: null,
      createdAt: null,
    });
  });

  it('sequência completa sob encomenda: concluídas + atual com observação', () => {
    const tracking = resolveTracking('PIAZADA#7K4M9X', [
      event('COMPRA_CONFIRMADA', '2026-10-01T10:00:00Z'),
      event('VALIDACAO_FORNECEDOR', '2026-10-02T10:00:00Z'),
      event('VALIDACAO_FORNECEDOR_CONFIRMADA', '2026-10-03T10:00:00Z'),
      event('EM_PRODUCAO', '2026-10-05T14:32:00Z', 'Entrou em produção.'),
    ]);

    expect(tracking.etapas.map((e) => [e.evento, e.estado])).toEqual([
      ['COMPRA_CONFIRMADA', 'concluida'],
      ['VALIDACAO_FORNECEDOR', 'concluida'],
      ['VALIDACAO_FORNECEDOR_CONFIRMADA', 'concluida'],
      ['EM_PRODUCAO', 'atual'],
      ['DESPACHADO', 'futura'],
      ['CHEGOU_BRASIL', 'futura'],
      ['EM_CURITIBA', 'futura'],
      ['SAIU_PARA_ENTREGA', 'futura'],
      ['ENTREGUE', 'futura'],
    ]);
    expect(tracking.atual).toMatchObject({
      evento: 'EM_PRODUCAO',
      observacao: 'Entrou em produção.',
      createdAt: at('2026-10-05T14:32:00Z'),
    });
  });

  it('pronta entrega: etapas puladas ficam ocultas', () => {
    const tracking = resolveTracking('PIAZADA#7K4M9X', [
      event('COMPRA_CONFIRMADA', '2026-10-01T10:00:00Z'),
      event('DESPACHADO', '2026-10-02T10:00:00Z'),
      event('EM_CURITIBA', '2026-10-03T10:00:00Z'),
    ]);

    expect(tracking.etapas.map((e) => [e.evento, e.estado])).toEqual([
      ['COMPRA_CONFIRMADA', 'concluida'],
      ['DESPACHADO', 'concluida'],
      ['EM_CURITIBA', 'atual'],
      ['SAIU_PARA_ENTREGA', 'futura'],
      ['ENTREGUE', 'futura'],
    ]);
  });

  it('entregue: última etapa atual e nenhuma futura', () => {
    const tracking = resolveTracking('PIAZADA#7K4M9X', [
      event('COMPRA_CONFIRMADA', '2026-10-01T10:00:00Z'),
      event('ENTREGUE', '2026-10-09T10:00:00Z'),
    ]);

    expect(tracking.etapas.map((e) => e.estado)).toEqual([
      'concluida',
      'atual',
    ]);
    expect(tracking.atual?.frase).toBe('Seu pedido foi entregue');
  });

  it('sem eventos (pedido antigo): atual null e etapas futuras', () => {
    const tracking = resolveTracking(null, []);

    expect(tracking.codigo).toBeNull();
    expect(tracking.atual).toBeNull();
    expect(tracking.etapas.every((e) => e.estado === 'futura')).toBe(true);
  });

  it('evento atual = o mais avançado, independente da ordem recebida', () => {
    expect(
      currentTrackingEvent([
        event('DESPACHADO', '2026-10-02T10:00:00Z'),
        event('COMPRA_CONFIRMADA', '2026-10-01T10:00:00Z'),
      ])?.evento,
    ).toBe('DESPACHADO');
  });
});

describe('OrderCodeService — código de acompanhamento', () => {
  const service = new OrderCodeService();

  it('formato PIAZADA# + 6 caracteres do alfabeto seguro (sem 0/O/1/I)', () => {
    for (let i = 0; i < 200; i++) {
      expect(service.generateTracking()).toMatch(
        /^PIAZADA#[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/,
      );
    }
  });

  it('colisão: gera outro código até achar um livre', async () => {
    const generate = jest
      .spyOn(service, 'generateTracking')
      .mockReturnValueOnce('PIAZADA#AAAAAA')
      .mockReturnValueOnce('PIAZADA#BBBBBB');
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({ id: 1 }) // já existe
      .mockResolvedValueOnce(null);

    const codigo = await service.nextAvailableTracking({
      order: { findUnique },
    } as never);

    expect(codigo).toBe('PIAZADA#BBBBBB');
    expect(findUnique).toHaveBeenLastCalledWith({
      where: { codigoAcompanhamento: 'PIAZADA#BBBBBB' },
      select: { id: true },
    });
    generate.mockRestore();
  });

  it('colisões seguidas demais → 409', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 1 });

    await expect(
      service.nextAvailableTracking({ order: { findUnique } } as never),
    ).rejects.toThrow('Não foi possível gerar o código de acompanhamento');
  });
});
