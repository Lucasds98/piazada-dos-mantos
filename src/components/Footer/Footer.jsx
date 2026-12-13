import { AtSign, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";

import "./Footer.css";

// Classes próprias ("site-footer-*") para não herdar as regras globais
// legadas de ".footer" em styles.css
const INSTAGRAM_USER = "piazadadosmantos";
const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_USER}/`;
const WHATSAPP_URL = "https://wa.me/5541999716047";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="site-footer-content">
        <Link to="/" className="site-footer-brand">
          <img src="/images/logo.png" alt="" />

          <div className="site-footer-brand-text">
            <strong>Piazada dos Mantos</strong>
            <span>Seu catálogo de camisas de futebol.</span>
          </div>
        </Link>

        <div className="site-footer-contact">
          <h2 className="site-footer-title">Contato</h2>

          <ul className="site-footer-links">
            <li>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Instagram @${INSTAGRAM_USER} (abre em nova aba)`}
              >
                <AtSign size={18} aria-hidden="true" />
                <span>@{INSTAGRAM_USER}</span>
              </a>
            </li>

            <li>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp (abre em nova aba)"
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </li>
          </ul>
        </div>
      </div>

      <p className="site-footer-copy">© {year} Piazada dos Mantos</p>
    </footer>
  );
}
