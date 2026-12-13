import useProductOptions from "../../../../hooks/product/useProductOptions";

import { FormGrid, Select } from "../../../../components/Ui";

export default function ProductOrganization() {
  const { brandOptions, categoryOptions, teamOptions } = useProductOptions();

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
    </FormGrid>
  );
}
