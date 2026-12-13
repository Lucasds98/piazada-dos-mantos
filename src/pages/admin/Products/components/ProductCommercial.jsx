import { useFormContext } from "react-hook-form";

import { Checkbox, FormGrid } from "../../../../components/Ui";

import "./ProductCommercial.css";

export default function ProductCommercial() {
  return (
    <FormGrid columns={3}>
      <Checkbox name="ativo" label="Produto Ativo" />

      <Checkbox name="destaque" label="Produto em Destaque" />

      <Checkbox name="lancamento" label="Lançamento" />
    </FormGrid>
  );
}
