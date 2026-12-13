import { FiHome, FiMessageCircle } from "react-icons/fi";

// Mesmo número usado no Footer e no ProductModal
const WHATSAPP_URL = "https://wa.me/5541999716047";

// Atalhos fixos da loja, usados pelo Sidebar (desktop) e pelo HeaderMobile.
// A árvore Esporte → País → Liga → Time vem da API (useNavigation) e entra
// entre "primary" e "secondary". Itens com "href" são links externos.
//
// Novidades, Pronta Entrega, Basquete e Acessórios saíram do menu: ainda não
// existe página que os liste (Basquete aparece sozinho na árvore quando o
// esporte for cadastrado).
const publicMenu = {
  primary: [{ id: "inicio", label: "Início", icon: FiHome, path: "/" }],

  secondary: [
    {
      id: "whatsapp",
      label: "WhatsApp",
      icon: FiMessageCircle,
      href: WHATSAPP_URL,
    },
  ],
};

export default publicMenu;
