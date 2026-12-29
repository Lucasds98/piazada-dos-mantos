import { useCallback, useEffect, useRef, useState } from "react";

import { getOrders } from "../api/orders";

const POR_PAGINA = 100;

// Os pedidos vêm do mais recente ao mais antigo: para na primeira página que
// passa de `desde` (null = todos), sem ler o histórico inteiro à toa
async function buscarDesde(desde, continuar) {
  // Por id: um pedido novo durante a leitura empurra a lista e repete itens
  const pedidos = new Map();
  let pagina = 1;
  let totalPaginas = 1;

  do {
    const data = await getOrders({ pagina, porPagina: POR_PAGINA });
    const items = Array.isArray(data?.items) ? data.items : [];

    if (!continuar()) return null;

    items.forEach((item) => pedidos.set(item.id, item));
    totalPaginas = Number.isFinite(data?.totalPaginas) ? data.totalPaginas : 1;

    const ultimo = items[items.length - 1];

    if (!ultimo) break;
    if (desde !== null && new Date(ultimo.createdAt).getTime() < desde) break;

    pagina += 1;
  } while (pagina <= totalPaginas);

  return [...pedidos.values()];
}

const cobre = (dados, desde) =>
  Boolean(dados) &&
  (dados.desde === null || (desde !== null && dados.desde <= desde));

/**
 * Pedidos criados a partir de `desde` (milissegundos; null = todos), só para
 * leitura. Um período já coberto pelos dados da tela não consulta a API de
 * novo; `ready` indica se os pedidos atuais bastam para o período pedido.
 */
export default function useDashboardOrders(desde) {
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const dadosRef = useRef(null);
  const requisicaoRef = useRef(0);

  const load = useCallback(async () => {
    const requisicao = ++requisicaoRef.current;
    const atual = () => requisicao === requisicaoRef.current;

    try {
      setLoading(true);
      setError(null);

      const pedidos = await buscarDesde(desde, atual);

      if (!pedidos || !atual()) return;

      dadosRef.current = { pedidos, desde, em: new Date() };
      setDados(dadosRef.current);
    } catch (err) {
      if (!atual()) return;

      console.error(err);

      setError(err);
    } finally {
      if (atual()) setLoading(false);
    }
  }, [desde]);

  useEffect(() => {
    if (cobre(dadosRef.current, desde)) {
      // Descarta uma busca maior que ainda estivesse em andamento
      requisicaoRef.current += 1;
      setLoading(false);
      setError(null);
      return;
    }

    load();
  }, [desde, load]);

  // Ao sair da tela, interrompe a leitura das próximas páginas
  useEffect(
    () => () => {
      requisicaoRef.current += 1;
    },
    []
  );

  return {
    orders: dados?.pedidos ?? [],
    updatedAt: dados?.em ?? null,
    ready: cobre(dados, desde),
    loading,
    error,
    reload: load,
  };
}
