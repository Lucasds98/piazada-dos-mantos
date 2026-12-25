import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { getProduct } from "../../../api/products";
import { Button, Container, EmptyState } from "../../../components/Ui";

import ProductForm from "./components/ProductForm";
import ProductFormSkeleton from "./components/ProductFormSkeleton";

const TITULO = "Editar Produto";

export default function EditProduct() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [error, setError] = useState(null);

  // "Tentar novamente" repete a busca do mesmo produto
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    // Ao trocar de produto, não mostra o anterior enquanto carrega (nem se a
    // busca falhar) e ignora a resposta de uma busca que já ficou para trás
    let atual = true;

    setProduct(null);
    setError(null);

    async function loadProduct() {
      console.log("Buscando produto", id);
      try {
        const response = await getProduct(id);

        if (atual) setProduct(response);
      } catch (error) {
        console.error(error);

        // Sem isso a tela ficaria presa no carregamento
        if (atual) setError(error);
      }
    }

    loadProduct();

    return () => {
      atual = false;
    };
  }, [id, tentativa]);

  if (error) {
    const naoEncontrado = error?.response?.status === 404;

    return (
      <Container className="product-form-page">
        <EmptyState
          title={
            naoEncontrado
              ? "Produto não encontrado."
              : "Não foi possível carregar o produto."
          }
          description={
            naoEncontrado
              ? "Ele pode ter sido removido. Volte à lista de produtos."
              : "Verifique sua conexão e tente novamente."
          }
          action={
            <div className="product-form-erro-acoes">
              {!naoEncontrado && (
                <Button onClick={() => setTentativa((n) => n + 1)}>
                  Tentar novamente
                </Button>
              )}

              <Button
                variant="outlined"
                color="secondary"
                onClick={() => navigate("/admin/products")}
              >
                Voltar para produtos
              </Button>
            </div>
          }
        />
      </Container>
    );
  }

  if (!product) {
    return <ProductFormSkeleton title={TITULO} />;
  }

  return <ProductForm mode="edit" title={TITULO} product={product} />;
}
