export default function useProductValidation() {
  return {
    rules: {
      nome: {
        required: "Informe o nome do produto.",
      },

      slug: {
        required: "Informe o slug.",
      },

      brandId: {
        required: "Selecione uma marca.",
      },

      categoryId: {
        required: "Selecione uma categoria.",
      },

      teamId: {
        required: "Selecione um time.",
      },
    },
  };
}
