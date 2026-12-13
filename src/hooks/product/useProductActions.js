import {
  createProduct,
  updateProduct,
  deleteProduct,
} from "../../api/products";

import { toProductPayload } from "../../mappers/product.mapper";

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

  return {
    create,
    update,
    remove,
  };
}
