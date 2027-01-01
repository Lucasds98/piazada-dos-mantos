export const GRADE_ADULTO = "ADULTO";
export const GRADE_INFANTIL = "INFANTIL";

export const KIT_INFANTIL = "KIT_INFANTIL";

// Mesma regra do backend (size-grade.ts): a grade vem só do tipo do produto
export function gradeDoProduto(tipo) {
  return tipo === KIT_INFANTIL ? GRADE_INFANTIL : GRADE_ADULTO;
}

export const gradeDoTamanho = (size) => size?.grade ?? GRADE_ADULTO;

// Painel: as duas grades podem ter o mesmo nome (M adulto e M infantil)
export function rotuloTamanho(size) {
  const nome = size?.nome ?? "";

  return gradeDoTamanho(size) === GRADE_INFANTIL ? `${nome} (infantil)` : nome;
}
