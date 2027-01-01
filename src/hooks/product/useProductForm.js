import { useForm } from "react-hook-form";

import useProductValidation from "./useProductValidation";

export default function useProductForm(initialValues = {}) {
  const { rules } = useProductValidation();

  const methods = useForm({
    defaultValues: {
      nome: "",
      slug: "",

      descricao: "",
      descricaoCurta: "",

      sku: "",
      folder: "",
      tipo: "",

      ativo: true,
      destaque: false,
      lancamento: false,

      metaTitle: "",
      metaDescription: "",
      searchKeywords: "",

      brandId: "",
      categoryId: "",
      teamId: "",

      seasonId: null,
      competitionId: null,
      supplierId: null,

      ...initialValues,
    },
    mode: "onBlur",
  });

  return {
    ...methods,
    rules,
  };
}
