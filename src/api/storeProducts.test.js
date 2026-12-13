import {
  getStoreProducts,
  resetStoreProductsCache,
  STORE_PRODUCTS_TTL,
  subscribeStoreProducts,
} from "./storeProducts";
import { getProducts } from "./products";

jest.mock("./products", () => ({ getProducts: jest.fn() }));

const catalog = [{ id: 1, nome: "Camisa" }];

let now;

beforeEach(() => {
  jest.clearAllMocks();
  resetStoreProductsCache();

  now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);

  getProducts.mockResolvedValue(catalog);
});

afterEach(() => {
  Date.now.mockRestore();
});

test("chamadas simultâneas compartilham a mesma Promise e uma requisição", async () => {
  const first = getStoreProducts();
  const second = getStoreProducts();

  expect(second).toBe(first);

  const [a, b] = await Promise.all([first, second]);

  expect(getProducts).toHaveBeenCalledTimes(1);
  expect(getProducts).toHaveBeenCalledWith();
  expect(a).toBe(catalog);
  expect(b).toBe(a);
});

test("dentro da validade devolve o catálogo em cache", async () => {
  await getStoreProducts();

  now += STORE_PRODUCTS_TTL - 1;

  expect(await getStoreProducts()).toBe(catalog);
  expect(getProducts).toHaveBeenCalledTimes(1);
});

test("depois da validade faz uma nova consulta", async () => {
  await getStoreProducts();

  now += STORE_PRODUCTS_TTL;

  const updated = [{ id: 2, nome: "Camisa nova" }];
  getProducts.mockResolvedValue(updated);

  expect(await getStoreProducts()).toBe(updated);
  expect(getProducts).toHaveBeenCalledTimes(2);
});

test("a validade conta a partir da resposta, não do início da requisição", async () => {
  let resolve;
  getProducts.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );

  const pending = getStoreProducts();

  // Requisição lenta: continua compartilhada mesmo após o TTL
  now += STORE_PRODUCTS_TTL * 2;
  expect(getStoreProducts()).toBe(pending);

  resolve(catalog);
  await pending;

  now += STORE_PRODUCTS_TTL - 1;
  await getStoreProducts();

  expect(getProducts).toHaveBeenCalledTimes(1);
});

test("force descarta o cache e consulta de novo", async () => {
  await getStoreProducts();

  const updated = [{ id: 2, nome: "Camisa nova" }];
  getProducts.mockResolvedValue(updated);

  expect(await getStoreProducts({ force: true })).toBe(updated);
  expect(getProducts).toHaveBeenCalledTimes(2);

  // O resultado forçado passa a ser o compartilhado
  expect(await getStoreProducts()).toBe(updated);
  expect(getProducts).toHaveBeenCalledTimes(2);
});

test("erro não fica em cache: a próxima chamada consulta de novo", async () => {
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  await expect(getStoreProducts()).rejects.toThrow("Network Error");

  expect(await getStoreProducts()).toBe(catalog);
  expect(getProducts).toHaveBeenCalledTimes(2);
});

test("erro de uma requisição antiga não descarta a mais nova", async () => {
  let reject;
  getProducts.mockReturnValueOnce(
    new Promise((_, fail) => {
      reject = fail;
    })
  );

  const old = getStoreProducts();
  const fresh = getStoreProducts({ force: true });

  reject(new Error("timeout"));
  await expect(old).rejects.toThrow("timeout");

  expect(await fresh).toBe(catalog);
  expect(getStoreProducts()).toBe(fresh);
  expect(getProducts).toHaveBeenCalledTimes(2);
});

test("resetStoreProductsCache limpa o cache", async () => {
  await getStoreProducts();

  resetStoreProductsCache();
  await getStoreProducts();

  expect(getProducts).toHaveBeenCalledTimes(2);
});

describe("aviso de recarga forçada", () => {
  test("avisa os inscritos com o catálogo novo já em cache", async () => {
    await getStoreProducts();

    const updated = [{ id: 2, nome: "Camisa nova" }];
    getProducts.mockResolvedValue(updated);

    let seen;
    const unsubscribe = subscribeStoreProducts(() => {
      // Quem é avisado lê o catálogo novo sem nova requisição
      seen = getStoreProducts();
    });

    await getStoreProducts({ force: true });

    expect(await seen).toBe(updated);
    expect(getProducts).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  test("não avisa em cargas normais, por expiração ou com erro", async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeStoreProducts(listener);

    await getStoreProducts();

    now += STORE_PRODUCTS_TTL;
    await getStoreProducts();

    getProducts.mockRejectedValueOnce(new Error("Network Error"));
    await expect(getStoreProducts({ force: true })).rejects.toThrow();

    expect(listener).not.toHaveBeenCalled();

    unsubscribe();
  });

  test("cancelar a inscrição interrompe os avisos", async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeStoreProducts(listener);

    await getStoreProducts({ force: true });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();

    await getStoreProducts({ force: true });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
