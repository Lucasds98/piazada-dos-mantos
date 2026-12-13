import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import { forgotPassword } from "../../api/auth";

import AuthLayout from "../../components/auth/AuthLayout";

import { Card, Input, Button } from "../../components/Ui";

import "./ForgotPassword.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    if (!email.trim()) {
      toast.error("Informe seu e-mail.");
      return;
    }

    try {
      setLoading(true);

      const response = await forgotPassword(email);

      toast.success(response.message);

      setSuccess(true);
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "Erro ao solicitar recuperação de senha."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={success ? "Confira seu e-mail!" : "Esqueceu sua senha?"}
      subtitle={
        success
          ? "Se existir uma conta com este e-mail, enviamos um link para redefinir sua senha."
          : "Informe seu e-mail para receber um link de recuperação."
      }
    >
      <Card className="forgot-card">
        {success ? (
          <div className="forgot-success">
            <div className="forgot-success-icon">📨</div>

            <Link to="/login">
              <Button fullWidth>Voltar para o login</Button>
            </Link>
          </div>
        ) : (
          <>
            <form className="forgot-form" onSubmit={handleSubmit}>
              <Input
                label="E-mail"
                type="email"
                placeholder="Digite seu e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                fullWidth
              />

              <Button
                type="submit"
                loading={loading}
                disabled={loading}
                fullWidth
                size="lg"
              >
                Enviar link
              </Button>
            </form>

            <div className="forgot-footer">
              <Link to="/login">← Voltar para o login</Link>
            </div>
          </>
        )}
      </Card>
    </AuthLayout>
  );
}
