import "./AuthLayout.css";

import StadiumScene from "../StadiumScene/StadiumScene";

import AuthCard from "./AuthCard";

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="auth-layout">
      <StadiumScene />

      <div className="auth-content">
        {/* Decorativo: o título da página é o do cartão */}
        <div className="auth-chamada" aria-hidden="true">
          <p className="auth-chamada-marca">Piazada dos Mantos</p>

          <p className="auth-chamada-titulo">
            <span>Vista sua</span>
            <strong>paixão.</strong>
          </p>

          <div className="auth-chamada-faixas">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="auth-right">
          <AuthCard title={title} subtitle={subtitle}>
            {children}
          </AuthCard>
        </div>
      </div>
    </main>
  );
}
