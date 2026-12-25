import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Input } from "../../../components/Ui";

import EntityModal from "../../../components/Entity/EntityModal";

export default function CountryModal({ open, country, onClose, onSave }) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      nome: "",
      codigo: "",
      slug: "",
    },
  });

  const nome = useWatch({
    control,
    name: "nome",
  });

  // Reinicia a cada abertura: o modal fica montado com open=false, então sem
  // isto um novo cadastro reaproveitaria valores e erros da abertura anterior
  // (fechar sem salvar, salvar, reabrir a mesma edição). Só roda quando o
  // modal abre ou troca de registro: não apaga o que está sendo digitado.
  useEffect(() => {
    if (!open) return;

    if (country) {
      reset({
        nome: country.nome || "",
        codigo: country.codigo || "",
        slug: country.slug || "",
      });

      return;
    }

    reset({
      nome: "",
      codigo: "",
      slug: "",
    });
  }, [open, country, reset]);

  useEffect(() => {
    if (country) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");

    setValue("slug", slug);
  }, [nome, country, setValue]);

  async function submit(data) {
    await onSave({
      ...country,
      ...data,
    });
  }

  return (
    <EntityModal
      open={open}
      title={country ? "Editar País" : "Novo País"}
      loading={isSubmitting}
      onClose={onClose}
      onSubmit={handleSubmit(submit)}
    >
      <Input
        label="Nome"
        placeholder="Brasil"
        error={errors.nome?.message}
        {...register("nome", {
          required: "Informe o nome.",
        })}
      />

      <Input
        label="Código"
        placeholder="BR"
        error={errors.codigo?.message}
        {...register("codigo", {
          required: "Informe o código.",
          maxLength: {
            value: 3,
            message: "Máximo de 3 caracteres.",
          },
          onChange: (e) => {
            e.target.value = e.target.value.toUpperCase();
          },
        })}
      />

      <Input
        label="Slug"
        placeholder="brasil"
        error={errors.slug?.message}
        {...register("slug", {
          required: "Informe o slug.",
        })}
      />
    </EntityModal>
  );
}
