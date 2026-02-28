import { useParams } from "react-router-dom";
import camisas from "../data/camisas"; 
import CardCamisa from "../components/CardCamisa/CardCamisa";

export default function Categoria() {
  const { grupo, categoria } = useParams();

  const filtradas = camisas.filter(
    (c) => c.grupo === grupo && c.categoria === categoria
  );

  return (
    <div className="grid">
      {filtradas.map((camisa) => (
        <CardCamisa key={camisa.id} camisa={camisa} />
      ))}
    </div>
  );
}

