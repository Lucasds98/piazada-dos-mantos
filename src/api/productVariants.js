import http from "./http";

const variantsUrl = (productId) => `/products/${productId}/variants`;

// ------------------------------------------------------------------
// Variantes
// ------------------------------------------------------------------

export const getVariants = async (productId) => {
  const { data } = await http.get(variantsUrl(productId));
  return data;
};

export const createVariant = async (productId, payload) => {
  const { data } = await http.post(variantsUrl(productId), payload);
  return data;
};

export const updateVariant = async (productId, variantId, payload) => {
  const { data } = await http.patch(
    `${variantsUrl(productId)}/${variantId}`,
    payload
  );
  return data;
};

export const deleteVariant = async (productId, variantId) => {
  const { data } = await http.delete(`${variantsUrl(productId)}/${variantId}`);
  return data;
};

// ------------------------------------------------------------------
// Tamanhos e estoque da variante
// ------------------------------------------------------------------

export const createVariantSize = async (productId, variantId, payload) => {
  const { data } = await http.post(
    `${variantsUrl(productId)}/${variantId}/sizes`,
    payload
  );
  return data;
};

export const updateVariantSize = async (
  productId,
  variantId,
  variantSizeId,
  payload
) => {
  const { data } = await http.patch(
    `${variantsUrl(productId)}/${variantId}/sizes/${variantSizeId}`,
    payload
  );
  return data;
};

export const deleteVariantSize = async (
  productId,
  variantId,
  variantSizeId
) => {
  const { data } = await http.delete(
    `${variantsUrl(productId)}/${variantId}/sizes/${variantSizeId}`
  );
  return data;
};

// ------------------------------------------------------------------
// Imagens da variante (VariantImage)
// ------------------------------------------------------------------

// Só o envio de imagens espera mais que o timeout global (10s): inclui a
// subida dos arquivos e o backend processa e envia uma imagem por vez. Se o
// cliente desistir antes, o servidor NÃO aborta e as imagens podem ser salvas.
export const VARIANT_IMAGES_UPLOAD_TIMEOUT_MS = 120000;

// Envia novas imagens; substitui a galeria atual da variante
export const uploadVariantImages = async (productId, variantId, files) => {
  const formData = new FormData();

  files.forEach((file) => formData.append("files", file));

  const { data } = await http.post(
    `${variantsUrl(productId)}/${variantId}/images`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: VARIANT_IMAGES_UPLOAD_TIMEOUT_MS,
    }
  );
  return data;
};

export const setVariantPrincipalImage = async (
  productId,
  variantId,
  imageId
) => {
  const { data } = await http.patch(
    `${variantsUrl(productId)}/${variantId}/images/${imageId}/principal`
  );
  return data;
};

export const deleteVariantImage = async (productId, variantId, imageId) => {
  const { data } = await http.delete(
    `${variantsUrl(productId)}/${variantId}/images/${imageId}`
  );
  return data;
};
