import { motion } from "framer-motion";
import logo from "../../assets/logos/logo.png";
import "./AuthCard.css";

export default function AuthCard({ title, subtitle, children }) {
  return (
    <motion.div
      className="auth-card"
      initial={{
        opacity: 0,
        x: 40,
      }}
      animate={{
        opacity: 1,
        x: 0,
      }}
      transition={{
        duration: 0.55,
        ease: "easeOut",
      }}
    >
      <div className="auth-card-header">
        <img src={logo} alt="Piazada dos Mantos" className="auth-card-logo" />

        <h2>{title}</h2>

        {subtitle && <p>{subtitle}</p>}
      </div>

      <div className="auth-card-body">{children}</div>
    </motion.div>
  );
}
