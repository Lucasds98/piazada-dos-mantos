import AddressManager from "../../../components/Address/AddressManager";

/**
 * Endereços do usuário: o mesmo AddressManager do checkout, em modo
 * gestão (sem seleção) — listar, cadastrar, editar, excluir e principal.
 */
export default function MeusEnderecos() {
  return (
    <div className="minha-conta-enderecos">
      <p className="minha-conta-nota">
        O endereço principal é sugerido automaticamente na finalização da
        compra.
      </p>

      <AddressManager />
    </div>
  );
}
