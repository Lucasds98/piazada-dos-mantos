import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Lock, Save } from "lucide-react";
import toast from "react-hot-toast";

import { Button, FormGrid, Input, Skeleton } from "../../../components/Ui";
import {
  maskCpf,
  maskTelefone,
  onlyDigits,
} from "../../../mappers/address.mapper";
import getApiErrorMessage from "../../../utils/getApiErrorMessage";
import { formatOrderDate } from "../../../utils/order";

import ContaErro from "./ContaErro";

const toFormValues = (profile) => ({
  nome: profile?.nome ?? "",
  telefone: maskTelefone(profile?.telefone ?? ""),
  cpf: maskCpf(profile?.cpf ?? ""),
});

/** Dados pessoais do usuário autenticado (nome, telefone, CPF; e-mail fixo). */
export default function DadosPessoais({ account }) {
  const { profile, loading, error, reload, saveProfile } = account;

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({ defaultValues: toFormValues(profile), mode: "onBlur" });

  // Perfil carregado/salvo: o formulário passa a refletir o backend
  useEffect(() => {
    if (profile) reset(toFormValues(profile));
  }, [profile, reset]);

  if (loading && !profile) {
    return (
      <div className="minha-conta-carregando" aria-busy="true">
        <Skeleton height={44} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <ContaErro
        error={error}
        mensagem="Não foi possível carregar seus dados."
        onRetry={reload}
      />
    );
  }

  async function onSubmit(values) {
    try {
      // Só dígitos; vazio = remover (o backend trata "" como ausente)
      await saveProfile({
        nome: values.nome.trim(),
        telefone: onlyDigits(values.telefone),
        cpf: onlyDigits(values.cpf),
      });

      toast.success("Dados atualizados com sucesso.");
    } catch (err) {
      console.error(err);

      // Erros de validação do DTO chegam em lista; aqui só há campos do
      // formulário, então as mensagens (CPF/telefone inválido) são amigáveis
      const message = err?.response?.data?.message;

      toast.error(
        Array.isArray(message)
          ? message.join(" ")
          : getApiErrorMessage(err, "Não foi possível salvar seus dados.")
      );
    }
  }

  const masked = (name, mask, rules, props) => (
    <Controller
      control={control}
      name={name}
      rules={rules}
      render={({ field, fieldState }) => (
        <Input
          {...props}
          value={field.value}
          onChange={(event) => field.onChange(mask(event.target.value))}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          fullWidth
        />
      )}
    />
  );

  return (
    <form
      className="minha-conta-form"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      <FormGrid columns={2}>
        <Input
          label="Nome completo"
          aria-label="Nome completo"
          autoComplete="name"
          error={errors.nome?.message}
          fullWidth
          {...register("nome", {
            validate: (value) => !!value.trim() || "Informe o nome.",
            maxLength: {
              value: 120,
              message: "O nome deve ter no máximo 120 caracteres.",
            },
          })}
        />

        {/* Sem fluxo de confirmação do novo e-mail: somente leitura */}
        <Input
          label="E-mail"
          aria-label="E-mail"
          value={profile?.email ?? ""}
          readOnly
          aria-readonly="true"
          rightIcon={<Lock size={16} aria-hidden="true" />}
          helperText="O e-mail é usado para entrar na conta e não pode ser alterado por aqui."
          fullWidth
        />
      </FormGrid>

      <FormGrid columns={2}>
        {masked(
          "telefone",
          maskTelefone,
          {
            validate: (value) =>
              !onlyDigits(value) ||
              [10, 11].includes(onlyDigits(value).length) ||
              "Informe DDD + número.",
          },
          {
            label: "Telefone (opcional)",
            "aria-label": "Telefone",
            placeholder: "(41) 99999-9999",
            inputMode: "tel",
            autoComplete: "tel",
            maxLength: 15,
          }
        )}

        {masked(
          "cpf",
          maskCpf,
          {
            validate: (value) =>
              !onlyDigits(value) ||
              onlyDigits(value).length === 11 ||
              "CPF incompleto.",
          },
          {
            label: "CPF (opcional)",
            "aria-label": "CPF",
            placeholder: "000.000.000-00",
            inputMode: "numeric",
            maxLength: 14,
          }
        )}
      </FormGrid>

      {profile?.createdAt && (
        <p className="minha-conta-nota">
          Cliente desde {formatOrderDate(profile.createdAt)}.
        </p>
      )}

      <div className="minha-conta-acoes">
        <Button
          type="submit"
          startIcon={<Save size={18} />}
          loading={isSubmitting}
          disabled={!isDirty}
        >
          Salvar alterações
        </Button>

        {isDirty && (
          <Button
            type="button"
            variant="text"
            color="secondary"
            onClick={() => reset(toFormValues(profile))}
            disabled={isSubmitting}
          >
            Descartar
          </Button>
        )}
      </div>
    </form>
  );
}
