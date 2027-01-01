import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import Dashboard from "./pages/Dashboard";
import Produto from "./pages/Produto";
import Categoria from "./pages/Categoria";
import Time from "./pages/Time";
import Liga from "./pages/Liga";
import Marca from "./pages/Marca";
import Busca from "./pages/Busca";
import NotFound from "./pages/NotFound/NotFound";
import Manutencao from "./pages/Manutencao/Manutencao";
import Favoritos from "./pages/Favoritos/Favoritos";
import Carrinho from "./pages/Carrinho/Carrinho";
import Checkout from "./pages/Checkout/Checkout";
import PedidoConfirmado from "./pages/PedidoConfirmado/PedidoConfirmado";
import PedidoDetalhe from "./pages/PedidoDetalhe/PedidoDetalhe";
import Pedidos from "./pages/Pedidos/Pedidos";
import MinhaConta from "./pages/MinhaConta/MinhaConta";

import PublicLayout from "./layouts/PublicLayout";
import AdminLayout from "./layouts/AdminLayout";

import { AuthProvider } from "./contexts/AuthContext";
import { FavoritesProvider } from "./contexts/FavoritesContext";
import { CartProvider } from "./contexts/CartContext";

import Login from "./pages/Login/Login";
import Register from "./pages/Register/Register";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword";
import ResetPassword from "./pages/ResetPassword/ResetPassword";

import GuestRoute from "./components/auth/GuestRoute";
import PrivateRoute from "./components/auth/PrivateRoute";
import AdminRoute from "./components/auth/AdminRoute";

import { MODO_MANUTENCAO } from "./config/maintenance";

// Admin
import AdminDashboard from "./pages/admin/Dashboard";

import Countries from "./pages/admin/Countries";
import Sports from "./pages/admin/Sports";
import Leagues from "./pages/admin/Leagues";
import Teams from "./pages/admin/Teams";
import Brands from "./pages/admin/Brands";
import Categories from "./pages/admin/Categories";

// Products
import Products from "./pages/admin/Products";
import CreateProduct from "./pages/admin/Products/CreateProduct";
import EditProduct from "./pages/admin/Products/EditProduct";

// Orders
import Orders from "./pages/admin/Orders";
import OrderDetail from "./pages/admin/Orders/OrderDetail";

// Stock
import Stock from "./pages/admin/Stock";
import AdminUsers from "./pages/admin/Users";
import AdminUserDetail from "./pages/admin/Users/UserDetail";
import AdminSettings from "./pages/admin/Settings";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {/* Dentro do Router: usa navegação para levar o visitante ao login */}
        <FavoritesProvider>
          <CartProvider>
            <Toaster
              position="top-right"
              reverseOrder={false}
              gutter={12}
              toastOptions={{
                duration: 4000,
                style: {
                  background: "#111827",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,.08)",
                  borderRadius: "16px",
                  padding: "16px",
                  boxShadow: "0 20px 50px rgba(0,0,0,.35)",
                },
                success: {
                  iconTheme: {
                    primary: "#22c55e",
                    secondary: "#fff",
                  },
                },
                error: {
                  iconTheme: {
                    primary: "#ef4444",
                    secondary: "#fff",
                  },
                },
              }}
            />

            <Routes>
              {/* ========================= */}
              {/* Visitantes */}
              {/* ========================= */}

              <Route
                path="/login"
                element={
                  <GuestRoute>
                    <Login />
                  </GuestRoute>
                }
              />

              {/* Cadastro público fora do ar durante a manutenção */}
              {!MODO_MANUTENCAO && (
                <Route
                  path="/register"
                  element={
                    <GuestRoute>
                      <Register />
                    </GuestRoute>
                  }
                />
              )}

              <Route
                path="/forgot-password"
                element={
                  <GuestRoute>
                    <ForgotPassword />
                  </GuestRoute>
                }
              />

              <Route
                path="/reset-password"
                element={
                  <GuestRoute>
                    <ResetPassword />
                  </GuestRoute>
                }
              />

              {/* ========================= */}
              {/* Público */}
              {/* ========================= */}

              {/* Em manutenção, todas as rotas públicas (e as desconhecidas,
                  inclusive /register e /admin/inexistente) mostram a página
                  temporária: ela não renderiza <Outlet />, então nenhuma
                  página da loja é montada nem chama a API. */}
              <Route
                element={MODO_MANUTENCAO ? <Manutencao /> : <PublicLayout />}
              >
                <Route path="/" element={<Dashboard />} />

                <Route path="/produto/:id" element={<Produto />} />

                <Route path="/categoria/:slug" element={<Categoria />} />

                <Route path="/marca/:slug" element={<Marca />} />

                <Route path="/futebol/:pais" element={<Liga />} />

                <Route path="/futebol/:pais/:liga" element={<Liga />} />

                <Route path="/futebol/:pais/:liga/:time" element={<Time />} />

                <Route path="/buscar" element={<Busca />} />

                <Route
                  path="/favoritos"
                  element={
                    <PrivateRoute>
                      <Favoritos />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/carrinho"
                  element={
                    <PrivateRoute>
                      <Carrinho />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/checkout"
                  element={
                    <PrivateRoute>
                      <Checkout />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/pedido-confirmado/:id"
                  element={
                    <PrivateRoute>
                      <PedidoConfirmado />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/pedidos"
                  element={
                    <PrivateRoute>
                      <Pedidos />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/pedidos/:id"
                  element={
                    <PrivateRoute>
                      <PedidoDetalhe />
                    </PrivateRoute>
                  }
                />

                {/* Minha Conta: seção na URL (dados, seguranca, enderecos,
                    pedidos); /perfil é o link antigo do menu */}
                <Route
                  path="/minha-conta/:secao"
                  element={
                    <PrivateRoute>
                      <MinhaConta />
                    </PrivateRoute>
                  }
                />

                <Route
                  path="/minha-conta"
                  element={<Navigate to="/minha-conta/dados" replace />}
                />

                <Route
                  path="/perfil"
                  element={<Navigate to="/minha-conta/dados" replace />}
                />

                {/* Rota desconhecida */}
                <Route path="*" element={<NotFound />} />
              </Route>

              {/* ========================= */}
              {/* Administração (somente ADMIN) */}
              {/* ========================= */}

              <Route
                element={
                  <AdminRoute>
                    <AdminLayout />
                  </AdminRoute>
                }
              >
                <Route path="/admin" element={<AdminDashboard />} />

                <Route path="/admin/countries" element={<Countries />} />

                <Route path="/admin/sports" element={<Sports />} />

                <Route path="/admin/leagues" element={<Leagues />} />

                <Route path="/admin/teams" element={<Teams />} />

                <Route path="/admin/brands" element={<Brands />} />

                <Route path="/admin/categories" element={<Categories />} />

                {/* Os tamanhos são administrados em Configurações */}
                <Route
                  path="/admin/sizes"
                  element={
                    <Navigate to="/admin/settings#grades-de-tamanhos" replace />
                  }
                />

                {/* Produtos */}

                <Route path="/admin/products" element={<Products />} />

                <Route path="/admin/products/new" element={<CreateProduct />} />

                <Route path="/admin/products/:id" element={<EditProduct />} />

                <Route path="/admin/orders" element={<Orders />} />

                <Route path="/admin/orders/:id" element={<OrderDetail />} />

                <Route path="/admin/stock" element={<Stock />} />

                <Route path="/admin/users" element={<AdminUsers />} />

                <Route path="/admin/users/:id" element={<AdminUserDetail />} />

                <Route path="/admin/settings" element={<AdminSettings />} />
              </Route>

              {/* Futuramente */}
              {/*
            /admin/customers
            /admin/banners
            /admin/coupons
            /admin/suppliers
            /admin/seasons
            /admin/competitions
          */}
            </Routes>
          </CartProvider>
        </FavoritesProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
