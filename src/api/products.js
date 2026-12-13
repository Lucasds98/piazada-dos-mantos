import http from "./http";

export async function getProducts(params = {}) {
  const { data } = await http.get("/products", {
    params,
  });

  return data;
}

export async function getProduct(id) {
  const { data } = await http.get(`/products/${id}`);

  return data;
}

export async function createProduct(payload) {
  const { data } = await http.post("/products", payload);

  return data;
}

export async function updateProduct(id, payload) {
  const { data } = await http.patch(`/products/${id}`, payload);

  return data;
}

export async function calculateVariantPrice(productId, variantId, payload) {
  const { data } = await http.post(
    `/products/${productId}/variants/${variantId}/calculate-price`,
    payload
  );

  return data;
}

export async function deleteProduct(id) {
  const { data } = await http.delete(`/products/${id}`);

  return data;
}
