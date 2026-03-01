export default function CardCamisa({ camisa, onClick }) {
  return (
    <div
      className="card"
      onClick={onClick ? () => onClick(camisa) : undefined}
      style={{ cursor: onClick ? "pointer" : "default" }}
    >
      <img src={camisa.imagens[0]} alt={camisa.nome} draggable={false} />
      <h3>{camisa.nome}</h3>
    </div>
  );
}
