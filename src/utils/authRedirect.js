// Destino depois do login: a página que mandou para o login
// (location.state.from, enviado por PrivateRoute, CartContext e
// FavoritesContext). Só caminhos internos; o resto vai para "/".

const AUTH_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

export function getSafeRedirect(state, fallback = "/") {
  const from = state?.from;

  const path =
    typeof from === "string"
      ? from
      : from && typeof from.pathname === "string"
        ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
        : "";

  // Interno: começa com uma única "/" (bloqueia "//site.com" e "/\site.com")
  if (!/^\/(?![/\\])/.test(path)) return fallback;

  const pathname = path.split(/[?#]/)[0];

  if (AUTH_PAGES.includes(pathname)) return fallback;

  return path;
}
