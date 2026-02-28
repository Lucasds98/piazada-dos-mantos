export default function CardCamisa({ camisa, onClick }) {
  return (
    <div className="card" onClick={() => onClick(camisa)}>
      <img src={camisa.imagens[0]} alt={camisa.nome} />
      <h3>{camisa.nome}</h3>
    </div>
  );
}