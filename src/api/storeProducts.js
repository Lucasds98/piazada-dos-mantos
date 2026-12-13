import { getProducts } from "./products";

// Validade do catálogo compartilhado da loja
export const STORE_PRODUCTS_TTL = 60 * 1000;

// { promise, expiresAt }: expiresAt fica null enquanto a requisição está em
// andamento (chamadas simultâneas recebem a mesma Promise)
let cache = null;

// Avisados quando uma recarga forçada termina com sucesso
const listeners = new Set();

// Inscreve um callback chamado após cada recarga forçada bem-sucedida (o
// catálogo novo já está em cache: getStoreProducts() o devolve sem nova
// requisição). Devolve a função que cancela a inscrição.
export function subscribeStoreProducts(listener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function isValid(entry) {
  return !!entry && (entry.expiresAt === null || Date.now() < entry.expiresAt);
}

// Catálogo da loja pública (GET /products sem filtros) compartilhado entre
// Home, menu e listagens: uma requisição atende todos os hooks e o
// resultado vale por STORE_PRODUCTS_TTL. "force" (botão "Tentar novamente")
// descarta o cache e consulta de novo. Em caso de erro o cache é descartado.
// O admin continua usando getProducts diretamente.
export function getStoreProducts({ force = false } = {}) {
  if (!force && isValid(cache)) return cache.promise;

  const entry = { promise: null, expiresAt: null };

  entry.promise = getProducts().then(
    (products) => {
      entry.expiresAt = Date.now() + STORE_PRODUCTS_TTL;

      // Recarga forçada: avisa quem já exibe o catálogo anterior. O aviso
      // acontece antes de quem pediu a recarga receber a resposta
      if (force && cache === entry) {
        listeners.forEach((listener) => listener());
      }

      return products;
    },
    (error) => {
      if (cache === entry) cache = null;

      throw error;
    }
  );

  cache = entry;

  return entry.promise;
}

// Descarta o catálogo em memória (usado pelos testes)
export function resetStoreProductsCache() {
  cache = null;
}
