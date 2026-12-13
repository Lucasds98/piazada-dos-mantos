import { Link } from "react-router-dom";
import "./HeaderLogo.css";

export default function HeaderLogo({ onClick }) {
  return (
    <Link to="/" className="brand" onClick={onClick}>
      <img src="/images/logo.png" alt="Piazada dos Mantos" />

      <div className="brand-text">
        <strong>Piazada dos Mantos</strong>

        <span>Camisas Premium</span>
      </div>
    </Link>
  );
}
