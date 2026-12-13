import { ArrowLeft, KeyRound, MapPin, Package, UserRound } from "lucide-react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";

import { useAuthContext } from "../../contexts/AuthContext";
import useAccount from "../../hooks/useAccount";

import DadosPessoais from "./components/DadosPessoais";
import MeusEnderecos from "./components/MeusEnderecos";
import MeusPedidos from "./components/MeusPedidos";
import Seguranca from "./components/Seguranca";

import "./MinhaConta.css";

const SECOES = [
  {
    slug: "dados",
    label: "Dados pessoais",
    descricao: "Nome, telefone e CPF",
    Icon: UserRound,
  },
  {
    slug: "seguranca",
    label: "Segurança",
    descricao: "Alterar senha",
    Icon: KeyRound,
  },
  {
    slug: "enderecos",
    label: "Meus endereços",
    descricao: "Entrega e endereço principal",
    Icon: MapPin,
  },
  {
    slug: "pedidos",
    label: "Meus pedidos",
    descricao: "Pedidos e acompanhamento",
    Icon: Package,
  },
];

/**
 * Minha Conta (rota privada): dados pessoais, senha, endereços e pedidos do
 * usuário autenticado. A seção ativa fica na URL (/minha-conta/:secao).
 */
export default function MinhaConta() {
  const { secao } = useParams();
  const { user } = useAuthContext();
  const account = useAccount();

  const atual = SECOES.find((item) => item.slug === secao);

  if (!atual) return <Navigate to="/minha-conta/dados" replace />;

  const nome = account.profile?.nome ?? user?.nome ?? "";

  return (
    <div className="container minha-conta">
      <Link to="/" className="minha-conta-voltar">
        <ArrowLeft size={16} aria-hidden="true" />
        Voltar à loja
      </Link>

      <header className="minha-conta-cabecalho">
        <h1 className="page-title">Minha Conta</h1>
        {nome && (
          <p>
            Olá, <strong>{nome.split(" ")[0]}</strong>. Gerencie seus dados,
            endereços e pedidos.
          </p>
        )}
      </header>

      <div className="minha-conta-layout">
        <nav className="minha-conta-nav" aria-label="Seções da conta">
          <ul>
            {SECOES.map(({ slug, label, descricao, Icon }) => (
              <li key={slug}>
                <NavLink
                  to={`/minha-conta/${slug}`}
                  className={({ isActive }) =>
                    `minha-conta-nav-item ${isActive ? "ativo" : ""}`
                  }
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    <strong>{label}</strong>
                    <small>{descricao}</small>
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <section
          className="minha-conta-conteudo"
          aria-labelledby="minha-conta-titulo"
        >
          <h2 id="minha-conta-titulo" className="minha-conta-titulo">
            {atual.label}
          </h2>

          {atual.slug === "dados" && <DadosPessoais account={account} />}
          {atual.slug === "seguranca" && <Seguranca account={account} />}
          {atual.slug === "enderecos" && <MeusEnderecos />}
          {atual.slug === "pedidos" && <MeusPedidos />}
        </section>
      </div>
    </div>
  );
}
