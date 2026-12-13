import { FormGrid, Input, Textarea } from "../../../../components/Ui";

export default function ProductSeo() {
  return (
    <FormGrid columns={2}>
      <Input label="Meta Title" placeholder="Camisa Flamengo Home 2025" />

      <Input
        label="Palavras-chave"
        placeholder="flamengo, camisa, nike, brasileirao"
      />

      <div style={{ gridColumn: "1 / -1" }}>
        <Textarea
          label="Meta Description"
          rows={4}
          placeholder="Descrição que aparecerá no Google..."
        />
      </div>
    </FormGrid>
  );
}
