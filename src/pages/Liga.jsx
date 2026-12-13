import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../components/Ui";
import ProductCard from "../components/ProductCard/ProductCard";

import useLeagueProducts from "../hooks/useLeagueProducts";

import "./Liga.css";

// Listagem de uma liga (/futebol/:pais/:liga) ou de um país
// (/futebol/:pais): todas as camisas dos times, separadas por time. O nome
// do time leva à página dele (/futebol/:pais/:liga/:time); o país da URL é
// o país do time, como no menu (useNavigation).
export default function Liga() {
  const { pais, liga } = useParams();

  const navigate = useNavigate();

  const { groups, title, notFound, loading, error, reload } = useLeagueProducts(
    pais,
    liga
  );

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
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="container">
        <EmptyState
          title={liga ? "Liga não encontrada." : "País não encontrado."}
          description="A página que você procura não existe ou não está disponível."
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container">
      <h1 className="page-title">{title}</h1>

      {groups.length ? (
        groups.map(({ team, products }) => (
          <section key={team.id}>
            <h2 className="section-title">
              <Link
                to={`/futebol/${pais}/${team.league.slug}/${team.slug}`}
                className="liga-team-link"
              >
                {team.nome}
              </Link>
            </h2>

            <div className="grid">
              {products.map((product) => (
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
          description={`No momento não há camisas disponíveis em ${title}. Volte em breve.`}
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      )}
    </div>
  );
}
