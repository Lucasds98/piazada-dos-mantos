import { Link } from "react-router-dom";
import "./Logo.css";

export default function Logo() {
  return (
    <Link to="/" className="logo">
      <img
        src="/images/logo.png"
        alt="Piazada dos Mantos"
        className="logo-image"
      />
    </Link>
  );
}
