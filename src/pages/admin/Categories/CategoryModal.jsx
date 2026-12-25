import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button, Input, Modal } from "../../../components/Ui";

export default function CategoryModal({ open, category, onClose, onSave }) {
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

    if (category) {
      reset({
        nome: category.nome || "",
        slug: category.slug || "",
      });

      return;
    }

    reset({
      nome: "",
      slug: "",
    });
  }, [open, category, reset]);

  useEffect(() => {
    if (category) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");

    setValue("slug", slug);
  }, [nome, category, setValue]);

  async function submit(data) {
    await onSave({
      ...category,
      ...data,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category ? "Editar Categoria" : "Nova Categoria"}
      width={600}
    >
      <form onSubmit={handleSubmit(submit)}>
        <Input
          label="Nome"
          placeholder="Jogador"
          error={errors.nome?.message}
          {...register("nome", {
            required: "Informe o nome.",
          })}
        />

        <Input
          label="Slug"
          placeholder="jogador"
          error={errors.slug?.message}
          {...register("slug", {
            required: "Informe o slug.",
          })}
        />

        <div className="entity-modal-actions">
          <Button
            variant="outlined"
            color="secondary"
            type="button"
            onClick={onClose}
          >
            Cancelar
          </Button>

          <Button type="submit" loading={isSubmitting}>
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
