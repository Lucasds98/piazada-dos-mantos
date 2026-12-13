import "./Price.css";

export default function Price({
  price,
  oldPrice,
  installment,
  currency = "R$",
  className = "",
}) {
  const format = (value) =>
    Number(value).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className={`mantos-price ${className}`}>
      {oldPrice && (
        <span className="mantos-price-old">
          {currency} {format(oldPrice)}
        </span>
      )}

      <span className="mantos-price-current">
        {currency} {format(price)}
      </span>

      {installment && (
        <span className="mantos-price-installment">ou {installment}</span>
      )}
    </div>
  );
}
