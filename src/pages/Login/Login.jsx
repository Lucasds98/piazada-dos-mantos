import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FiAlertTriangle } from "react-icons/fi";

import "./Login.css";

import useAuth from "../../hooks/useAuth";
import { getSafeRedirect } from "../../utils/authRedirect";
import getLoginErrorMessage from "../../utils/loginError";
import { DESTINO_APOS_LOGIN, MODO_MANUTENCAO } from "../../config/maintenance";

import AuthLayout from "../../components/auth/AuthLayout";
import SoccerBall from "../../components/StadiumScene/SoccerBall";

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

  // { email, senha }: mensagem de cada campo; { geral }: erro do envio
  const [errors, setErrors] = useState({});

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

    setErrors({});
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const { email, senha } = e.currentTarget.elements;
    const invalid = {};

    if (!form.email.trim()) {
      invalid.email = "Informe seu e-mail.";
    } else if (email.validity.typeMismatch) {
      invalid.email = "Confira o e-mail: ele deve ter o formato nome@site.com.";
    }

    if (!form.senha.trim()) invalid.senha = "Informe sua senha.";

    setErrors(invalid);

    if (invalid.email || invalid.senha) {
      (invalid.email ? email : senha).focus();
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
      setErrors({ geral: getLoginErrorMessage(err) });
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
        {/* noValidate: os avisos aparecem junto de cada campo */}
        <form
          className="login-form"
          onSubmit={handleSubmit}
          autoComplete="on"
          noValidate
        >
          <Input
            id="login-email"
            label="E-mail"
            name="email"
            type="email"
            placeholder="Digite seu e-mail"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            error={errors.email}
            aria-invalid={Boolean(errors.email)}
            required
            fullWidth
            autoFocus
          />

          <PasswordInput
            id="login-senha"
            label="Senha"
            name="senha"
            placeholder="Digite sua senha"
            value={form.senha}
            onChange={handleChange}
            autoComplete="current-password"
            error={Boolean(errors.senha)}
            helperText={errors.senha}
            aria-invalid={Boolean(errors.senha)}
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

          {errors.geral && (
            <p className="login-erro" role="alert">
              <FiAlertTriangle aria-hidden="true" />
              <span>{errors.geral}</span>
            </p>
          )}

          <Button
            type="submit"
            className="login-entrar"
            disabled={loading}
            aria-busy={loading}
            fullWidth
            size="lg"
          >
            {loading ? (
              <span className="login-enviando">
                <SoccerBall className="login-bola" />
                Entrando...
              </span>
            ) : (
              "Entrar"
            )}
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
