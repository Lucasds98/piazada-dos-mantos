import { formatAddress } from "../../mappers/address.mapper";

import "./AddressList.css";

/**
 * Lista de endereços (na ordem do backend: principal primeiro).
 * Com `onSelect`, cada endereço vira uma opção de rádio (seleção para o
 * checkout). As ações (editar, principal, excluir) são opcionais.
 */
export default function AddressList({
  addresses,
  selectedAddressId = null,
  onSelect,
  onEdit,
  onSetPrincipal,
  onDelete,
  confirmDeleteId = null,
  onAskDelete,
  onCancelDelete,
  busyId = null,
}) {
  const selectable = typeof onSelect === "function";

  return (
    <ul
      className="address-list"
      role={selectable ? "radiogroup" : undefined}
      aria-label={selectable ? "Endereço de entrega" : "Endereços"}
    >
      {addresses.map((address) => {
        const linhas = formatAddress(address);
        const busy = busyId === address.id;
        const selected = selectable && selectedAddressId === address.id;
        const titulo = address.apelido || address.destinatario;

        const content = (
          <div className="address-card-content">
            <div className="address-card-title">
              <strong>{titulo}</strong>

              {address.principal && (
                <span className="address-card-badge">Principal</span>
              )}
            </div>

            {address.apelido && (
              <span className="address-card-line">{address.destinatario}</span>
            )}

            <span className="address-card-line">{linhas.rua}</span>
            <span className="address-card-line">{linhas.bairroCidade}</span>
            <span className="address-card-line">CEP {linhas.cep}</span>

            {linhas.telefone && (
              <span className="address-card-line">Tel. {linhas.telefone}</span>
            )}
          </div>
        );

        return (
          <li
            key={address.id}
            className={`address-card ${selected ? "is-selected" : ""} ${
              busy ? "is-busy" : ""
            }`}
          >
            {selectable ? (
              <label className="address-card-main">
                <input
                  type="radio"
                  name="address-select"
                  value={address.id}
                  checked={selected}
                  onChange={() => onSelect(address)}
                />

                {content}
              </label>
            ) : (
              <div className="address-card-main">{content}</div>
            )}

            {(onEdit || onSetPrincipal || onDelete) && (
              <div className="address-card-actions">
                {confirmDeleteId === address.id ? (
                  <div
                    className="address-card-confirm"
                    role="group"
                    aria-label={`Confirmar exclusão de ${titulo}`}
                  >
                    <span>Excluir este endereço?</span>

                    <button
                      type="button"
                      className="address-action address-action--danger"
                      disabled={busy}
                      onClick={() => onDelete(address)}
                    >
                      Sim, excluir
                    </button>

                    <button
                      type="button"
                      className="address-action"
                      disabled={busy}
                      onClick={onCancelDelete}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <>
                    {onEdit && (
                      <button
                        type="button"
                        className="address-action"
                        disabled={busy}
                        onClick={() => onEdit(address)}
                        aria-label={`Editar ${titulo}`}
                      >
                        Editar
                      </button>
                    )}

                    {onSetPrincipal && !address.principal && (
                      <button
                        type="button"
                        className="address-action"
                        disabled={busy}
                        onClick={() => onSetPrincipal(address)}
                        aria-label={`Tornar ${titulo} o endereço principal`}
                      >
                        Tornar principal
                      </button>
                    )}

                    {onDelete && (
                      <button
                        type="button"
                        className="address-action address-action--danger"
                        disabled={busy}
                        onClick={() => onAskDelete?.(address)}
                        aria-label={`Excluir ${titulo}`}
                      >
                        Excluir
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
