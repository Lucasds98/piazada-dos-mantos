import { Controller, FormProvider, useForm } from "react-hook-form";

import { Button, Checkbox, FormGrid, Input, Select } from "../Ui";
import {
  UF_OPTIONS,
  maskCep,
  maskCpf,
  maskTelefone,
  onlyDigits,
  toAddressFormValues,
} from "../../mappers/address.mapper";

import "./AddressForm.css";

// Validações só de UX; a regra definitiva é do backend
const required = (label) => ({
  validate: (value) => !!String(value ?? "").trim() || `Informe ${label}.`,
});

/**
 * Formulário único de endereço (cadastro e edição). Reutilizável no
 * checkout e no perfil. `onSubmit(values)` recebe os valores do formulário;
 * quem chama converte/envia (useAddresses.saveAddress).
 */
export default function AddressForm({
  address = null,
  onSubmit,
  onCancel,
  submitting = false,
}) {
  const methods = useForm({
    defaultValues: toAddressFormValues(address),
    mode: "onBlur",
  });

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = methods;

  // Campo com máscara visual (o valor guardado é o mascarado)
  const masked = (name, mask, rules, props) => (
    <Controller
      control={control}
      name={name}
      rules={rules}
      render={({ field }) => (
        <Input
          {...props}
          ref={field.ref}
          name={field.name}
          value={field.value ?? ""}
          onChange={(event) => field.onChange(mask(event.target.value))}
          onBlur={field.onBlur}
          error={errors[name]?.message}
          fullWidth
        />
      )}
    />
  );

  return (
    <FormProvider {...methods}>
      <form
        className="address-form"
        noValidate
        onSubmit={handleSubmit((values) => onSubmit?.(values))}
        aria-label={address ? "Editar endereço" : "Novo endereço"}
      >
        <FormGrid columns={2}>
          <Input
            label="Apelido (opcional)"
            aria-label="Apelido"
            placeholder="Casa, Trabalho..."
            maxLength={50}
            error={errors.apelido?.message}
            fullWidth
            {...register("apelido")}
          />

          <Input
            label="Destinatário"
            aria-label="Destinatário"
            placeholder="Nome de quem vai receber"
            maxLength={120}
            autoComplete="name"
            error={errors.destinatario?.message}
            fullWidth
            {...register("destinatario", required("o destinatário"))}
          />
        </FormGrid>

        <FormGrid columns={3}>
          {masked(
            "cep",
            maskCep,
            {
              validate: (value) =>
                onlyDigits(value).length === 8 ||
                "Informe os 8 dígitos do CEP.",
            },
            {
              label: "CEP",
              "aria-label": "CEP",
              placeholder: "00000-000",
              inputMode: "numeric",
              autoComplete: "postal-code",
              maxLength: 9,
            }
          )}

          <Input
            label="Número"
            aria-label="Número"
            placeholder="123 ou S/N"
            maxLength={20}
            error={errors.numero?.message}
            fullWidth
            {...register("numero", required("o número"))}
          />

          <Input
            label="Complemento (opcional)"
            aria-label="Complemento"
            placeholder="Apto, bloco..."
            maxLength={100}
            error={errors.complemento?.message}
            fullWidth
            {...register("complemento")}
          />
        </FormGrid>

        <FormGrid columns={2}>
          <Input
            label="Endereço"
            aria-label="Endereço"
            placeholder="Rua, avenida..."
            maxLength={200}
            autoComplete="address-line1"
            error={errors.endereco?.message}
            fullWidth
            {...register("endereco", required("o endereço"))}
          />

          <Input
            label="Bairro"
            aria-label="Bairro"
            maxLength={100}
            error={errors.bairro?.message}
            fullWidth
            {...register("bairro", required("o bairro"))}
          />
        </FormGrid>

        <FormGrid columns={3}>
          <Input
            label="Cidade"
            aria-label="Cidade"
            maxLength={100}
            autoComplete="address-level2"
            error={errors.cidade?.message}
            fullWidth
            {...register("cidade", required("a cidade"))}
          />

          {/* Select da Ui em modo controlado: a UF é texto */}
          <Controller
            control={control}
            name="estado"
            rules={required("o estado")}
            render={({ field }) => (
              <Select
                label="Estado"
                aria-label="Estado"
                placeholder="UF"
                options={UF_OPTIONS}
                value={field.value ?? ""}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                error={errors.estado?.message}
                fullWidth
              />
            )}
          />

          <Input
            label="País (opcional)"
            aria-label="País"
            placeholder="Brasil"
            maxLength={60}
            error={errors.pais?.message}
            fullWidth
            {...register("pais")}
          />
        </FormGrid>

        <FormGrid columns={2}>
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
        </FormGrid>

        <Checkbox name="principal" label="Usar como endereço principal" />

        <div className="address-form-actions">
          {onCancel && (
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              onClick={onCancel}
              disabled={submitting}
            >
              Cancelar
            </Button>
          )}

          <Button type="submit" loading={submitting}>
            {address ? "Salvar alterações" : "Cadastrar endereço"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
