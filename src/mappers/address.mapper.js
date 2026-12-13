// Conversões do formulário de endereço ↔ payload da API.
// A validação definitiva (CPF, telefone, UF, CEP) é do backend.

export const UF_OPTIONS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
].map((uf) => ({ value: uf, label: uf }));

export const onlyDigits = (value) => String(value ?? "").replace(/\D/g, "");

// Máscaras visuais
export function maskCep(value) {
  const digits = onlyDigits(value).slice(0, 8);

  return digits.length > 5
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : digits;
}

export function maskCpf(value) {
  const digits = onlyDigits(value).slice(0, 11);

  return digits
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function maskTelefone(value) {
  const digits = onlyDigits(value).slice(0, 11);

  if (digits.length <= 2) return digits;

  const ddd = digits.slice(0, 2);
  const numero = digits.slice(2);
  const split = numero.length > 8 ? 5 : 4;

  return numero.length > split
    ? `(${ddd}) ${numero.slice(0, split)}-${numero.slice(split)}`
    : `(${ddd}) ${numero}`;
}

export const EMPTY_ADDRESS_FORM = {
  apelido: "",
  destinatario: "",
  cep: "",
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  pais: "",
  cpf: "",
  telefone: "",
  principal: false,
};

// Endereço da API → valores do formulário (com máscaras)
export function toAddressFormValues(address) {
  if (!address) return { ...EMPTY_ADDRESS_FORM };

  return {
    apelido: address.apelido ?? "",
    destinatario: address.destinatario ?? "",
    cep: maskCep(address.cep),
    endereco: address.endereco ?? "",
    numero: address.numero ?? "",
    complemento: address.complemento ?? "",
    bairro: address.bairro ?? "",
    cidade: address.cidade ?? "",
    estado: address.estado ?? "",
    pais: address.pais ?? "",
    cpf: maskCpf(address.cpf),
    telefone: maskTelefone(address.telefone),
    principal: !!address.principal,
  };
}

const textOrNull = (value) => {
  const text = String(value ?? "").trim();

  return text === "" ? null : text;
};

/**
 * Valores do formulário → payload da API. Opcionais vazios vão como null
 * (limpa o campo na edição). `principal` só é enviado quando muda: o
 * backend decide as regras do endereço principal.
 */
export function toAddressPayload(values, original = null) {
  const payload = {
    apelido: textOrNull(values.apelido),
    destinatario: String(values.destinatario ?? "").trim(),
    cep: onlyDigits(values.cep),
    endereco: String(values.endereco ?? "").trim(),
    numero: String(values.numero ?? "").trim(),
    complemento: textOrNull(values.complemento),
    bairro: String(values.bairro ?? "").trim(),
    cidade: String(values.cidade ?? "").trim(),
    estado: values.estado,
    pais: textOrNull(values.pais),
    cpf: onlyDigits(values.cpf) || null,
    telefone: onlyDigits(values.telefone) || null,
  };

  const principal = !!values.principal;

  if (!original) {
    payload.principal = principal;
  } else if (principal !== !!original.principal) {
    payload.principal = principal;
  }

  return payload;
}

// Linhas de exibição do endereço
export function formatAddress(address) {
  const rua = [address.endereco, address.numero].filter(Boolean).join(", ");

  return {
    rua: address.complemento ? `${rua} — ${address.complemento}` : rua,
    bairroCidade: `${address.bairro} — ${address.cidade}/${address.estado}`,
    cep: address.cepFormatado ?? maskCep(address.cep),
    telefone: address.telefone ? maskTelefone(address.telefone) : null,
  };
}
