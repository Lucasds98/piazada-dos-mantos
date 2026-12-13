import { motion } from "framer-motion";
import { FaShieldAlt, FaTruck, FaStar, FaFutbol } from "react-icons/fa";

import "./AuthHero.css";

import logo from "../../assets/logos/logo.png";
const content = {
  default: {
    title: (
      <>
        <h1>
          A CASA DOS
          <br />
          <span>MANTOS.</span>
        </h1>
      </>
    ),
    description:
      "Camisas tailandesas premium dos maiores clubes e seleções do mundo.",
  },

  login: {
    title: (
      <>
        <h1>
          A CASA DOS
          <br />
          <span>MANTOS.</span>
        </h1>
      </>
    ),
    description: "+300 pedidos enviados",
  },

  register: {
    title: (
      <>
        FAÇA PARTE DA <br />
        <span>PIAZADA.</span>
      </>
    ),
    description:
      "Crie sua conta e acompanhe pedidos, favoritos e novidades em primeira mão.",
  },

  forgot: {
    title: (
      <>
        RECUPERE SUA <br />
        <span>CONTA.</span>
      </>
    ),
    description:
      "Informe seu e-mail e enviaremos um link para redefinir sua senha.",
  },

  reset: {
    title: (
      <>
        CRIE UMA <br />
        <span>NOVA SENHA.</span>
      </>
    ),
    description: "Escolha uma senha forte para proteger sua conta.",
  },
};

export default function AuthHero({ variant = "default" }) {
  const hero = content[variant] || content.default;

  return (
    <div className="auth-hero">
      <motion.div
        className="auth-hero-content"
        initial={{ opacity: 0, x: -40 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{
          duration: 0.8,
          ease: "easeOut",
        }}
      >
        <motion.img
          src={logo}
          alt="Piazada dos Mantos"
          className="auth-logo"
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: 0.15,
            duration: 0.6,
          }}
        />

        <div className="auth-text">
          <h1>{hero.title}</h1>

          <p>{hero.description}</p>
        </div>

        <div className="auth-features">
          <div>
            <FaStar />
            <span>Qualidade Premium</span>
          </div>

          <div>
            <FaTruck />
            <span>Envio para todo o Brasil</span>
          </div>

          <div>
            <FaShieldAlt />
            <span>Compra 100% segura</span>
          </div>

          <div>
            <FaFutbol />
            <span>Os maiores clubes do mundo</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
