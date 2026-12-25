import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { Badge, Button, Input, Modal, Switch } from "../../../components/Ui";
import { ORDEM_MAXIMA_NORMAL, isSpecialSize } from "../../../utils/sizeRules";

const NOME_MAX = 30;
const ORDEM_MAX = 999;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const VAZIO = {
  nome: "",
  slug: "",
  ordem: "",
  codigoFornecedor: "",
  ativo: true,
};

function slugify(value) {
  return (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function mesmoTexto(a, b) {
  return (
    String(a ?? "")
      .trim()
      .toLowerCase() ===
    String(b ?? "")
      .trim()
      .toLowerCase()
  );
}

/** Prévia ao vivo do efeito da ordem no preço. */
function OrdemPreview({ ordem }) {
  if (!/^\d+$/.test(String(ordem ?? "").trim())) return null;

  const especial = isSpecialSize({ ordem: Number(ordem) });

  return (
    <div
      className={`size-ordem-preview ${especial ? "size-ordem-preview--especial" : ""}`}
      data-testid="size-ordem-preview"
    >
      <Badge color={especial ? "warning" : "secondary"} size="sm">
        {especial ? "Especial" : "Normal"}
      </Badge>

      <span>
        {especial
          ? "Com esta ordem, o tamanho recebe o adicional de tamanho especial."
          : "Com esta ordem, o tamanho é vendido pelo preço da versão, sem adicional."}
      </span>
    </div>
  );
}

export default function SizeModal({ open, size, sizes = [], onClose, onSave }) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: VAZIO });

  const nome = useWatch({ control, name: "nome" });
  const ordem = useWatch({ control, name: "ordem" });

  // Reinicia a cada abertura (o modal fica montado com open=false)
  useEffect(() => {
    if (!open) return;

    reset(
      size
        ? {
            nome: size.nome || "",
            slug: size.slug || "",
            ordem: size.ordem != null ? String(size.ordem) : "",
            codigoFornecedor: size.codigoFornecedor || "",
            ativo: size.ativo !== false,
          }
        : VAZIO
    );
  }, [open, size, reset]);

  // Slug automático só no cadastro
  useEffect(() => {
    if (size) return;

    setValue("slug", slugify(nome));
  }, [nome, size, setValue]);

  const outros = sizes.filter((item) => item.id !== size?.id);

  async function submit(data) {
    await onSave({
      ...(size?.id ? { id: size.id } : {}),
      nome: data.nome.trim(),
      slug: data.slug.trim(),
      ordem: Number(data.ordem),
      codigoFornecedor: data.codigoFornecedor.trim(),
      ativo: data.ativo,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={size ? "Editar Tamanho" : "Novo Tamanho"}
      width={600}
    >
      <form onSubmit={handleSubmit(submit)} noValidate>
        <Input
          label="Tamanho"
          placeholder="Ex.: 3XL"
          helperText="Nome exibido ao cliente (P, M, G, GG, 2XL, 3XL...)."
          error={errors.nome?.message}
          {...register("nome", {
            validate: (value) => {
              const texto = value.trim();

              if (!texto) return "Informe o tamanho.";
              if (texto.length > NOME_MAX)
                return `Use no máximo ${NOME_MAX} caracteres.`;
              if (outros.some((item) => mesmoTexto(item.nome, texto)))
                return "Já existe um tamanho com este nome.";

              return true;
            },
          })}
        />

        <Input
          label="Slug"
          placeholder="Ex.: 3xl"
          error={errors.slug?.message}
          {...register("slug", {
            validate: (value) => {
              const texto = value.trim();

              if (!texto) return "Informe o slug.";
              if (!SLUG_PATTERN.test(texto))
                return "Use apenas letras minúsculas, números e hífen.";
              if (outros.some((item) => mesmoTexto(item.slug, texto)))
                return "Já existe um tamanho com este slug.";

              return true;
            },
          })}
        />

        <Input
          label="Posição na grade (ordem)"
          type="number"
          inputMode="numeric"
          min={1}
          max={ORDEM_MAX}
          step={1}
          placeholder="Ex.: 6"
          helperText={`Define a sequência de exibição e o preço. Não é a numeração do tamanho. Até ${ORDEM_MAXIMA_NORMAL}: tamanho normal. Acima de ${ORDEM_MAXIMA_NORMAL}: tamanho especial, com adicional.`}
          error={errors.ordem?.message}
          {...register("ordem", {
            validate: (value) => {
              const texto = String(value ?? "").trim();

              if (!texto) return "Informe a posição na grade.";
              if (!/^\d+$/.test(texto))
                return "Use um número inteiro, sem vírgula.";

              const numero = Number(texto);

              if (numero < 1 || numero > ORDEM_MAX)
                return `Use um número de 1 a ${ORDEM_MAX}.`;

              const ocupado = outros.find(
                (item) => Number(item.ordem) === numero
              );

              if (ocupado)
                return `A posição ${numero} já é usada pelo tamanho ${ocupado.nome}.`;

              return true;
            },
          })}
        />

        <OrdemPreview ordem={ordem} />

        <Input
          label="Código do fornecedor (opcional)"
          placeholder="Ex.: XXXL"
          error={errors.codigoFornecedor?.message}
          {...register("codigoFornecedor", {
            maxLength: {
              value: 50,
              message: "Use no máximo 50 caracteres.",
            },
          })}
        />

        <Controller
          name="ativo"
          control={control}
          render={({ field }) => (
            <div className="size-modal-ativo">
              <Switch
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                label={field.value ? "Ativo" : "Inativo"}
                aria-label="Tamanho ativo"
              />

              <small>
                Tamanho inativo não pode ser oferecido em novos produtos nem
                comprado na loja.
              </small>
            </div>
          )}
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
