import { useSearchParams, Link } from "react-router-dom";
import camisas from "../data/camisas";
import CardCamisa from "../components/CardCamisa/CardCamisa";

export default function Busca() {
  const [params] = useSearchParams();
  const termo = params.get("q") || "";

  const resultados = camisas.filter((c) =>
    c.nome.toLowerCase().includes(termo.toLowerCase())
  );

  return (
    <div className="container">
      <h1 className="page-title">
        Resultado da busca: "{termo}"
      </h1>

      {resultados.length === 0 ? (
        <p style={{ color: "#9ca3af" }}>
          Nenhuma camisa encontrada.
        </p>
      ) : (
        <div className="grid">
          {resultados.map((camisa) => (
            <CardCamisa key={camisa.id} camisa={camisa} />
          ))}
        </div>
      )}
    </div>
  );
}