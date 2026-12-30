import { useEffect } from "react";
import { useFormContext } from "react-hook-form";

import { FormGrid, Input, Textarea } from "../../../../components/Ui";

import "./ProductBasicInfo.css";

export default function ProductBasicInfo() {
  const {
    register,
    watch,
    setValue,
    formState: { errors, dirtyFields },
  } = useFormContext();

  const nome = watch("nome");

  // S\u00f3 regenera o slug quando o usu\u00e1rio altera o nome; ao abrir um produto
  // existente para edi\u00e7\u00e3o, o slug salvo \u00e9 preservado
  const nomeAlterado = !!dirtyFields.nome;

  useEffect(() => {
    if (!nomeAlterado) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

    setValue("slug", slug);
  }, [nome, nomeAlterado, setValue]);

  return (
    <>
      <FormGrid columns={2}>
        <Input
          label="Nome"
          placeholder="Camisa Flamengo Home 2025"
          error={errors.nome?.message}
          {...register("nome", {
            required: "Informe o nome do produto.",
          })}
        />

        <Input
          label="Slug"
          placeholder="camisa-flamengo-home-2025"
          error={errors.slug?.message}
          {...register("slug", {
            required: "Informe o slug.",
          })}
        />
      </FormGrid>

      <FormGrid columns={2}>
        <Input
          label="SKU (opcional)"
          placeholder="FLA-HOME-2025"
          error={errors.sku?.message}
          helperText="Único em toda a loja. Não repita aqui o Código da Pasta; se não usar SKU, deixe em branco."
          {...register("sku", {
            // O código da pasta se repete entre times e o SKU não pode. Só
            // confere o que foi digitado agora: um SKU antigo não trava a edição
            validate: (value, { folder }) =>
              !dirtyFields.sku ||
              !value?.trim() ||
              value.trim() !== folder?.trim() ||
              "Este é o Código da Pasta, que pode se repetir em outros times. Deixe o SKU em branco ou informe um código próprio.",
          })}
        />

        <Input
          label="Código da Pasta"
          placeholder="25-26-01"
          error={errors.folder?.message}
          helperText="Ex.: 25-26-01, 25-26-01-f, 22-23-es..."
          {...register("folder", {
            required: "Informe o código da pasta.",
            validate: (value) => !!value.trim() || "Informe o código da pasta.",
            maxLength: {
              value: 100,
              message: "Máximo de 100 caracteres.",
            },
          })}
        />
      </FormGrid>

      <Textarea
        label="Descrição Curta"
        rows={3}
        placeholder="Descrição resumida..."
        error={errors.descricaoCurta?.message}
        {...register("descricaoCurta")}
      />

      <Textarea
        label="Descrição Completa"
        rows={8}
        placeholder="Descrição completa do produto..."
        error={errors.descricao?.message}
        {...register("descricao")}
      />
    </>
  );
}
