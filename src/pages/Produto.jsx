import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";

import {
  Button,
  EmptyState,
  FavoriteButton,
  Input,
  Price,
  QuantitySelector,
  Select,
  Skeleton,
  Switch,
} from "../components/Ui";
import ProductDetailGallery from "../components/ProductDetailGallery/ProductDetailGallery";

import useProduct from "../hooks/product/useProduct";
import useFavorites from "../hooks/useFavorites";
import useCart from "../hooks/useCart";
import { calculateVariantPrice } from "../api/products";
import toast from "react-hot-toast";
import {
  SLEEVE_OPTIONS,
  VARIANT_MODEL_OPTIONS,
  labelOfOption,
} from "../mappers/productVariant.mapper";

import {
  ESGOTADO,
  PRONTA_ENTREGA,
  SOB_ENCOMENDA,
  availableForCart,
  getDefaultSize,
  getSizeSaleState,
  prazoLabel,
  quantityInCart,
  splitQuantity,
} from "../utils/saleMode";
import {
  legacyProductImageUrl,
  legacyProductThumbUrl,
  resolveImageUrl,
} from "../utils/imageUrl";

import "./Produto.css";

const MAX_QUANTIDADE = 99;

// Limites de digitação dos campos de personalização (somente interface)
const MAX_NOME_CAMISA = 20;
const MAX_NUMERO_CAMISA = 2;

function formatMoney(value) {
  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const prazoAte = (prazoDias) =>
  prazoDias > 0 ? `Prazo de até ${prazoDias} dias` : "";

/**
 * Condição de venda do tamanho escolhido, exibida junto aos tamanhos. O
 * servidor confirma ao adicionar (e divide em duas linhas quando a
 * quantidade passa do estoque). Regra: utils/saleMode.
 */
function getSaleInfo({
  sizes,
  tamanho,
  quantidade,
  personalizacao,
  prazoDias,
  noCarrinho = 0,
}) {
  const prazo = prazoAte(prazoDias);
  const comPrazo = (texto) => [texto, prazo].filter(Boolean).join(" · ");

  if (!tamanho) {
    return sizes.some((size) => getSizeSaleState(size) !== ESGOTADO)
      ? { tipo: "neutro", titulo: "Escolha um tamanho", descricao: "" }
      : {
          tipo: "esgotado",
          titulo: "Esgotado",
          descricao: "Nenhum tamanho disponível no momento.",
        };
  }

  // Sem encomenda e com todo o estoque livre já no carrinho: nada a vender
  if (
    !tamanho.aceitaEncomenda &&
    noCarrinho > 0 &&
    availableForCart(tamanho, noCarrinho) === 0
  ) {
    return {
      tipo: "esgotado",
      titulo: "Todas as unidades já estão no carrinho",
      descricao: `Você já tem ${unidadesTexto(noCarrinho)} deste tamanho no carrinho, todo o estoque disponível.`,
    };
  }

  const { prontaEntrega, sobEncomenda } = splitQuantity(
    tamanho,
    quantidade,
    personalizacao,
    noCarrinho
  );

  if (prontaEntrega && sobEncomenda) {
    return {
      tipo: "misto",
      titulo: `${prontaEntrega} pronta entrega + ${sobEncomenda} sob encomenda`,
      descricao: comPrazo("As unidades além do estoque seguem sob encomenda"),
    };
  }
  if (sobEncomenda) {
    return {
      tipo: "encomenda",
      titulo: "Sob encomenda",
      descricao: comPrazo(
        personalizacao
          ? "Camisa personalizada, produzida sob encomenda"
          : "Este tamanho está disponível para encomenda"
      ),
    };
  }
  if (prontaEntrega) {
    return {
      tipo: "pronta",
      titulo: "Pronta entrega",
      descricao: "Este tamanho está disponível em estoque.",
    };
  }

  return {
    tipo: "esgotado",
    titulo: "Esgotado",
    descricao: "Este tamanho não está disponível no momento.",
  };
}

function unidadesTexto(quantidade) {
  return `${quantidade} ${quantidade === 1 ? "unidade" : "unidades"}`;
}

/**
 * Texto auxiliar da quantidade conforme o modo do tamanho escolhido.
 * noCarrinho: unidades pronta entrega deste tamanho já no carrinho.
 */
function getQuantityHint(tamanho, personalizacao, noCarrinho = 0) {
  if (!tamanho) return "";

  const estado = getSizeSaleState(tamanho);

  if (personalizacao || estado === SOB_ENCOMENDA) {
    return "Disponível para encomenda";
  }
  if (estado !== PRONTA_ENTREGA) return "";

  const disponivel = availableForCart(tamanho, noCarrinho);
  const jaNoCarrinho =
    noCarrinho > 0 ? ` (${unidadesTexto(noCarrinho)} já no carrinho)` : "";

  if (disponivel === 0) {
    return tamanho.aceitaEncomenda
      ? `Todo o estoque já está no carrinho${jaNoCarrinho} · novas unidades seguem sob encomenda`
      : `Você já tem no carrinho todo o estoque deste tamanho (${unidadesTexto(noCarrinho)})`;
  }

  const unidades = `${disponivel} ${disponivel === 1 ? "unidade disponível" : "unidades disponíveis"}`;

  return tamanho.aceitaEncomenda
    ? `${unidades} em estoque${jaNoCarrinho} · acima disso, sob encomenda`
    : `Até ${unidades}${jaNoCarrinho}`;
}

/** Rótulo acessível do botão de tamanho (o estado é anunciado). */
function sizeAriaLabel(nome, estado, prazoDias) {
  if (estado === ESGOTADO) return `${nome} — esgotado`;
  if (estado === SOB_ENCOMENDA) {
    const prazo = prazoAte(prazoDias).toLowerCase();

    return `${nome} — disponível sob encomenda${prazo ? `, ${prazo}` : ""}`;
  }
  return `${nome} — pronta entrega`;
}

const prefereMenosMovimento = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Duração das saídas (status anterior e personalização); igual ao CSS
const SAIDA_MS = 160;

/**
 * Mantém o conteúdo anterior por um instante para a saída animada: devolve
 * o que está saindo (null quando não há transição). Só anima trocas feitas
 * pelo usuário (`animar` antes e depois): o carregamento e a pré-seleção
 * entram direto, sem um status provisório saindo.
 */
function useSaidaAnimada(atual, chave, animar) {
  const [saindo, setSaindo] = useState(null);
  const anterior = useRef({ atual, chave, animar });

  useEffect(() => {
    const previo = anterior.current;
    anterior.current = { atual, chave, animar };

    if (
      previo.chave === chave ||
      !previo.animar ||
      !animar ||
      prefereMenosMovimento()
    ) {
      setSaindo(null);
      return undefined;
    }

    setSaindo({ ...previo.atual, chave: previo.chave });
    const timer = setTimeout(() => setSaindo(null), SAIDA_MS);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return saindo;
}

/** Monta/desmonta com saída animada: { montado, saindo }. */
function usePresenca(visivel) {
  const [montado, setMontado] = useState(visivel);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (visivel) {
      setMontado(true);
      setSaindo(false);
      return undefined;
    }

    if (prefereMenosMovimento()) {
      setMontado(false);
      return undefined;
    }

    setSaindo(true);
    const timer = setTimeout(() => {
      setMontado(false);
      setSaindo(false);
    }, SAIDA_MS);

    return () => clearTimeout(timer);
  }, [visivel]);

  return { montado: montado || visivel, saindo: !visivel && saindo };
}

// Imagens da versão → fotos da versão → imagens do produto (só como fallback)
function getGalleryImages(product, variant) {
  const variantImages = [...(variant?.images ?? [])]
    .sort((a, b) => Number(b.principal) - Number(a.principal))
    .map((image) => ({ src: resolveImageUrl(image.url, null), thumb: null }));

  const variantPhotos = [...(variant?.photos ?? [])]
    .sort((a, b) => Number(b.principal) - Number(a.principal))
    .map((photo) => ({ src: resolveImageUrl(photo.url, null), thumb: null }));

  let images = [...variantImages, ...variantPhotos];

  if (!images.length) {
    images = (product?.images ?? []).map((image) => ({
      src: legacyProductImageUrl(product, image.fileName),
      thumb: legacyProductThumbUrl(product, image.fileName),
    }));
  }

  const seen = new Set();

  return images
    .filter((image) => {
      if (!image.src || seen.has(image.src)) return false;

      seen.add(image.src);

      return true;
    })
    .map((image, index, list) => ({
      ...image,
      alt:
        list.length > 1
          ? `${product?.nome ?? "Produto"} — imagem ${index + 1}`
          : (product?.nome ?? "Produto"),
    }));
}

// Nome de exibição da versão a partir de modelo + manga
function getVersionBaseLabel(variant) {
  if (variant.modelo === "RETRO") return "Retrô";

  const modelo = labelOfOption(VARIANT_MODEL_OPTIONS, variant.modelo);
  const manga = variant.manga
    ? labelOfOption(SLEEVE_OPTIONS, variant.manga)
    : "";

  return [modelo, manga].filter(Boolean).join(" · ") || variant.nome || "";
}

/**
 * Rótulos das versões para o cliente. Um nome cadastrado só é usado quando
 * acrescenta informação (não é apenas o modelo) e não se repete entre as
 * versões; assim duas versões com modelo/manga diferentes nunca parecem iguais.
 */
function getVersionLabels(variants) {
  const normalize = (value) => (value ?? "").trim().toLocaleLowerCase("pt-BR");

  const nameCount = new Map();

  variants.forEach((variant) => {
    const key = normalize(variant.nome);

    if (key) nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
  });

  const labels = variants.map((variant) => {
    const nome = (variant.nome ?? "").trim();
    const base = getVersionBaseLabel(variant);
    const onlyModel =
      normalize(nome) ===
      normalize(labelOfOption(VARIANT_MODEL_OPTIONS, variant.modelo));

    if (nome && !onlyModel && nameCount.get(normalize(nome)) === 1) {
      return nome;
    }

    return base;
  });

  // Mesmo modelo + manga: diferencia pelo nome cadastrado, se houver
  return labels.map((label, index) => {
    const repeated =
      labels.filter((other) => normalize(other) === normalize(label)).length >
      1;
    const nome = (variants[index].nome ?? "").trim();

    if (repeated && nome && normalize(nome) !== normalize(label)) {
      return `${label} — ${nome}`;
    }

    return label;
  });
}

function getErrorMessage(error, fallback) {
  const message = error?.response?.data?.message;

  if (Array.isArray(message)) return message.join(" ");

  return message ?? fallback;
}

export default function Produto() {
  const { id } = useParams();

  const navigate = useNavigate();

  const { product, loading, error, reload } = useProduct(id);

  const { isFavorite, toggleFavorite } = useFavorites();

  const { items: cartItems, addItem, openDrawer } = useCart();

  const [adicionando, setAdicionando] = useState(false);

  const [variantId, setVariantId] = useState(null);
  const [tamanhoSelecionado, setTamanhoSelecionado] = useState(null);
  const [patchId, setPatchId] = useState(null);
  const [personalizacao, setPersonalizacao] = useState(false);
  // Nome e número vão para o carrinho somente com a personalização ligada
  const [nomeCamisa, setNomeCamisa] = useState("");
  const [numeroCamisa, setNumeroCamisa] = useState("");
  const [quantidade, setQuantidade] = useState(1);

  const [calculo, setCalculo] = useState(null);
  const [calculando, setCalculando] = useState(false);
  const [erroCalculo, setErroCalculo] = useState(null);

  const variants = useMemo(
    () =>
      (product?.variants ?? [])
        .filter((variant) => variant.ativo !== false)
        .sort((a, b) => a.ordem - b.ordem || a.id - b.id),
    [product]
  );

  const versionLabels = useMemo(() => getVersionLabels(variants), [variants]);

  const variant =
    variants.find((item) => item.id === variantId) ?? variants[0] ?? null;

  const versionLabel = variant ? versionLabels[variants.indexOf(variant)] : "";

  const sizes = (variant?.sizes ?? []).filter(
    (variantSize) => variantSize.size?.ativo !== false
  );

  const patches = variant?.patches ?? [];

  const tamanho =
    sizes.find((variantSize) => variantSize.id === tamanhoSelecionado) ?? null;

  // Prazo da encomenda (da versão): vale para tamanhos que aceitam encomenda
  const prazo = prazoLabel(variant?.prazoDias);

  // Personalização é vendida sob encomenda: o tamanho escolhido precisa
  // aceitar encomenda (sem tamanho escolhido, basta algum aceitar)
  const permitePersonalizacao = tamanho
    ? !!tamanho.aceitaEncomenda
    : sizes.some((variantSize) => variantSize.aceitaEncomenda);
  const personalizacaoAtiva = permitePersonalizacao && personalizacao;

  // Unidades pronta entrega deste tamanho já no carrinho (mesma conta do
  // backend). O servidor continua sendo a autoridade: isto só antecipa.
  const noCarrinho = tamanho ? quantityInCart(cartItems, tamanho.id) : 0;
  const livre = tamanho ? availableForCart(tamanho, noCarrinho) : 0;

  // Sem encomenda e com todo o estoque livre no carrinho: não há o que vender
  const semSaldoNoCarrinho =
    !!tamanho && !tamanho.aceitaEncomenda && noCarrinho > 0 && livre === 0;

  // Tamanho que aceita encomenda não é limitado pelo estoque (o excedente
  // vira sob encomenda); sem encomenda, o limite é o estoque ainda livre
  const maxQuantidade =
    tamanho && !tamanho.aceitaEncomenda ? Math.max(1, livre) : MAX_QUANTIDADE;

  // O limite pode cair depois de adicionar ao carrinho: ajusta a quantidade
  useEffect(() => {
    setQuantidade((atual) => Math.min(atual, maxQuantidade));
  }, [maxQuantidade]);

  const saleInfo = getSaleInfo({
    sizes,
    tamanho,
    quantidade,
    personalizacao: personalizacaoAtiva,
    prazoDias: variant?.prazoDias,
    noCarrinho,
  });
  // A animação só acompanha a mudança de condição (não cada clique de +/−)
  const saleInfoChave = `${saleInfo.tipo}:${saleInfo.titulo}`;
  const saleInfoSaindo = useSaidaAnimada(saleInfo, saleInfoChave, !!tamanho);

  const quantityHint = getQuantityHint(
    tamanho,
    personalizacaoAtiva,
    noCarrinho
  );

  // Nenhum tamanho pode ser comprado (sem estoque e sem encomenda)
  const esgotadoTotal = !sizes.some(
    (variantSize) => getSizeSaleState(variantSize) !== ESGOTADO
  );

  const personalizacaoPresenca = usePresenca(permitePersonalizacao);

  // Pré-seleção ao abrir (ou trocar) a versão: primeiro tamanho com estoque;
  // sem estoque, o primeiro sob encomenda; nada se tudo estiver esgotado
  const selectedVariantKey = variant?.id;

  useEffect(() => {
    if (!selectedVariantKey) return;

    setTamanhoSelecionado(getDefaultSize(sizes)?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVariantKey]);

  const imagens = useMemo(
    () => getGalleryImages(product, variant),
    [product, variant]
  );

  const precoBase = variant?.preco != null ? Number(variant.preco) : null;

  const precoUnitario = calculo?.total ?? precoBase;

  // Ao trocar de variante, limpa as seleções dependentes dela
  function handleSelectVariant(id) {
    setVariantId(id);
    setTamanhoSelecionado(null);
    setPatchId(null);
    setPersonalizacao(false);
    setNomeCamisa("");
    setNumeroCamisa("");
    setQuantidade(1);
  }

  // "drawer": abre a gaveta do carrinho; "carrinho": vai para /carrinho
  async function handleAddToCart(destino) {
    if (!variant || precoBase == null) {
      toast.error("Esta oferta não está disponível para compra.");
      return;
    }

    if (!tamanho) {
      toast.error("Selecione um tamanho antes de continuar.");
      return;
    }

    if (semSaldoNoCarrinho) {
      toast.error(
        "Você já tem no carrinho todo o estoque disponível deste tamanho."
      );
      return;
    }

    // productSizeId é o id de ProductVariantSize (não o Size.id)
    const payload = {
      productId: product.id,
      variantId: variant.id,
      productSizeId: tamanho.id,
      quantidade,
      patchId: patchId ?? null,
      personalizacao: personalizacaoAtiva,
      patchNome: personalizacaoAtiva ? nomeCamisa.trim() || null : null,
      patchNumero: personalizacaoAtiva ? numeroCamisa.trim() || null : null,
    };

    setAdicionando(true);

    try {
      const cart = await addItem(payload);

      if (!cart) return;

      if (destino === "carrinho") navigate("/carrinho");
      else openDrawer();
    } finally {
      setAdicionando(false);
    }
  }

  function handleSelectSize(variantSize) {
    setTamanhoSelecionado(variantSize.id);

    if (!variantSize.aceitaEncomenda) {
      const disponivel = Math.max(
        1,
        availableForCart(variantSize, quantityInCart(cartItems, variantSize.id))
      );

      setQuantidade((atual) => Math.min(atual, disponivel));

      // Tamanho sem encomenda não aceita personalização
      setPersonalizacao(false);
      setNomeCamisa("");
      setNumeroCamisa("");
    }
  }

  const productId = product?.id;
  const selectedVariantId = variant?.id;

  useEffect(() => {
    if (!productId || !selectedVariantId || !tamanhoSelecionado) {
      setCalculo(null);
      setErroCalculo(null);
      return;
    }

    let cancelled = false;

    async function calcular() {
      try {
        setCalculando(true);
        setErroCalculo(null);

        const payload = {
          productSizeId: tamanhoSelecionado,
          personalizacao: personalizacaoAtiva,
        };

        if (patchId) payload.patchId = patchId;

        const data = await calculateVariantPrice(
          productId,
          selectedVariantId,
          payload
        );

        if (!cancelled) setCalculo(data);
      } catch (err) {
        console.error(err);

        if (!cancelled) {
          setCalculo(null);
          setErroCalculo(
            getErrorMessage(err, "Não foi possível calcular o preço.")
          );
        }
      } finally {
        if (!cancelled) setCalculando(false);
      }
    }

    calcular();

    return () => {
      cancelled = true;
    };
  }, [
    productId,
    selectedVariantId,
    tamanhoSelecionado,
    patchId,
    personalizacaoAtiva,
  ]);

  if (loading) {
    return (
      <div className="produto">
        <div className="produto-container">
          <Skeleton
            variant="rect"
            radius={18}
            className="produto-galeria-skeleton"
          />

          <div className="produto-info">
            <Skeleton width="30%" height={18} />
            <Skeleton width="80%" height={40} style={{ margin: "12px 0" }} />
            <Skeleton width="40%" height={36} style={{ marginTop: 24 }} />
            <Skeleton width="100%" height={48} style={{ marginTop: 24 }} />
            <Skeleton width="100%" height={52} style={{ marginTop: 24 }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    // 400 = id recusado pela API; tratado como produto inexistente
    const notFound = !error || [400, 404].includes(error.response?.status);

    return (
      <div className="produto">
        <EmptyState
          title={
            notFound
              ? "Produto não encontrado."
              : "Não foi possível carregar o produto."
          }
          description={
            notFound
              ? "O produto que você procura não existe ou foi removido."
              : "Verifique sua conexão e tente novamente."
          }
          action={
            <Button onClick={() => (notFound ? navigate(-1) : reload())}>
              {notFound ? "Voltar" : "Tentar novamente"}
            </Button>
          }
        />
      </div>
    );
  }

  const destaque = [product.category?.nome, product.team?.nome]
    .filter(Boolean)
    .join(" · ");

  const subtitulo = [
    product.season?.nome,
    product.team?.league?.nome ?? product.competition?.nome,
  ]
    .filter(Boolean)
    .join(" • ");

  // Índice para o atraso escalonado da animação de entrada
  let step = 0;
  const anim = () => ({ "--i": step++ });

  return (
    <div className="produto">
      <button type="button" className="btn-voltar" onClick={() => navigate(-1)}>
        ← Voltar
      </button>

      <div className="produto-container">
        {/* GALERIA */}

        <div className="produto-galeria produto-anim" style={anim()}>
          <ProductDetailGallery images={imagens} productName={product.nome} />
        </div>

        {/* INFORMAÇÕES */}

        <div className="produto-info">
          <header className="produto-cabecalho produto-anim" style={anim()}>
            {destaque && <span className="produto-liga">{destaque}</span>}

            <div className="produto-titulo">
              <h1>{product.nome}</h1>

              <FavoriteButton
                className="produto-favorito"
                active={isFavorite(product.id)}
                onClick={() => toggleFavorite(product.id)}
                size={22}
              />
            </div>

            {subtitulo && <p className="produto-subtitulo">{subtitulo}</p>}

            {variants.length === 1 && versionLabel && (
              <p className="produto-versao-unica">
                Versão: <strong>{versionLabel}</strong>
              </p>
            )}
          </header>

          {!variant ? (
            <p className="status produto-anim" style={anim()}>
              Produto indisponível no momento.
            </p>
          ) : (
            <>
              {/* VERSÕES */}

              {variants.length > 1 && (
                <div className="produto-opcao produto-anim" style={anim()}>
                  <label htmlFor="produto-versao" className="versao-titulo">
                    Versão
                  </label>

                  <div className="versao-select">
                    <select
                      id="produto-versao"
                      value={variant.id}
                      onChange={(event) =>
                        handleSelectVariant(Number(event.target.value))
                      }
                    >
                      {variants.map((item, index) => (
                        <option key={item.id} value={item.id}>
                          {versionLabels[index]}
                        </option>
                      ))}
                    </select>

                    <ChevronDown
                      size={18}
                      className="versao-select-icone"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              )}

              {/* PREÇO E DISPONIBILIDADE */}

              <div
                key={variant.id}
                className={`produto-compra-resumo produto-anim ${
                  variantId !== null ? "trocada" : ""
                }`}
                style={anim()}
              >
                <div className="produto-preco">
                  {precoUnitario != null ? (
                    <Price price={precoUnitario * quantidade} />
                  ) : (
                    <span className="produto-preco-indisponivel">
                      Preço indisponível
                    </span>
                  )}
                </div>

                {quantidade > 1 && precoUnitario != null && (
                  <p className="parcelamento">
                    {formatMoney(precoUnitario)} cada
                  </p>
                )}

                {variant.sku && (
                  <p className="produto-sku">SKU: {variant.sku}</p>
                )}
              </div>

              {/* TAMANHOS */}

              <div className="tamanhos produto-anim" style={anim()}>
                <h3>Escolha o tamanho</h3>

                {sizes.length ? (
                  <div className="lista-tamanhos">
                    {sizes.map((variantSize) => {
                      const estado = getSizeSaleState(variantSize);
                      const esgotado = estado === ESGOTADO;
                      const encomenda = estado === SOB_ENCOMENDA;
                      const ativo = tamanhoSelecionado === variantSize.id;

                      return (
                        <button
                          key={variantSize.id}
                          type="button"
                          className={[
                            ativo && "ativo",
                            encomenda ? "encomenda" : !esgotado && "pronta",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          aria-pressed={ativo}
                          aria-label={sizeAriaLabel(
                            variantSize.size?.nome,
                            estado,
                            variant.prazoDias
                          )}
                          aria-describedby={
                            ativo ? "produto-status-venda" : undefined
                          }
                          disabled={esgotado}
                          aria-disabled={esgotado || undefined}
                          title={
                            esgotado
                              ? "Esgotado"
                              : encomenda
                                ? `Sob encomenda${prazo ? ` (${prazo})` : ""}`
                                : "Pronta entrega"
                          }
                          onClick={() => handleSelectSize(variantSize)}
                        >
                          {variantSize.size?.nome}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p>Nenhum tamanho disponível.</p>
                )}

                {/* Condição de venda do tamanho escolhido (altura reservada:
                    a troca não empurra o layout) */}
                <div className="tamanho-status-area" aria-live="polite">
                  {saleInfoSaindo && (
                    <div
                      key={`saindo-${saleInfoSaindo.chave}`}
                      className={`tamanho-status tamanho-status-${saleInfoSaindo.tipo} saindo`}
                      aria-hidden="true"
                    >
                      <span className="tamanho-status-ponto" />
                      <div>
                        <strong>{saleInfoSaindo.titulo}</strong>
                        {saleInfoSaindo.descricao && (
                          <span className="tamanho-status-descricao">
                            {saleInfoSaindo.descricao}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div
                    key={saleInfoChave}
                    id="produto-status-venda"
                    className={`tamanho-status tamanho-status-${saleInfo.tipo}`}
                  >
                    <span className="tamanho-status-ponto" aria-hidden="true" />
                    <div>
                      <strong>{saleInfo.titulo}</strong>
                      {saleInfo.descricao && (
                        <span className="tamanho-status-descricao">
                          {saleInfo.descricao}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {sizes.some(
                  (variantSize) =>
                    getSizeSaleState(variantSize) === SOB_ENCOMENDA
                ) && (
                  <p className="tamanhos-legenda">
                    Tamanhos com borda tracejada são vendidos sob encomenda
                    {prazo ? ` (${prazo})` : ""}.
                  </p>
                )}
              </div>

              {/* PERSONALIZAÇÃO (somente em tamanho que aceita encomenda) */}

              {personalizacaoPresenca.montado && (
                <div
                  className={`produto-opcao personalizacao-bloco ${
                    personalizacaoPresenca.saindo ? "saindo" : ""
                  }`}
                  aria-hidden={personalizacaoPresenca.saindo || undefined}
                  inert={personalizacaoPresenca.saindo || undefined}
                >
                  <h3>Personalização</h3>

                  <Switch
                    label="Personalizar com nome e número"
                    checked={personalizacaoAtiva}
                    disabled={personalizacaoPresenca.saindo}
                    onChange={(e) => setPersonalizacao(e.target.checked)}
                  />

                  {personalizacaoAtiva && (
                    <p className="personalizacao-aviso">
                      Camisas personalizadas são produzidas sob encomenda
                      {prazo ? ` (${prazo})` : ""}.
                    </p>
                  )}

                  {personalizacaoAtiva && (
                    <div className="personalizacao-campos">
                      <Input
                        label="Nome na camisa"
                        aria-label="Nome na camisa"
                        placeholder="Ex.: SILVA"
                        autoComplete="off"
                        maxLength={MAX_NOME_CAMISA}
                        value={nomeCamisa}
                        onChange={(e) => setNomeCamisa(e.target.value)}
                        fullWidth
                      />

                      <Input
                        label="Número"
                        aria-label="Número"
                        placeholder="Ex.: 10"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={MAX_NUMERO_CAMISA}
                        value={numeroCamisa}
                        onChange={(e) =>
                          setNumeroCamisa(e.target.value.replace(/\D/g, ""))
                        }
                        fullWidth
                      />
                    </div>
                  )}
                </div>
              )}

              {/* PATCH */}

              {patches.length > 0 && (
                <div className="produto-opcao produto-anim" style={anim()}>
                  <Select
                    label="Patch"
                    placeholder="Sem patch"
                    value={patchId ?? ""}
                    onChange={(e) =>
                      setPatchId(e.target.value ? Number(e.target.value) : null)
                    }
                    options={patches.map((patch) => ({
                      value: patch.id,
                      label: `${patch.nome} (+ ${formatMoney(patch.preco)})`,
                    }))}
                  />
                </div>
              )}

              {/* DETALHAMENTO DO PREÇO */}

              {!tamanho && !esgotadoTotal && (
                <p className="produto-preco-aviso">
                  Selecione um tamanho para calcular o preço final.
                </p>
              )}

              {erroCalculo && (
                <p className="produto-preco-aviso produto-preco-erro">
                  {erroCalculo}
                </p>
              )}

              {calculo && (
                <div
                  className={`produto-preco-detalhe ${
                    calculando ? "calculando" : ""
                  }`}
                >
                  <div>
                    <span>Preço base</span>
                    <span>{formatMoney(calculo.precoBase)}</span>
                  </div>

                  {calculo.adicionalTamanho > 0 && (
                    <div>
                      <span>Adicional de tamanho</span>
                      <span>{formatMoney(calculo.adicionalTamanho)}</span>
                    </div>
                  )}

                  {calculo.adicionalPatch > 0 && (
                    <div>
                      <span>Patch</span>
                      <span>{formatMoney(calculo.adicionalPatch)}</span>
                    </div>
                  )}

                  {calculo.adicionalPersonalizacao > 0 && (
                    <div>
                      <span>Personalização</span>
                      <span>
                        {formatMoney(calculo.adicionalPersonalizacao)}
                      </span>
                    </div>
                  )}

                  <div className="produto-preco-detalhe-total">
                    <span>
                      Total{quantidade > 1 ? ` (${quantidade} un.)` : ""}
                    </span>
                    <span>{formatMoney(calculo.total * quantidade)}</span>
                  </div>
                </div>
              )}

              {/* QUANTIDADE (não há o que escolher quando tudo está esgotado) */}

              {!esgotadoTotal && (
                <div className="produto-quantidade produto-anim" style={anim()}>
                  <h3>Quantidade</h3>

                  <QuantitySelector
                    className="quantidade"
                    value={quantidade}
                    min={1}
                    max={maxQuantidade}
                    onChange={setQuantidade}
                  />

                  {quantityHint && (
                    <p key={quantityHint} className="quantidade-ajuda">
                      {quantityHint}
                    </p>
                  )}
                </div>
              )}

              {/* BOTÕES */}

              <div className="acoes produto-anim" style={anim()}>
                <button
                  type="button"
                  className="comprar"
                  disabled={
                    adicionando ||
                    precoBase == null ||
                    esgotadoTotal ||
                    semSaldoNoCarrinho
                  }
                  aria-busy={adicionando}
                  onClick={() => handleAddToCart("carrinho")}
                >
                  Comprar Agora
                </button>

                <button
                  type="button"
                  className="carrinho"
                  disabled={
                    adicionando ||
                    precoBase == null ||
                    esgotadoTotal ||
                    semSaldoNoCarrinho
                  }
                  aria-busy={adicionando}
                  onClick={() => handleAddToCart("drawer")}
                >
                  {adicionando ? "Adicionando..." : "Adicionar ao Carrinho"}
                </button>
              </div>
            </>
          )}

          {/* DESCRIÇÃO */}

          {(product.descricao || variant?.descricao) && (
            <div className="descricao produto-anim" style={anim()}>
              <h3>Descrição</h3>

              {product.descricao && <p>{product.descricao}</p>}

              {variant?.descricao && <p>{variant.descricao}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
