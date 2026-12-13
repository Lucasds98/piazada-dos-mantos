import { useNavigate } from "react-router-dom";

import Hero from "../components/Hero/Hero";
import Benefits from "../components/Benefits/Benefits";
import Brands from "../components/Brands/Brands";
import ProductSection from "../components/ProductSection/ProductSection";

import useCategoryProducts from "../hooks/useCategoryProducts";
import useLeagueProducts from "../hooks/useLeagueProducts";

import "./Dashboard.css";

// Quantidade de camisas em cada carrossel da Home (Lançamentos, Retrô e
// Brasileirão); "Ver todas" abre a listagem completa. A vitrine do Hero tem
// limite próprio (useLaunches)
const HOME_SECTION_LIMIT = 8;

// Categoria real das camisas retrô (Category.slug)
const RETRO_SLUG = "camisas-retro";

// Liga real do Brasileirão (Country.slug / League.slug)
const BRASILEIRAO_PAIS = "brasil";
const BRASILEIRAO_LIGA = "brasileirao-serie-a";

// useLeagueProducts agrupa os cards por time; no carrossel os times são
// intercalados (um card de cada time por vez) para não mostrar só o primeiro
function interleaveTeams(groups) {
  const cards = [];
  const longest = Math.max(0, ...groups.map((group) => group.products.length));

  for (let index = 0; index < longest; index += 1) {
    groups.forEach((group) => {
      if (group.products[index]) cards.push(group.products[index]);
    });
  }

  return cards;
}

export default function Dashboard() {
  const navigate = useNavigate();

  // Mesma listagem de /categoria/lancamentos (Product.lancamento)
  const launches = useCategoryProducts("lancamentos");

  // Mesma listagem de /categoria/camisas-retro (Product.category)
  const retros = useCategoryProducts(RETRO_SLUG);

  // Mesma listagem da página da liga (/futebol/brasil/brasileirao-serie-a):
  // camisas dos times da liga, de qualquer categoria
  const brasileirao = useLeagueProducts(BRASILEIRAO_PAIS, BRASILEIRAO_LIGA);

  return (
    <div className="dashboard">
      <Hero />

      <Benefits />

      <Brands />

      <ProductSection
        titulo="Lançamentos"
        icone="⭐"
        camisas={launches.items.slice(0, HOME_SECTION_LIMIT)}
        loading={launches.loading}
        error={launches.error}
        onRetry={launches.reload}
        emptyMessage="Nenhum lançamento disponível no momento. Volte em breve."
        onCardClick={(camisa) => navigate(`/produto/${camisa.id}`)}
        onVerTodas={() => navigate("/categoria/lancamentos")}
      />

      <ProductSection
        titulo="Camisas Retrô"
        icone="🏆"
        camisas={retros.items.slice(0, HOME_SECTION_LIMIT)}
        loading={retros.loading}
        error={retros.error}
        onRetry={retros.reload}
        emptyMessage="Nenhuma camisa retrô disponível no momento. Volte em breve."
        onCardClick={(camisa) => navigate(`/produto/${camisa.id}`)}
        onVerTodas={() => navigate(`/categoria/${RETRO_SLUG}`)}
      />

      <ProductSection
        titulo="Brasileirão"
        icone="⚽"
        camisas={interleaveTeams(brasileirao.groups).slice(
          0,
          HOME_SECTION_LIMIT
        )}
        loading={brasileirao.loading}
        error={brasileirao.error}
        onRetry={brasileirao.reload}
        emptyMessage="Nenhuma camisa do Brasileirão disponível no momento. Volte em breve."
        onCardClick={(camisa) => navigate(`/produto/${camisa.id}`)}
        onVerTodas={() =>
          navigate(`/futebol/${BRASILEIRAO_PAIS}/${BRASILEIRAO_LIGA}`)
        }
      />
    </div>
  );
}
