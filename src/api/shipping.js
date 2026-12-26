import http from "./http";

// Cotação de frete do carrinho do usuário autenticado. Envia o CEP e, no
// checkout, o endereço cadastrado (rota até o endereço completo): subtotal,
// frete, total e cobertura são calculados pelo backend.
// Resposta: { resultado, cep, cidade, uf, subtotal, frete, total, distanciaKm }
//   CALCULADO: + modalidade { codigo, nome, prazoDiasUteis }, freteGratis,
//              faltaParaFreteGratis, faixa (prazo null = não configurado)
//   A_COMBINAR | OUTRA_CIDADE: frete e total null + mensagem
export async function quoteShipping(cep, enderecoId) {
  const response = await http.post("/shipping/quote", {
    cep,
    ...(enderecoId ? { enderecoId } : {}),
  });
  return response.data;
}
