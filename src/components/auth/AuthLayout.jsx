import "./AuthLayout.css";

import AuthCard from "./AuthCard";

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="auth-layout">
      <div className="auth-overlay" />

      <div className="auth-content">
        <aside className="auth-right">
          <AuthCard title={title} subtitle={subtitle}>
            {children}
          </AuthCard>
        </aside>
      </div>
    </main>
  );
}
