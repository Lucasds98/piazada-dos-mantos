import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { FaCheckCircle, FaTimesCircle } from "react-icons/fa";

import { useAuthContext } from "../../contexts/AuthContext";

import AuthLayout from "../../components/auth/AuthLayout";

import { Card, Input, PasswordInput, Button } from "../../components/Ui";

import { getSafeRedirect } from "../../utils/authRedirect";

import "./Register.css";

function validarSenha(senha) {
  return {
    minLength: senha.length >= 8,
    uppercase: /[A-Z]/.test(senha),
    lowercase: /[a-z]/.test(senha),
    number: /\d/.test(senha),
    special: /[\W_]/.test(senha),
  };
}

function Rule({ ok, children }) {
  return (
    <div className={`password-rule ${ok ? "success" : ""}`}>
      {ok ? <FaCheckCircle /> : <FaTimesCircle />}
      <span>{children}</span>
    </div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();

  const { register } = useAuthContext();

  const [form, setForm] = useState({
    nome: "",
    email: "",
    senha: "",
    confirmarSenha: "",
  });

  const [loading, setLoading] = useState(false);

  const validation = validarSenha(form.senha);

  const score = useMemo(
    () => Object.values(validation).filter(Boolean).length,
    [validation]
  );

  const senhaValida = score === 5;

  const senhasCoincidem =
    form.confirmarSenha.length > 0 && form.senha === form.confirmarSenha;

  const strength = useMemo(() => {
    if (score <= 2)
      return {
        text: "Fraca",
        className: "weak",
      };

    if (score <= 4)
      return {
        text: "Média",
        className: "medium",
      };

    return {
      text: "Forte",
      className: "strong",
    };
  }, [score]);

  function handleChange(e) {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!senhasCoincidem) {
      toast.error("As senhas não coincidem.");
      return;
    }

    if (!senhaValida) {
      toast.error("Sua senha não atende aos requisitos mínimos.");
      return;
    }

    try {
      setLoading(true);

      await register({
        nome: form.nome,
        email: form.email,
        senha: form.senha,
      });

      toast.success("Conta criada com sucesso!");

      // O cadastro já entra na conta: volta para a página de origem
      navigate(getSafeRedirect(location.state), { replace: true });
    } catch (err) {
      toast.error(
        err?.response?.data?.message ?? "Não foi possível criar sua conta."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      heroVariant="register"
      title="Criar conta"
      subtitle="Preencha seus dados para começar sua coleção."
    >
      <Card className="register-card">
        <form className="register-form" onSubmit={handleSubmit}>
          <Input
            label="Nome completo"
            name="nome"
            value={form.nome}
            onChange={handleChange}
            required
            fullWidth
          />

          <Input
            label="E-mail"
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            required
            fullWidth
          />

          <PasswordInput
            label="Senha"
            name="senha"
            value={form.senha}
            onChange={handleChange}
            required
            fullWidth
          />

          <div className="password-strength">
            <div className="strength-track">
              <div
                className={`strength-bar ${strength.className}`}
                style={{
                  width: `${score * 20}%`,
                }}
              />
            </div>

            <span className={strength.className}>{strength.text}</span>
          </div>

          {form.senha.length > 0 && (
            <div className="password-rules">
              <Rule ok={validation.minLength}>Mínimo de 8 caracteres</Rule>

              <Rule ok={validation.uppercase}>Uma letra maiúscula</Rule>

              <Rule ok={validation.lowercase}>Uma letra minúscula</Rule>

              <Rule ok={validation.number}>Um número</Rule>

              <Rule ok={validation.special}>Um caractere especial</Rule>
            </div>
          )}

          {form.senha.length > 0 && (
            <PasswordInput
              label="Confirmar senha"
              name="confirmarSenha"
              value={form.confirmarSenha}
              onChange={handleChange}
              required
              fullWidth
            />
          )}

          {form.confirmarSenha.length > 0 && (
            <div
              className={`password-match ${
                senhasCoincidem ? "success" : "error"
              }`}
            >
              {senhasCoincidem ? (
                <>
                  <FaCheckCircle />
                  <span>As senhas coincidem</span>
                </>
              ) : (
                <>
                  <FaTimesCircle />
                  <span>As senhas são diferentes</span>
                </>
              )}
            </div>
          )}

          <Button
            type="submit"
            loading={loading}
            disabled={loading || !senhaValida || !senhasCoincidem}
            fullWidth
            size="lg"
          >
            Criar conta
          </Button>
        </form>

        <div className="register-footer">
          <span>Já possui uma conta?</span>

          {/* Leva a origem adiante (voltar à página certa após entrar) */}
          <Link to="/login" state={location.state}>
            Entrar agora
          </Link>
        </div>
      </Card>
    </AuthLayout>
  );
}
