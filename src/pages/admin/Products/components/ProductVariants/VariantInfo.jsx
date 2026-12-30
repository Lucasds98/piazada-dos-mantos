import { Controller, useFormContext, useWatch } from "react-hook-form";

import {
  FormGrid,
  Input,
  Select,
  Switch,
  Textarea,
} from "../../../../../components/Ui";

import {
  SLEEVE_OPTIONS,
  VARIANT_MODEL_OPTIONS,
} from "../../../../../mappers/productVariant.mapper";

import "./VariantInfo.css";

const toNumber = (value) => Number(String(value).replace(",", "."));

// Select do Ui usado em modo controlado (sem "name"): o valor do enum é
// mantido como texto, sem a conversão Number() do modo de formulário
function EnumSelect({ name, label, options, rules }) {
  const { control } = useFormContext();

  return (
    <Controller
      control={control}
      name={name}
      rules={rules}
      render={({ field, fieldState }) => (
        <Select
          label={label}
          options={options}
          placeholder="Selecione..."
          value={field.value ?? ""}
          onChange={(event) => field.onChange(event.target.value)}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          fullWidth
        />
      )}
    />
  );
}

// Nome da versão é opcional: em branco, vira modelo + manga
// (ex.: "Torcedor · Manga curta").
export default function VariantInfo() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext();

  const ativo = useWatch({ control, name: "ativo" });

  return (
    <div className="variant-info">
      <FormGrid columns={3}>
        <Input
          label="Nome da versão (opcional)"
          placeholder="Automático: modelo · manga"
          {...register("nome")}
        />

        <Input
          label="SKU"
          placeholder="CAP-2324-01-TOR"
          helperText="Único em toda a loja: inclua o time e a versão, não só o código da pasta."
          error={errors.sku?.message}
          {...register("sku", {
            validate: (value) => !!value?.trim() || "Informe o SKU.",
          })}
        />

        <Input
          label="Preço (R$)"
          placeholder="299,90"
          inputMode="decimal"
          error={errors.preco?.message}
          {...register("preco", {
            validate: (value) => {
              if (value === "" || value == null) {
                return ativo ? "Informe o preço da variante ativa." : true;
              }

              const number = toNumber(value);

              if (Number.isNaN(number)) return "Preço inválido.";

              if (ativo && number <= 0)
                return "O preço deve ser maior que zero.";

              return true;
            },
          })}
        />
      </FormGrid>

      <FormGrid columns={3}>
        <EnumSelect
          name="modelo"
          label="Modelo"
          options={VARIANT_MODEL_OPTIONS}
          rules={{ required: "Selecione o modelo." }}
        />

        <EnumSelect
          name="manga"
          label="Manga"
          options={SLEEVE_OPTIONS}
          rules={{ required: "Selecione a manga." }}
        />

        {/* Pronta entrega × sob encomenda é calculado por tamanho (estoque +
            "aceita encomenda"); a versão só define o prazo da encomenda */}
        <Input
          label="Prazo da encomenda (dias)"
          type="number"
          min={1}
          placeholder="Ex.: 30"
          error={errors.prazoDias?.message}
          {...register("prazoDias", {
            validate: (value) =>
              value === "" ||
              (Number.isInteger(Number(value)) && Number(value) >= 1) ||
              "Informe o prazo em dias (mínimo 1).",
          })}
        />
      </FormGrid>

      <p className="variant-info-hint">
        O prazo vale para os tamanhos que aceitam encomenda quando não há
        estoque físico. Com estoque, o tamanho é vendido como pronta entrega.
      </p>

      <FormGrid columns={2}>
        <Input
          label="Ordem de exibição"
          type="number"
          min={0}
          error={errors.ordem?.message}
          {...register("ordem", {
            validate: (value) =>
              value === "" ||
              (Number.isInteger(Number(value)) && Number(value) >= 0) ||
              "A ordem deve ser um número inteiro a partir de 0.",
          })}
        />

        <Controller
          control={control}
          name="ativo"
          render={({ field }) => (
            <div className="variant-info-switch">
              <Switch
                label={field.value ? "Versão ativa" : "Versão inativa"}
                checked={!!field.value}
                onChange={(event) => field.onChange(event.target.checked)}
              />
            </div>
          )}
        />
      </FormGrid>

      <Textarea
        label="Descrição (opcional)"
        rows={2}
        placeholder="Detalhes específicos desta versão."
        {...register("descricao")}
      />
    </div>
  );
}
