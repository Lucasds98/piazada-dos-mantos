/**
 * Primeiro ouvinte de "popstate" do app: este módulo é importado no topo do
 * src/index.js, antes de o <BrowserRouter> montar e registrar o dele.
 *
 * Por quê: no Chrome, com o próprio window como alvo, os ouvintes de
 * popstate rodam na ordem de registro (registrar com captura não passa na
 * frente). O roteador, rodando antes, troca de tela e desmonta a página na
 * hora — então só um ouvinte registrado ANTES dele consegue segurar o
 * Voltar/Avançar quando há alterações não salvas.
 *
 * Uma página registra um guarda com setHistoryGuard(fn): fn(event) devolve
 * true para bloquear o evento (o roteador não o recebe). Sem guarda
 * registrado, o evento segue normalmente.
 */
let guarda = null;

export function setHistoryGuard(fn) {
  guarda = fn;

  return () => {
    if (guarda === fn) guarda = null;
  };
}

window.addEventListener("popstate", (event) => {
  if (guarda && guarda(event)) event.stopImmediatePropagation();
});
