import {
  FiHome,
  FiGlobe,
  FiFlag,
  FiUsers,
  FiTag,
  FiGrid,
  FiBox,
  FiShoppingCart,
  FiSettings,
  FiActivity,
  FiArchive,
  FiUser,
  FiLayers,
} from "react-icons/fi";

const adminMenu = [
  {
    title: "Principal",
    items: [
      {
        label: "Dashboard",
        icon: FiHome,
        to: "/admin",
        // Ativo só na própria rota: "/admin" é prefixo de todas as outras
        end: true,
      },
    ],
  },

  {
    title: "Cadastros",
    items: [
      {
        label: "Países",
        icon: FiGlobe,
        to: "/admin/countries",
      },
      {
        label: "Esportes",
        icon: FiActivity,
        to: "/admin/sports",
      },
      {
        label: "Ligas",
        icon: FiFlag,
        to: "/admin/leagues",
      },
      {
        label: "Times",
        icon: FiUsers,
        to: "/admin/teams",
      },
      {
        label: "Marcas",
        icon: FiTag,
        to: "/admin/brands",
      },
      {
        label: "Categorias",
        icon: FiGrid,
        to: "/admin/categories",
      },
      {
        label: "Tamanhos",
        icon: FiLayers,
        to: "/admin/sizes",
      },
    ],
  },

  {
    title: "Loja",
    items: [
      {
        label: "Produtos",
        icon: FiBox,
        to: "/admin/products",
      },
      {
        label: "Pedidos",
        icon: FiShoppingCart,
        to: "/admin/orders",
      },
      {
        label: "Estoque",
        icon: FiArchive,
        to: "/admin/stock",
      },
      {
        label: "Usuários",
        icon: FiUser,
        to: "/admin/users",
      },
    ],
  },

  {
    title: "Sistema",
    items: [
      {
        label: "Configurações",
        icon: FiSettings,
        to: "/admin/settings",
      },
    ],
  },
];

export default adminMenu;
