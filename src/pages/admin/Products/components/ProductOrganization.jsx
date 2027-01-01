import { Controller, useFormContext } from "react-hook-form";

import useProductOptions from "../../../../hooks/product/useProductOptions";

import { PRODUCT_TYPE_OPTIONS } from "../../../../mappers/product.mapper";
import { KIT_INFANTIL } from "../../../../utils/sizeRules";

import { FormGrid, Select } from "../../../../components/Ui";

export default function ProductOrganization() {
  const { brandOptions, categoryOptions, teamOptions } = useProductOptions();
  const { control } = useFormContext();

  return (
    <FormGrid columns={2}>
      <Select
        name="brandId"
        label="Marca"
        placeholder="Selecione uma marca"
        options={brandOptions}
      />

      <Select
        name="categoryId"
        label="Categoria"
        placeholder="Selecione uma categoria"
        options={categoryOptions}
      />

      <Select
        name="teamId"
        label="Time"
        placeholder="Selecione um time"
        options={teamOptions}
      />

      {/* Sem "name" no Select: o valor do enum continua como texto */}
      <Controller
        control={control}
        name="tipo"
        render={({ field }) => (
          <Select
            label="Tipo de produto"
            aria-label="Tipo de produto"
            placeholder="Não informado"
            options={PRODUCT_TYPE_OPTIONS}
            value={field.value ?? ""}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
            helperText={
              field.value === KIT_INFANTIL
                ? "Usa a grade de tamanhos infantil."
                : "Usa a grade de tamanhos adulto."
            }
          />
        )}
      />
    </FormGrid>
  );
}
