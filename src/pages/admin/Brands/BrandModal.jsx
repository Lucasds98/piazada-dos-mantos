import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button, Input, Modal } from "../../../components/Ui";

export default function BrandModal({ open, brand, onClose, onSave }) {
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
      logo: "",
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

    if (brand) {
      reset({
        nome: brand.nome || "",
        slug: brand.slug || "",
        logo: brand.logo || "",
      });

      return;
    }

    reset({
      nome: "",
      slug: "",
      logo: "",
    });
  }, [open, brand, reset]);

  useEffect(() => {
    if (brand) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");

    setValue("slug", slug);
  }, [nome, brand, setValue]);

  async function submit(data) {
    await onSave({
      ...brand,
      ...data,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={brand ? "Editar Marca" : "Nova Marca"}
      width={650}
    >
      <form onSubmit={handleSubmit(submit)}>
        <Input
          label="Nome"
          placeholder="Nike"
          error={errors.nome?.message}
          {...register("nome", {
            required: "Informe o nome.",
          })}
        />

        <Input
          label="Slug"
          placeholder="nike"
          error={errors.slug?.message}
          {...register("slug", {
            required: "Informe o slug.",
          })}
        />

        <Input
          label="Logo"
          placeholder="https://piazadadosmantos.com/imagens/brands/nike.png"
          error={errors.logo?.message}
          {...register("logo")}
        />

        <div className="entity-modal-actions">
          <Button
            type="button"
            variant="outlined"
            color="secondary"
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
