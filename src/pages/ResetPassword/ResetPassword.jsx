import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";

import { resetPassword } from "../../api/auth";

import AuthLayout from "../../components/auth/AuthLayout";

import { Card, Button, PasswordInput } from "../../components/Ui";

import PasswordStrength from "../../components/auth/PasswordStrength";

import "./ResetPassword.css";

export default function ResetPassword() {
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    if (!token) {
      toast.error("Token inválido.");
      return;
    }

    const strongPassword =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-\\[\]/+=~`]).{8,}$/;

    if (!strongPassword.test(password)) {
      toast.error(
        "A senha deve possuir no mínimo 8 caracteres, uma letra maiúscula, uma minúscula, um número e um caractere especial."
      );
      return;
    }

    if (password !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }

    try {
      setLoading(true);

      const response = await resetPassword(token, password);

      toast.success(response.message);

      setTimeout(() => {
        navigate("/login");
      }, 1800);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao redefinir a senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      heroVariant="forgot"
      title="Nova senha"
      subtitle="Digite sua nova senha para acessar sua conta novamente."
    >
      <Card className="reset-card">
        <form className="reset-form" onSubmit={handleSubmit}>
          <PasswordInput
            label="Nova senha"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Digite sua nova senha"
            autoComplete="new-password"
            required
            fullWidth
          />

          {password.length > 0 && (
            <>
              <PasswordStrength password={password} />

              <PasswordInput
                label="Confirmar senha"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirme sua nova senha"
                autoComplete="new-password"
                required
                fullWidth
              />
            </>
          )}

          <Button
            type="submit"
            loading={loading}
            disabled={
              loading || password.length === 0 || confirmPassword.length === 0
            }
            fullWidth
            size="lg"
          >
            Alterar senha
          </Button>
        </form>

        <div className="reset-footer">
          <Link to="/login">← Voltar para o login</Link>
        </div>
      </Card>
    </AuthLayout>
  );
}
