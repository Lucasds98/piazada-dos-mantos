import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../../components/Ui";
import ProductCard from "../../components/ProductCard/ProductCard";

import useFavorites from "../../hooks/useFavorites";
import useStoreCatalogSync from "../../hooks/useStoreCatalogSync";

import { getStoreProducts } from "../../api/storeProducts";

import toProductCard, { isPublicProduct } from "../../utils/productCard";

import "./Favoritos.css";

export default function Favoritos() {
  const navigate = useNavigate();

  const { favorites, loading, error, reload } = useFavorites();

  // Catálogo da loja (GET /products, em cache e compartilhado com as
  // listagens): traz as versões com preço e imagem, que /favorites não traz.
  // status: "loading" | "ready" | "error"
  const [catalog, setCatalog] = useState({ status: "loading", byId: null });

  const requestRef = useRef(0);

  // Mesmo contrato das listagens da loja ({ force, silent }); uma falha só
  // tira preço e imagem das versões (os cards usam os dados do favorito)
  const loadCatalog = useCallback(
    async ({ force = false, silent = false } = {}) => {
      const request = ++requestRef.current;

      try {
        const products = await getStoreProducts({ force });

        if (request !== requestRef.current) return;

        setCatalog({
          status: "ready",
          byId: new Map(products.map((product) => [product.id, product])),
        });
      } catch (err) {
        console.error(err);

        if (request !== requestRef.current) return;

        // Silenciosa: mantém o catálogo anterior, se houver; sem ele, sai do
        // "loading" (os cards usam os dados do favorito)
        setCatalog((current) =>
          silent && current.status !== "loading"
            ? current
            : { status: "error", byId: null }
        );
      }
    },
    []
  );

  // Recarrega em silêncio quando outra seção força um catálogo novo
  useStoreCatalogSync(loadCatalog);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Itens otimistas (ainda sem dados do produto) aparecem quando a API
  // responder. Dados do catálogo quando houver; senão, os do favorito.
  // Basta uma das fontes (favorito ou catálogo) indicar que o produto não está
  // público (inativo ou excluído) para ele ficar oculto.
  const products = favorites
    .filter((favorite) => isPublicProduct(favorite.product))
    .map(
      (favorite) =>
        catalog.byId?.get(Number(favorite.productId)) ?? favorite.product
    )
    .filter(isPublicProduct)
    .map(toProductCard);

  // Espera o catálogo antes de mostrar os cards (evita o preço "aparecer")
  const waitingCatalog = catalog.status === "loading" && products.length > 0;

  return (
    <div className="container favoritos">
      <h1 className="page-title">Meus favoritos</h1>

      {(loading && !favorites.length) || waitingCatalog ? (
        <div className="grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      ) : error && !favorites.length ? (
        <EmptyState
          title="Não foi possível carregar seus favoritos."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      ) : products.length ? (
        <>
          <p className="favoritos-total">
            {products.length === 1
              ? "1 produto salvo"
              : `${products.length} produtos salvos`}
          </p>

          <div className="grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                camisa={product}
                onClick={() => navigate(`/produto/${product.id}`)}
              />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="Você ainda não tem produtos favoritos."
          description="Toque no coração de uma camisa para guardá-la aqui."
          action={
            <Button onClick={() => navigate("/")}>Explorar camisas</Button>
          }
        />
      )}
    </div>
  );
}
