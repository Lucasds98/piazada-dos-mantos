import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../components/Ui";
import ProductCard from "../components/ProductCard/ProductCard";

import { getTeams } from "../api/teams";
import { getProducts } from "../api/products";

import toProductCard, { isPublicProduct } from "../utils/productCard";

// Ordem e títulos de exibição das categorias conhecidas
const CATEGORY_SECTIONS = [
  { slug: "camisas", title: "Camisas Oficiais" },
  { slug: "camisas-retro", title: "Camisas Retrô" },
  { slug: "camisas-femininas", title: "Camisas Femininas" },
  { slug: "treino", title: "Camisas de Treino" },
  { slug: "pre-jogo", title: "Pré-Jogo" },
];

// Agrupa os produtos por Product.category: categorias conhecidas na ordem
// fixa e, depois, as demais em ordem alfabética. Seções vazias não existem.
function groupByCategory(products) {
  const groups = new Map();

  products.forEach((product) => {
    const slug = product.category?.slug ?? "";

    if (!groups.has(slug)) {
      const known = CATEGORY_SECTIONS.find((section) => section.slug === slug);

      groups.set(slug, {
        slug,
        title: known?.title ?? product.category?.nome ?? "Outros",
        products: [],
      });
    }

    groups.get(slug).products.push(product);
  });

  const order = (slug) => {
    const index = CATEGORY_SECTIONS.findIndex(
      (section) => section.slug === slug
    );

    return index === -1 ? CATEGORY_SECTIONS.length : index;
  };

  return [...groups.values()].sort(
    (a, b) =>
      order(a.slug) - order(b.slug) || a.title.localeCompare(b.title, "pt-BR")
  );
}

export default function Time() {
  const { pais, liga, time } = useParams();

  const navigate = useNavigate();

  const [team, setTeam] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadTeamProducts() {
      try {
        setLoading(true);
        setError(null);
        setTeam(null);
        setProducts([]);

        const teams = await getTeams();

        const found = teams.find(
          (item) =>
            item.slug === time &&
            item.league?.slug === liga &&
            item.country?.slug === pais &&
            item.ativo !== false &&
            !item.deletedAt
        );

        if (!found) return;

        const data = await getProducts({ teamId: found.id });

        if (cancelled) return;

        setTeam(found);
        setProducts(data.filter(isPublicProduct).map(toProductCard));
      } catch (err) {
        console.error(err);

        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadTeamProducts();

    return () => {
      cancelled = true;
    };
  }, [pais, liga, time, reloadKey]);

  if (loading) {
    return (
      <div className="container">
        <Skeleton width={280} height={32} style={{ marginBottom: 30 }} />

        <div className="grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
        <EmptyState
          title="Não foi possível carregar as camisas."
          description="Verifique sua conexão e tente novamente."
          action={
            <Button onClick={() => setReloadKey((key) => key + 1)}>
              Tentar novamente
            </Button>
          }
        />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="container">
        <EmptyState
          title="Time não encontrado."
          description="O time que você procura não existe ou não está disponível."
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container">
      <h1 className="page-title">{team.nome}</h1>

      {products.length ? (
        groupByCategory(products).map((section) => (
          <section key={section.slug || "sem-categoria"}>
            <h2 className="section-title">{section.title}</h2>

            <div className="grid">
              {section.products.map((product) => (
                <ProductCard
                  key={product.id}
                  camisa={product}
                  onClick={() => navigate(`/produto/${product.id}`)}
                />
              ))}
            </div>
          </section>
        ))
      ) : (
        <EmptyState
          title="Nenhuma camisa disponível."
          description={`No momento não há camisas disponíveis para ${team.nome}. Confira os outros times no menu ou volte em breve.`}
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      )}
    </div>
  );
}
