import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { Button, EmptyState, Skeleton } from "../../components/Ui";
import AddressManager from "../../components/Address/AddressManager";
import ShippingContact from "../../components/ShippingContact/ShippingContact";

import useCart from "../../hooks/useCart";
import useCreateOrder from "../../hooks/useCreateOrder";
import useShippingQuote from "../../hooks/useShippingQuote";
import { formatAddress } from "../../mappers/address.mapper";
import {
  formatMoney,
  getCartItemImage,
  getCartItemNotice,
  getCartItemWarning,
  getPersonalizationLabel,
  getVariantLabel,
  handleCartImageError,
} from "../../utils/cartItem";
import { saleModeLabel } from "../../utils/saleMode";
import {
  ONLINE_PAYMENT_METHODS,
  PAYMENT_DEADLINE_HINTS,
  getPaymentMethodLabel,
} from "../../utils/order";

import "./Checkout.css";

// Prazo de entrega da modalidade cotada. Sem prazo configurado no backend
// (prazoDiasUteis null), não estima: informa que será confirmado.
function getPrazoEntregaLabel(modalidade) {
  const dias = modalidade?.prazoDiasUteis;

  if (Number.isInteger(dias) && dias > 0) {
    return `Prazo de entrega: até ${dias} ${dias === 1 ? "dia útil" : "dias úteis"}`;
  }

  return "Prazo de entrega: a confirmar pela loja";
}

/**
 * Checkout: carrinho (CartContext), endereço de entrega (AddressManager em
 * modo seleção), cotação de frete do backend para o CEP do endereço, forma de
 * pagamento, revisão e criação do pedido (POST /orders). Valores e estoque
 * são sempre do backend; o frontend envia só endereço e forma de pagamento.
 */
export default function Checkout() {
  const navigate = useNavigate();

  const {
    cart,
    items,
    subtotal,
    quantidadeTotal,
    loading,
    error,
    refreshCart,
  } = useCart();

  // Produtos pelo preço atual calculado no backend (o valor gravado no
  // carrinho fica de reserva quando algum item não pôde ser recalculado)
  const subtotalProdutos = cart.subtotalAtual ?? subtotal;

  const [selectedAddress, setSelectedAddress] = useState(null);
  const [metodoPagamento, setMetodoPagamento] = useState(null);
  // 409 TOTAL_ALTERADO: novos valores aguardando a confirmação do cliente
  const [confirmacao, setConfirmacao] = useState(null);

  // 409 MODO_ALTERADO: itens cujo estoque acabou e que podem seguir sob
  // encomenda; `aceitas` = conversões confirmadas pelo cliente
  const [conversao, setConversao] = useState(null);
  // Muda para recarregar os endereços (ex.: endereço removido em outra aba)
  const [addressesKey, setAddressesKey] = useState(0);

  const pedido = useCreateOrder();

  // Cotação do backend até o endereço selecionado (invalida sozinha quando o
  // carrinho ou o endereço mudam). semValor: a combinar ou outra cidade
  const frete = useShippingQuote(items, { endereco: selectedAddress });
  const { cotacao, semValor, setCep } = frete;

  const enderecoId = selectedAddress?.id ?? null;
  const enderecoCep = selectedAddress?.cep ?? "";

  // Outro endereço ou CEP editado: descarta a cotação e exige nova
  useEffect(() => {
    setCep(enderecoCep);
  }, [enderecoId, enderecoCep, setCep]);

  // Estável: o AddressManager usa onSelect em efeito
  const handleSelectAddress = useCallback((address) => {
    setSelectedAddress(address);
  }, []);

  if (loading && !items.length) {
    return (
      <div className="container checkout-pagina">
        <h1 className="page-title">Finalizar compra</h1>

        <div className="checkout-layout">
          <Skeleton variant="rect" height={320} radius={14} />
          <Skeleton variant="rect" height={260} radius={14} />
        </div>
      </div>
    );
  }

  if (error && !items.length) {
    return (
      <div className="container checkout-pagina">
        <h1 className="page-title">Finalizar compra</h1>

        <EmptyState
          title="Não foi possível carregar seu carrinho."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={refreshCart}>Tentar novamente</Button>}
        />
      </div>
    );
  }

  // Sem resposta da criação e carrinho esvaziado: os itens saem do carrinho
  // na transação do pedido, o que indica que ele foi registrado
  if (!items.length && pedido.error && pedido.error.status === null) {
    return (
      <div className="container checkout-pagina">
        <h1 className="page-title">Finalizar compra</h1>

        <EmptyState
          title="Não recebemos a confirmação do pedido."
          description="Os itens já saíram do seu carrinho, o que indica que o pedido foi registrado. Não é preciso refazer a compra."
          action={
            <Button onClick={() => navigate("/")}>Continuar comprando</Button>
          }
        />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="container checkout-pagina">
        <h1 className="page-title">Finalizar compra</h1>

        <EmptyState
          title="Seu carrinho está vazio."
          description="Adicione produtos ao carrinho para finalizar a compra."
          action={
            <Button onClick={() => navigate("/carrinho")}>
              Voltar ao carrinho
            </Button>
          }
        />
      </div>
    );
  }

  const itensComProblema = items.filter((item) =>
    getCartItemWarning(item, items)
  );
  const temEncomenda = items.some((item) => item.modoVenda === "SOB_ENCOMENDA");
  const endereco = selectedAddress ? formatAddress(selectedAddress) : null;

  // Pré-condições da finalização (a cotação já é inválida se o endereço,
  // o CEP ou o carrinho mudaram)
  const bloqueios = [
    itensComProblema.length > 0 && "Revise os itens indisponíveis no carrinho.",
    !selectedAddress && "Selecione um endereço de entrega.",
    selectedAddress &&
      !cotacao &&
      (semValor
        ? "Endereço sem frete calculado: veja a etapa 2 ou escolha outro."
        : "Calcule o frete para o endereço escolhido."),
    !metodoPagamento && "Escolha a forma de pagamento.",
  ].filter(Boolean);

  // Recusa por frete: depois de recotar, o motivo aparece só na etapa 2. Fica
  // aqui apenas se a nova cotação voltar com valor, sem outro aviso na tela
  const erroFreteNaEtapa2 =
    pedido.error?.code === "FRETE_NAO_CALCULADO" && (!cotacao || frete.loading);

  const pronto =
    !bloqueios.length && !loading && !frete.loading && !pedido.submitting;

  // A confirmação pendente só vale para a cotação em que foi recebida: trocar
  // endereço, alterar o carrinho ou recotar gera outra cotação e a descarta
  const novoTotal =
    confirmacao && cotacao && confirmacao.cotacao === cotacao
      ? confirmacao
      : null;

  // Valores exibidos: os novos (aguardando confirmação) ou os da cotação
  const valores = novoTotal ? novoTotal.valores : cotacao;

  // Mesma regra: a conversão vale só para a cotação em que foi recebida
  const conversaoAtual =
    conversao && cotacao && conversao.cotacao === cotacao ? conversao : null;
  const conversaoPendente = conversaoAtual && !conversaoAtual.aceitas;

  // totalEsperado = total que o cliente está vendo (trava, não cálculo)
  async function enviarPedido(totalEsperado, conversoesConfirmadas) {
    if (!pronto) return;

    const cotacaoRevisada = cotacao;
    const conversoes =
      conversoesConfirmadas ?? conversaoAtual?.aceitas ?? undefined;

    const result = await pedido.submit({
      enderecoId: selectedAddress.id,
      metodoPagamento,
      totalEsperado,
      conversoesConfirmadas: conversoes,
    });

    if (!result) return;

    if (result.error?.code === "FRETE_NAO_CALCULADO") {
      // O frete deixou de ter valor depois da cotação: recota para mostrar o
      // motivo e o contato da loja
      frete.calcular();
      return;
    }

    if (result.error?.code === "MODO_ALTERADO") {
      // Nada foi criado (nem convertido): mostra o que muda e pede confirmação
      refreshCart();
      setConversao({
        cotacao: cotacaoRevisada,
        itens: result.error.itens,
        mensagem: result.error.mensagem,
        totalEsperado,
        aceitas: null,
      });
      return;
    }

    if (result.error?.code === "TOTAL_ALTERADO") {
      // Nada foi criado: mostra os novos valores e pede nova confirmação.
      // Recarrega o carrinho: se os itens mudaram (outra aba), a cotação é
      // invalidada e a confirmação pendente é descartada
      refreshCart();
      setConfirmacao({
        cotacao: cotacaoRevisada,
        totalAnterior: totalEsperado,
        valores: result.error.valores,
        mensagem: result.error.mensagem,
      });
      // Conversões já aceitas continuam valendo na confirmação do novo total
      if (conversoes) {
        setConversao((atual) =>
          atual ? { ...atual, cotacao: cotacaoRevisada } : atual
        );
      }
      return;
    }

    if (result.order) {
      toast.success("Pedido criado! Abrindo o pagamento…", {
        id: "order-created",
      });

      // replace: voltar não reabre o checkout de um pedido já criado.
      // A página do pedido abre o pagamento (uma vez) e mostra o estado real;
      // se a InfinitePay falhar, o pedido continua lá para nova tentativa.
      navigate(`/pedido-confirmado/${result.order.id}`, {
        replace: true,
        state: { order: result.order, iniciarPagamento: true },
      });

      // O backend já removeu os itens comprados do carrinho
      refreshCart();
      return;
    }

    // Carrinho, estoque ou endereço mudaram: recarrega antes de nova tentativa.
    // Sem resposta (rede/timeout) o pedido pode ter sido criado: recarrega
    // também, para não oferecer de novo um carrinho já finalizado.
    const status = result.error.status;

    if (status === null || status === 400 || status === 404 || status === 409) {
      refreshCart();
    }
    if (status === 404) setAddressesKey((key) => key + 1);
  }

  const handleFinalizar = () => enviarPedido(cotacao.total);
  const handleConfirmarNovoTotal = () => enviarPedido(novoTotal.valores.total);

  // Cliente aceita receber sob encomenda exatamente o que o backend informou
  function handleConfirmarEncomenda() {
    const aceitas = conversaoAtual.itens.map((item) => ({
      itemId: item.itemId,
      quantidadeEncomenda: item.quantidadeEncomenda,
    }));

    setConversao({ ...conversaoAtual, aceitas });
    enviarPedido(
      valores ? valores.total : conversaoAtual.totalEsperado,
      aceitas
    );
  }

  return (
    <div className="container checkout-pagina">
      <h1 className="page-title">Finalizar compra</h1>

      {itensComProblema.length > 0 && (
        <div className="checkout-alerta" role="alert">
          <p>
            {itensComProblema.length === 1
              ? "Um item do carrinho precisa de atenção antes de finalizar a compra."
              : `${itensComProblema.length} itens do carrinho precisam de atenção antes de finalizar a compra.`}
          </p>

          <Link to="/carrinho">Revisar carrinho</Link>
        </div>
      )}

      <div className="checkout-layout">
        <div className="checkout-etapas">
          <section
            className="checkout-secao"
            aria-labelledby="checkout-endereco-titulo"
          >
            <h2 id="checkout-endereco-titulo">1. Endereço de entrega</h2>

            <AddressManager
              key={addressesKey}
              selectedAddressId={selectedAddress?.id ?? null}
              onSelect={handleSelectAddress}
            />
          </section>

          <section
            className="checkout-secao"
            aria-labelledby="checkout-frete-titulo"
          >
            <h2 id="checkout-frete-titulo">2. Frete</h2>

            {endereco ? (
              <>
                <p className="checkout-frete-info" data-testid="checkout-frete">
                  Entrega para:{" "}
                  <strong>
                    CEP {endereco.cep} — {selectedAddress.cidade}/
                    {selectedAddress.estado}
                  </strong>
                </p>

                <div className="checkout-frete-cotacao">
                  {cotacao && (
                    <div className="checkout-frete-opcao">
                      {cotacao.modalidade?.nome && (
                        <p
                          className="checkout-frete-modalidade"
                          data-testid="checkout-frete-modalidade"
                        >
                          {cotacao.modalidade.nome}
                        </p>
                      )}

                      <p
                        className="checkout-frete-valor"
                        data-testid="checkout-frete-valor"
                      >
                        Frete: <strong>{formatMoney(cotacao.frete)}</strong>
                        {cotacao.freteGratis && (
                          <span className="checkout-frete-gratis">
                            Frete grátis
                          </span>
                        )}
                      </p>

                      {/* Prazo só quando o backend informa; nunca estimado */}
                      <p
                        className="checkout-frete-prazo"
                        data-testid="checkout-frete-prazo"
                      >
                        {getPrazoEntregaLabel(cotacao.modalidade)}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    className="checkout-frete-calcular"
                    onClick={frete.calcular}
                    disabled={!frete.podeCalcular}
                    aria-busy={frete.loading}
                  >
                    {frete.loading
                      ? "Calculando..."
                      : cotacao || semValor
                        ? "Recalcular frete"
                        : "Calcular frete"}
                  </button>
                </div>

                <div aria-live="polite">
                  {frete.error ? (
                    <p className="checkout-frete-erro" role="alert">
                      {frete.error.mensagem}
                    </p>
                  ) : semValor ? (
                    <ShippingContact cotacao={semValor} />
                  ) : cotacao?.freteGratis ? (
                    <p className="checkout-frete-mensagem checkout-frete-mensagem--gratis">
                      Você ganhou frete grátis!
                    </p>
                  ) : cotacao && cotacao.faltaParaFreteGratis > 0 ? (
                    <p className="checkout-frete-mensagem">
                      Faltam {formatMoney(cotacao.faltaParaFreteGratis)} para
                      você ganhar frete grátis.
                    </p>
                  ) : null}
                </div>

                {cotacao && temEncomenda && (
                  <p className="checkout-frete-mensagem">
                    Itens sob encomenda são enviados após o prazo de produção
                    indicado em cada item.
                  </p>
                )}
              </>
            ) : (
              <p className="checkout-frete-info" data-testid="checkout-frete">
                Selecione um endereço para calcular o frete.
              </p>
            )}
          </section>

          <section
            className="checkout-secao"
            aria-labelledby="checkout-pagamento-titulo"
          >
            <h2 id="checkout-pagamento-titulo">3. Pagamento</h2>

            <fieldset
              className="checkout-pagamento"
              disabled={pedido.submitting}
            >
              <legend className="checkout-pagamento-legenda">
                Forma de pagamento
              </legend>

              <div className="checkout-pagamento-opcoes">
                {ONLINE_PAYMENT_METHODS.map((method) => (
                  <label
                    key={method.value}
                    className={`checkout-pagamento-opcao${
                      metodoPagamento === method.value ? " is-selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="checkout-pagamento"
                      value={method.value}
                      checked={metodoPagamento === method.value}
                      onChange={() => setMetodoPagamento(method.value)}
                      aria-label={method.label}
                      aria-describedby={
                        PAYMENT_DEADLINE_HINTS[method.value]
                          ? `checkout-pagamento-prazo-${method.value}`
                          : undefined
                      }
                    />

                    <span className="checkout-pagamento-opcao-texto">
                      <span>{method.label}</span>
                      {PAYMENT_DEADLINE_HINTS[method.value] && (
                        <small
                          id={`checkout-pagamento-prazo-${method.value}`}
                          className="checkout-pagamento-prazo"
                        >
                          {PAYMENT_DEADLINE_HINTS[method.value]}
                        </small>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <p className="checkout-pagamento-nota">
              Ao finalizar, você será levado ao ambiente seguro da InfinitePay
              para pagar. O pedido só é considerado pago após a confirmação do
              pagamento.
            </p>
          </section>
        </div>

        <aside
          className="checkout-resumo"
          aria-labelledby="checkout-resumo-titulo"
        >
          <h2 id="checkout-resumo-titulo">Resumo do pedido</h2>

          {/* Revisão: entrega e pagamento escolhidos */}
          <dl className="checkout-revisao">
            <div className="checkout-revisao-item">
              <dt>Entrega</dt>
              <dd data-testid="checkout-revisao-entrega">
                {endereco ? (
                  <>
                    <span>{selectedAddress.destinatario}</span>
                    <span>{endereco.rua}</span>
                    <span>{endereco.bairroCidade}</span>
                    <span>CEP {endereco.cep}</span>
                  </>
                ) : (
                  "Nenhum endereço selecionado"
                )}
              </dd>
            </div>

            <div className="checkout-revisao-item">
              <dt>Pagamento</dt>
              <dd data-testid="checkout-revisao-pagamento">
                {metodoPagamento
                  ? getPaymentMethodLabel(metodoPagamento)
                  : "Não selecionado"}
              </dd>
            </div>
          </dl>

          <ul className="checkout-itens">
            {items.map((item) => {
              const image = getCartItemImage(item);
              const nome = item.product?.nome ?? "Produto indisponível";
              const personalizacao = getPersonalizationLabel(item);
              const aviso = getCartItemWarning(item, items);

              return (
                <li key={item.id} className="checkout-item">
                  <div className="checkout-item-imagem">
                    {image.src ? (
                      <img
                        src={image.src}
                        alt=""
                        loading="lazy"
                        onError={(event) =>
                          handleCartImageError(event, image.fallback)
                        }
                      />
                    ) : null}
                  </div>

                  <div className="checkout-item-info">
                    <span className="checkout-item-nome">{nome}</span>

                    <span className="checkout-item-detalhe">
                      {getVariantLabel(item.variant)} · Tam.{" "}
                      {item.tamanho?.nome} · {item.quantidade}{" "}
                      {item.quantidade === 1 ? "unidade" : "unidades"}
                    </span>

                    <span
                      className="checkout-item-detalhe"
                      data-testid="checkout-item-unitario"
                    >
                      {item.quantidade} ×{" "}
                      {formatMoney(
                        item.valorUnitarioAtual ?? item.valorUnitario
                      )}
                    </span>

                    {item.patch && (
                      <span className="checkout-item-detalhe">
                        Patch: {item.patch.nome}
                      </span>
                    )}

                    {personalizacao && (
                      <span className="checkout-item-detalhe">
                        Personalização: {personalizacao}
                      </span>
                    )}

                    <span className="checkout-item-detalhe">
                      {saleModeLabel(item.modoVenda, item.prazoDias)}
                    </span>

                    {/* Preço mudou depois de ir para o carrinho */}
                    {item.precoAlterado && (
                      <span
                        className="checkout-item-preco-alterado"
                        data-testid="checkout-item-preco-alterado"
                      >
                        Preço no carrinho: {formatMoney(item.valorUnitario)} ·
                        Preço atual:{" "}
                        <strong>{formatMoney(item.valorUnitarioAtual)}</strong>
                      </span>
                    )}

                    {getCartItemNotice(item, items) && (
                      <span className="checkout-item-detalhe">
                        {getCartItemNotice(item, items)}
                      </span>
                    )}

                    {aviso && (
                      <span className="checkout-item-aviso">{aviso}</span>
                    )}
                  </div>

                  <strong className="checkout-item-total">
                    {formatMoney(item.valorTotalAtual ?? item.valorTotal)}
                  </strong>
                </li>
              );
            })}
          </ul>

          <div className="checkout-resumo-linha">
            <span>
              Produtos ({quantidadeTotal}{" "}
              {quantidadeTotal === 1 ? "item" : "itens"})
            </span>
            {/* Com cotação, os valores vêm todos da resposta do backend */}
            <span>
              {formatMoney(valores ? valores.subtotal : subtotalProdutos)}
            </span>
          </div>

          <div className="checkout-resumo-linha">
            <span>Frete</span>
            <span data-testid="checkout-resumo-frete">
              {valores
                ? formatMoney(valores.frete)
                : semValor
                  ? "A combinar"
                  : "A calcular"}
            </span>
          </div>

          <div className="checkout-resumo-linha checkout-resumo-total">
            <span>Total</span>
            <strong data-testid="checkout-resumo-total">
              {semValor && !valores
                ? "A combinar"
                : formatMoney(valores ? valores.total : subtotalProdutos)}
            </strong>
          </div>

          {!cotacao && (
            <p className="checkout-resumo-nota">
              O total final inclui o frete calculado para o endereço escolhido.
            </p>
          )}

          {conversaoPendente && !novoTotal ? (
            <>
              <div
                id="checkout-modo-alterado"
                className="checkout-total-alterado"
                role="alert"
              >
                <strong>Alguns itens passarão a ser sob encomenda.</strong>
                <p>{conversaoAtual.mensagem}</p>
                <ul className="checkout-modo-alterado-itens">
                  {conversaoAtual.itens.map((item) => (
                    <li key={item.itemId}>
                      <strong>{item.nomeProduto}</strong> — {item.variante},
                      tam. {item.tamanho}:{" "}
                      {item.quantidadeProntaEntrega > 0 &&
                        `${item.quantidadeProntaEntrega} pronta entrega + `}
                      {item.quantidadeEncomenda} sob encomenda
                      {item.prazoDias > 0 &&
                        ` (prazo de ${item.prazoDias} dias)`}
                    </li>
                  ))}
                </ul>
                <p>Nenhum pedido foi criado até a sua confirmação.</p>
              </div>

              <button
                type="button"
                className="checkout-finalizar"
                disabled={!pronto}
                onClick={handleConfirmarEncomenda}
                aria-busy={pedido.submitting}
                aria-describedby="checkout-modo-alterado"
              >
                {pedido.submitting
                  ? "Finalizando pedido..."
                  : "Confirmar encomenda e finalizar"}
              </button>
            </>
          ) : novoTotal ? (
            <>
              <div
                id="checkout-total-alterado"
                className="checkout-total-alterado"
                role="alert"
              >
                <strong>O preço foi alterado.</strong>
                <p>{novoTotal.mensagem}</p>
                <p data-testid="checkout-total-alterado-valores">
                  Total revisado: {formatMoney(novoTotal.totalAnterior)} · Novo
                  total: <strong>{formatMoney(novoTotal.valores.total)}</strong>
                </p>
                <p>Nenhum pedido foi criado até a sua confirmação.</p>
              </div>

              <button
                type="button"
                className="checkout-finalizar"
                disabled={!pronto}
                onClick={handleConfirmarNovoTotal}
                aria-busy={pedido.submitting}
                aria-describedby="checkout-total-alterado"
              >
                {pedido.submitting
                  ? "Finalizando pedido..."
                  : "Confirmar novo total"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="checkout-finalizar"
              disabled={!pronto}
              onClick={handleFinalizar}
              aria-busy={pedido.submitting}
              aria-describedby={
                bloqueios.length ? "checkout-bloqueios" : undefined
              }
            >
              {pedido.submitting ? "Finalizando pedido..." : "Finalizar pedido"}
            </button>
          )}

          {pedido.error &&
            pedido.error.code !== "TOTAL_ALTERADO" &&
            pedido.error.code !== "MODO_ALTERADO" &&
            !erroFreteNaEtapa2 &&
            !pedido.submitting && (
              <p className="checkout-pedido-erro" role="alert">
                {pedido.error.mensagem}
                {pedido.error.code === "LIMITE_PEDIDOS_ABERTOS" && (
                  <>
                    {" "}
                    <Link to="/pedidos" className="checkout-pedido-erro-link">
                      Ver meus pedidos
                    </Link>
                  </>
                )}
              </p>
            )}

          {bloqueios.length > 0 && (
            <ul id="checkout-bloqueios" className="checkout-bloqueios">
              {bloqueios.map((bloqueio) => (
                <li key={bloqueio}>{bloqueio}</li>
              ))}
            </ul>
          )}

          <Link to="/carrinho" className="checkout-voltar">
            Voltar ao carrinho
          </Link>
        </aside>
      </div>
    </div>
  );
}
