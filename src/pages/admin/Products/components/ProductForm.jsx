import { useEffect, useState } from "react";
import { FormProvider, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiSave } from "react-icons/fi";
import toast from "react-hot-toast";

import useProductForm from "../../../../hooks/product/useProductForm";
import useProductActions, {
  PASTA_DUPLICADA,
} from "../../../../hooks/product/useProductActions";
import { toProductFormValues } from "../../../../mappers/product.mapper";

import { Button, Container, FormSection } from "../../../../components/Ui";

import ProductBasicInfo from "./ProductBasicInfo";
import ProductCommercial from "./ProductCommercial";
import ProductOrganization from "./ProductOrganization";
import ProductSeo from "./ProductSeo";
import ProductVariants from "./ProductVariants/ProductVariants";

import "./ProductForm.css";

export default function ProductForm({
  mode = "create",
  title = "Novo Produto",
  product = null,
}) {
  const navigate = useNavigate();

  const methods = useProductForm(
    product ? toProductFormValues(product) : undefined
  );

  useEffect(() => {
    if (product) {
      methods.reset(toProductFormValues(product));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  // Tipo gravado: a troca no formulário só vale para os tamanhos depois de salvar
  const [tipoSalvo, setTipoSalvo] = useState(product?.tipo ?? null);
  const tipo = useWatch({ control: methods.control, name: "tipo" });

  useEffect(() => {
    setTipoSalvo(product?.tipo ?? null);
  }, [product]);

  const { create, update, isFolderTaken } = useProductActions();

  // Mostra o conflito no próprio campo, com o foco nele
  function avisarPastaDuplicada(message) {
    methods.setError("folder", { type: "duplicada", message });
    methods.setFocus("folder");
    toast.error(message);
  }

  async function onSubmit(data) {
    const isEdit = mode === "edit" && product;

    let savedProduct;

    try {
      const pasta = { teamId: data.teamId, folder: data.folder.trim() };

      if (await isFolderTaken(pasta, isEdit ? product.id : undefined)) {
        avisarPastaDuplicada(PASTA_DUPLICADA);
        return;
      }

      if (isEdit) {
        savedProduct = await update(product.id, data);
        setTipoSalvo(savedProduct.tipo ?? null);
      } else {
        savedProduct = await create(data);
      }
    } catch (error) {
      // Detalhes técnicos (inclusive a lista de validação do DTO) ficam no console
      console.error(error, error?.response?.data);

      const apiMessage = error?.response?.data?.message;

      if (error?.response?.data?.code === "PASTA_DUPLICADA") {
        avisarPastaDuplicada(apiMessage);
        return;
      }

      toast.error(
        (typeof apiMessage === "string" && apiMessage) ||
          (isEdit
            ? "Não foi possível atualizar o produto."
            : "Não foi possível cadastrar o produto.")
      );

      return;
    }

    toast.success(
      isEdit
        ? "Produto atualizado com sucesso!"
        : "Produto cadastrado com sucesso!"
    );

    // Após criar, já abre a tela de edição
    navigate(`/admin/products/${savedProduct.id}`);
  }

  return (
    <FormProvider {...methods}>
      <Container className="product-form-page">
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <div className="product-form-header">
            <div>
              <h1>{title}</h1>

              <p>Cadastre todas as informações do produto.</p>
            </div>

            <div className="product-form-actions">
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                startIcon={<FiArrowLeft />}
                onClick={() => navigate("/admin/products")}
              >
                Voltar
              </Button>

              <Button
                type="submit"
                startIcon={<FiSave />}
                loading={methods.formState.isSubmitting}
              >
                {mode === "edit" ? "Salvar Alterações" : "Salvar Produto"}
              </Button>
            </div>
          </div>

          <div className="product-form-body">
            <FormSection
              title="Informações Básicas"
              description="Nome, descrição e identificação do produto."
            >
              <ProductBasicInfo />
            </FormSection>

            <FormSection
              title="Organização"
              description="Relacionamentos do produto."
            >
              <ProductOrganization />
            </FormSection>

            <FormSection
              title="Comercial"
              description="Preço e informações comerciais."
            >
              <ProductCommercial />
            </FormSection>

            <FormSection
              title="SEO"
              description="Informações para mecanismos de busca."
            >
              <ProductSeo />
            </FormSection>
          </div>
        </form>

        {/* Fora do <form> do produto: cada versão (com preço, tamanhos,
            estoque e imagens próprios) é salva separadamente. */}
        {mode === "edit" && product && (
          <div className="product-form-body product-form-variants">
            <ProductVariants
              product={product}
              tipo={tipo}
              tipoSalvo={tipoSalvo}
            />
          </div>
        )}
      </Container>
    </FormProvider>
  );
}
