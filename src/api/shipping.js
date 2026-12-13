import http from "./http";

// Cotação de frete do carrinho do usuário autenticado. Envia SOMENTE o CEP:
// subtotal, frete, total e cobertura são calculados pelo backend.
// Resposta: { cep, subtotal, frete, total, freteGratis,
//             faltaParaFreteGratis, distanciaKm, faixa }
export async function quoteShipping(cep) {
  const response = await http.post("/shipping/quote", { cep });
  return response.data;
}
