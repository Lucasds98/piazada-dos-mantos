import dashCamisas from "./dashCamisas";

const homeSections = [
  {
    id: "mais-vendidas",
    titulo: "🔥 Mais Vendidas",
    camisas: dashCamisas.slice(0, 8),
  },
  {
    id: "lancamentos",
    titulo: "⭐ Lançamentos",
    camisas: dashCamisas
      .filter((camisa) => camisa.categoria === "novidade-copa")
      .slice(0, 8),
  },
  {
    id: "retros",
    titulo: "🏆 Retrôs",
    camisas: dashCamisas
      .filter((camisa) => camisa.categoria === "retro")
      .slice(0, 8),
  },
  {
    id: "brasileirao",
    titulo: "🇧🇷 Brasileirão",
    camisas: dashCamisas.slice(8, 16),
  },
  {
    id: "europeias",
    titulo: "🌍 Europeias",
    camisas: dashCamisas.slice(16, 24),
  },
  {
    id: "promocoes",
    titulo: "💰 Promoções",
    camisas: dashCamisas.slice(24, 32),
  },
];

export default homeSections;
