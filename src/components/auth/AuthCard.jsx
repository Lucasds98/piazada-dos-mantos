import logo from "../../assets/logos/logo-192.webp";

import "./AuthCard.css";

export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="auth-card">
      <div className="auth-card-header">
        <img
          src={logo}
          alt="Piazada dos Mantos"
          className="auth-card-logo"
          width="64"
          height="64"
        />

        <h1>{title}</h1>

        {subtitle && <p>{subtitle}</p>}
      </div>

      <div className="auth-card-body">{children}</div>
    </div>
  );
}
