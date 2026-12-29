import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import "./Login.css";

import useAuth from "../../hooks/useAuth";
import { getSafeRedirect } from "../../utils/authRedirect";
import getLoginErrorMessage from "../../utils/loginError";
import { DESTINO_APOS_LOGIN, MODO_MANUTENCAO } from "../../config/maintenance";

import AuthLayout from "../../components/auth/AuthLayout";

import {
  Card,
  Input,
  PasswordInput,
  Checkbox,
  Button,
} from "../../components/Ui";

// Depois disto, avisa que o servidor ainda está respondendo
const AVISO_DEMORA_MS = 8000;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const { login } = useAuth();

  const [form, setForm] = useState({
    email: "",
    senha: "",
  });

  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demorando, setDemorando] = useState(false);

  useEffect(() => {
    if (!loading) return undefined;

    const timer = setTimeout(() => setDemorando(true), AVISO_DEMORA_MS);

    return () => {
      clearTimeout(timer);
      setDemorando(false);
    };
  }, [loading]);

  useEffect(() => {
    const rememberedEmail = localStorage.getItem("rememberEmail");

    if (rememberedEmail) {
      setForm((prev) => ({
        ...prev,
        email: rememberedEmail,
      }));

      setRememberMe(true);
    }
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!form.email.trim()) {
      toast.error("Informe seu e-mail.");
      return;
    }

    if (!form.senha.trim()) {
      toast.error("Informe sua senha.");
      return;
    }

    try {
      setLoading(true);

      await login(form.email, form.senha);

      if (rememberMe) {
        localStorage.setItem("rememberEmail", form.email);
      } else {
        localStorage.removeItem("rememberEmail");
      }

      toast.success("Login realizado com sucesso!");

      // Volta para a página que pediu o login (ou para o destino padrão)
      navigate(getSafeRedirect(location.state, DESTINO_APOS_LOGIN), {
        replace: true,
      });
    } catch (err) {
      toast.error(getLoginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      heroVariant="login"
      title="Bem-vindo de volta!"
      subtitle="Entre na sua conta para acessar seus pedidos, favoritos e muito mais."
    >
      <Card className="login-card">
        <form className="login-form" onSubmit={handleSubmit} autoComplete="on">
          <Input
            label="E-mail"
            name="email"
            type="email"
            placeholder="Digite seu e-mail"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            required
            fullWidth
            autoFocus
          />

          <PasswordInput
            label="Senha"
            name="senha"
            placeholder="Digite sua senha"
            value={form.senha}
            onChange={handleChange}
            autoComplete="current-password"
            required
            fullWidth
          />

          <div className="login-options">
            <Checkbox
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              label="Lembrar meu e-mail"
            />

            <Link to="/forgot-password" className="login-forgot-password">
              Esqueceu sua senha?
            </Link>
          </div>

          <Button
            type="submit"
            loading={loading}
            disabled={loading}
            fullWidth
            size="lg"
          >
            Entrar
          </Button>

          {demorando && (
            <p className="login-demora" role="status">
              O servidor está demorando para responder. Isso pode levar até um
              minuto; aguarde.
            </p>
          )}
        </form>

        {/* Cadastro público fora do ar durante a manutenção */}
        {!MODO_MANUTENCAO && (
          <div className="login-footer">
            <span>Ainda não possui uma conta?</span>

            {/* Leva a origem adiante (voltar à página certa após o cadastro) */}
            <Link to="/register" state={location.state}>
              Criar conta
            </Link>
          </div>
        )}
      </Card>
    </AuthLayout>
  );
}
