import {
  createProduct,
  updateProduct,
  deleteProduct,
  getProducts,
} from "../../api/products";

import { toProductPayload } from "../../mappers/product.mapper";

export const PASTA_DUPLICADA =
  "Este código de pasta já está cadastrado para este time. Informe outro código.";

export default function useProductActions() {
  async function create(data) {
    return createProduct(toProductPayload(data));
  }

  async function update(id, data) {
    return updateProduct(id, toProductPayload(data));
  }

  async function remove(id) {
    return deleteProduct(id);
  }

  // O código da pasta é único por time: consulta só os produtos do time
  // escolhido. Se a consulta falhar, quem decide é o backend (409)
  async function isFolderTaken({ teamId, folder }, ignoreId) {
    try {
      const products = await getProducts({ teamId });

      return products.some(
        (product) => product.id !== ignoreId && product.folder === folder
      );
    } catch (error) {
      console.error(error);

      return false;
    }
  }

  return {
    isFolderTaken,
    create,
    update,
    remove,
  };
}
