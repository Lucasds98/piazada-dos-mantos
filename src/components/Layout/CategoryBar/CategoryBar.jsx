import "./CategoryBar.css";

const categories = [
  "Novidades",
  "Promoções",
  "Pronta Entrega",
  "Brasileirão",
  "Premier League",
  "La Liga",
  "Serie A",
  "Bundesliga",
  "NBA",
  "NFL",
  "Retrô",
];

export default function CategoryBar() {
  return (
    <nav className="category-bar">
      {categories.map((category) => (
        <button key={category} className="category-item">
          {category}
        </button>
      ))}
    </nav>
  );
}
