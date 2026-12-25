import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { getProduct } from "../../../api/products";

import ProductForm from "./components/ProductForm";

export default function EditProduct() {
  const { id } = useParams();

  const [product, setProduct] = useState(null);

  useEffect(() => {
    // Ao trocar de produto, não mostra o anterior enquanto carrega (nem se a
    // busca falhar) e ignora a resposta de uma busca que já ficou para trás
    let atual = true;

    setProduct(null);

    async function loadProduct() {
      console.log("Buscando produto", id);
      try {
        const response = await getProduct(id);

        if (atual) setProduct(response);
      } catch (error) {
        console.error(error);
      }
    }

    loadProduct();

    return () => {
      atual = false;
    };
  }, [id]);

  if (!product) {
    return <div>Carregando...</div>;
  }

  return <ProductForm mode="edit" title="Editar Produto" product={product} />;
}
