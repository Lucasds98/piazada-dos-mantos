import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { getProduct } from "../../../api/products";

import ProductForm from "./components/ProductForm";

export default function EditProduct() {
  const { id } = useParams();

  const [product, setProduct] = useState(null);

  useEffect(() => {
    async function loadProduct() {
      console.log("Buscando produto", id);
      try {
        const response = await getProduct(id);

        setProduct(response);
      } catch (error) {
        console.error(error);
      }
    }

    loadProduct();
  }, [id]);

  if (!product) {
    return <div>Carregando...</div>;
  }

  return <ProductForm mode="edit" title="Editar Produto" product={product} />;
}
