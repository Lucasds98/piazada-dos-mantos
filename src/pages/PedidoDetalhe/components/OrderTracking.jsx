import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardCheck,
  ClipboardList,
  Copy,
  CopyCheck,
  MapPin,
  Package,
  PackageCheck,
  Plane,
  Shirt,
  ShoppingBag,
  Truck,
} from "lucide-react";

import { formatOrderDate, formatOrderDateTime } from "../../../utils/order";

import "./OrderTracking.css";

// Ícone do destaque por etapa (só apresentação; textos e sequência vêm do backend)
const ICONS = {
  COMPRA_CONFIRMADA: ShoppingBag,
  VALIDACAO_FORNECEDOR: ClipboardList,
  VALIDACAO_FORNECEDOR_CONFIRMADA: ClipboardCheck,
  EM_PRODUCAO: Shirt,
  DESPACHADO: Package,
  CHEGOU_BRASIL: Plane,
  EM_CURITIBA: MapPin,
  SAIU_PARA_ENTREGA: Truck,
  ENTREGUE: PackageCheck,
};

const ESTADO_TEXTO = {
  concluida: "Etapa concluída",
  atual: "Etapa atual",
  futura: "Próxima etapa",
};

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Acompanhamento Piazada: código, destaque da etapa atual, timeline (já
 * resolvida pelo backend) e rastreio da transportadora, quando existir.
 */
export default function OrderTracking({
  acompanhamento,
  transportadora,
  codigoRastreio,
  previsaoEntrega,
}) {
  // Entrada animada só na montagem e só sem preferência por menos movimento
  const [animar] = useState(() => !prefersReducedMotion());
  const [copia, setCopia] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const codigo = acompanhamento?.codigo ?? null;
  const atual = acompanhamento?.atual ?? null;
  const etapas = acompanhamento?.etapas ?? [];
  const temTransportadora = transportadora || codigoRastreio || previsaoEntrega;

  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopia("ok");
    } catch {
      setCopia("erro");
    }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopia(null), 2500);
  }

  const IconeAtual = (atual && ICONS[atual.evento]) || Package;

  return (
    <section
      className="order-tracking"
      aria-labelledby="order-tracking-titulo"
      data-motion={animar ? "animated" : "reduced"}
    >
      <h2 id="order-tracking-titulo" className="order-tracking-titulo">
        Acompanhamento
      </h2>

      <div className="order-tracking-grid">
        {codigo && (
          <div className="order-tracking-codigo">
            <div className="order-tracking-codigo-texto">
              <span>Código de acompanhamento</span>
              <strong data-testid="order-tracking-codigo">{codigo}</strong>
            </div>

            <button
              type="button"
              className={`order-tracking-copiar${
                copia === "ok" ? " is-copiado" : ""
              }`}
              onClick={copiarCodigo}
              aria-label={`Copiar código de acompanhamento ${codigo}`}
            >
              {copia === "ok" ? (
                <CopyCheck size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copia === "ok" ? "Copiado" : "Copiar"}
            </button>

            <span className="order-tracking-feedback" role="status">
              {copia === "ok" && "Código copiado"}
              {copia === "erro" &&
                "Não foi possível copiar. Selecione o código e copie manualmente."}
            </span>
          </div>
        )}

        {atual ? (
          <div
            className="order-tracking-destaque"
            data-testid="order-tracking-destaque"
          >
            <span className="order-tracking-destaque-icone" aria-hidden="true">
              <IconeAtual size={26} />
            </span>

            <div className="order-tracking-destaque-texto">
              <p className="order-tracking-frase">{atual.frase}</p>

              {atual.createdAt && (
                <p className="order-tracking-atualizado">
                  Atualizado em {formatOrderDateTime(atual.createdAt)}
                </p>
              )}

              {atual.observacao && (
                <blockquote className="order-tracking-observacao">
                  “{atual.observacao}”
                </blockquote>
              )}
            </div>
          </div>
        ) : (
          <p className="order-tracking-vazio">
            O acompanhamento deste pedido ainda não está disponível.
          </p>
        )}

        {atual && etapas.length > 0 && (
          <ol
            className="order-tracking-timeline"
            aria-label="Etapas do acompanhamento"
          >
            {etapas.map((etapa, index) => (
              <li
                key={etapa.evento}
                className={`order-tracking-etapa order-tracking-etapa--${etapa.estado}`}
                style={{ "--i": index }}
                aria-current={etapa.estado === "atual" ? "step" : undefined}
              >
                <span className="order-tracking-marcador" aria-hidden="true">
                  {etapa.estado === "concluida" && (
                    <Check size={15} strokeWidth={3} />
                  )}
                </span>

                <div className="order-tracking-etapa-conteudo">
                  <span className="order-tracking-sr">
                    {ESTADO_TEXTO[etapa.estado] ?? etapa.estado}:{" "}
                  </span>

                  <span className="order-tracking-rotulo">{etapa.rotulo}</span>

                  {etapa.estado === "atual" && (
                    <span className="order-tracking-tag" aria-hidden="true">
                      Etapa atual
                    </span>
                  )}

                  {etapa.createdAt && (
                    <time
                      className="order-tracking-data"
                      dateTime={etapa.createdAt}
                    >
                      {formatOrderDateTime(etapa.createdAt)}
                    </time>
                  )}

                  {/* Só na visão do ADMIN (o cliente não recebe o campo) */}
                  {"registradoPor" in etapa && etapa.estado !== "futura" && (
                    <span className="order-tracking-responsavel">
                      {etapa.registradoPor
                        ? `por ${etapa.registradoPor}`
                        : "Registro automático"}
                    </span>
                  )}

                  {etapa.observacao && (
                    <p className="order-tracking-etapa-observacao">
                      {etapa.observacao}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}

        {temTransportadora && (
          <div
            className="order-tracking-transportadora"
            aria-labelledby="order-tracking-transportadora-titulo"
            role="group"
          >
            <h3 id="order-tracking-transportadora-titulo">
              Rastreio da transportadora
            </h3>

            <dl>
              {transportadora && (
                <div>
                  <dt>Transportadora</dt>
                  <dd>{transportadora}</dd>
                </div>
              )}

              {codigoRastreio && (
                <div>
                  <dt>Código de rastreio</dt>
                  <dd>{codigoRastreio}</dd>
                </div>
              )}

              {previsaoEntrega && (
                <div>
                  <dt>Previsão de entrega</dt>
                  <dd>{formatOrderDate(previsaoEntrega)}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </div>
    </section>
  );
}
