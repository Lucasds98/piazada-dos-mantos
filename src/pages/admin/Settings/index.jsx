import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { AlertTriangle, RefreshCw, Save } from "lucide-react";
import toast from "react-hot-toast";

import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Skeleton,
} from "../../../components/Ui";
import { maskCep, onlyDigits } from "../../../mappers/address.mapper";
import useAdminSettings from "../../../hooks/useAdminSettings";
import { formatMoney } from "../../../utils/cartItem";
import { formatOrderDate } from "../../../utils/order";

import GradesTamanhos from "./components/GradesTamanhos";
import CidadesField from "./components/CidadesField";
import useUnsavedChangesGuard from "./useUnsavedChangesGuard";
import {
  CAMPOS,
  KM_PATTERN,
  MONEY_PATTERN,
  exibir,
  getAlteracoes,
  parseDecimal,
  toFormValues,
} from "./settingsForm";

import "./Settings.css";

function getLoadError(error) {
  const status = error?.response?.status;

  if (!error?.response) {
    return {
      title: "Não foi possível conectar ao servidor.",
      description: "Verifique sua conexão e tente novamente.",
      canRetry: true,
    };
  }

  if (status === 401 || status === 403) {
    return {
      title: "Acesso restrito a administradores.",
      description: "Confira se está conectado com a conta certa.",
      canRetry: false,
    };
  }

  return {
    title: "Não foi possível carregar as configurações.",
    description: "Tente novamente em instantes.",
    canRetry: true,
  };
}

function getSaveError(err) {
  const message = err?.response?.data?.message;

  if (!err?.response) {
    return "Não foi possível conectar ao servidor. Suas alterações continuam no formulário; tente novamente.";
  }

  if (Array.isArray(message)) return message.join(" ");

  if (typeof message === "string" && message) return message;

  return "Não foi possível salvar as configurações.";
}

/** Admin: configurações comerciais (frete e preços adicionais). */
export default function Settings() {
  const { settings, loading, error, reload, saveSettings } = useAdminSettings();

  // Alterações não salvas nas grades: a proteção de saída da tela é uma só
  const [gradesPendentes, setGradesPendentes] = useState(0);

  let content;

  if (loading && !settings) {
    content = (
      <div className="admin-settings-skeleton" aria-busy="true">
        <Skeleton variant="rect" height={380} radius={14} />
        <Skeleton variant="rect" height={180} radius={14} />
      </div>
    );
  } else if (error && !settings) {
    const falha = getLoadError(error);

    content = (
      <EmptyState
        title={falha.title}
        description={falha.description}
        action={
          falha.canRetry ? (
            <Button onClick={reload}>Tentar novamente</Button>
          ) : null
        }
      />
    );
  } else {
    content = (
      <div className="admin-settings-form">
        <SettingsForm
          settings={settings}
          onSave={saveSettings}
          onReload={reload}
          gradesPendentes={gradesPendentes}
        />

        <GradesTamanhos
          adicionalPadrao={settings.valores?.tamanhoEspecialPreco ?? null}
          onPendentes={setGradesPendentes}
        />
      </div>
    );
  }

  return (
    <div className="admin-settings">
      <header className="admin-settings-cabecalho">
        <h1>Configurações</h1>
        <p>
          Parâmetros comerciais usados no cálculo de preços e de frete da loja,
          e as grades de tamanhos dos produtos.
        </p>
        {settings?.atualizadoEm && (
          <p className="admin-settings-atualizado">
            Última alteração:{" "}
            {formatOrderDate(settings.atualizadoEm, { withTime: true })}
          </p>
        )}
      </header>

      {content}
    </div>
  );
}

function SettingsForm({ settings, onSave, onReload, gradesPendentes }) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: toFormValues(settings.valores),
    mode: "onBlur",
  });

  const [confirmacao, setConfirmacao] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState(null);
  const confirmarRef = useRef(null);
  const continuarRef = useRef(null);

  const formValues = useWatch({ control });
  const alteracoes = getAlteracoes(settings.valores, {
    ...toFormValues(settings.valores),
    ...formValues,
  });
  const alterados = new Set(alteracoes.map(({ name }) => name));
  const temAlteracoes = alteracoes.length > 0;

  // Carregou, salvou ou recarregou: o formulário reflete o backend
  useEffect(() => {
    reset(toFormValues(settings.valores));
  }, [settings, reset]);

  useEffect(() => {
    if (confirmacao) confirmarRef.current?.focus();
  }, [confirmacao]);

  // Sair com alterações pendentes (link, voltar/avançar ou fechar a aba)
  // pede confirmação; sem alterações (salvou, cancelou ou voltou aos
  // valores originais), a proteção fica desligada
  const saida = useUnsavedChangesGuard(temAlteracoes || gradesPendentes > 0);
  const naoSalvas = alteracoes.length + gradesPendentes;

  // Pergunta de saída: o foco começa na opção segura e, ao continuar
  // editando, volta para onde estava (ex.: o link do menu lateral)
  const focoAnteriorRef = useRef(null);

  useEffect(() => {
    if (saida.pendente) {
      focoAnteriorRef.current = document.activeElement;
      continuarRef.current?.focus();
      return;
    }

    const anterior = focoAnteriorRef.current;
    focoAnteriorRef.current = null;

    if (anterior && document.contains(anterior)) anterior.focus();
  }, [saida.pendente]);

  // Pergunta aberta: Esc continua editando e Tab circula só entre as opções.
  // Na captura do document, antes dos atalhos do menu lateral aberto (que
  // também usam Esc e Tab)
  const cancelarSaida = saida.cancelar;

  useEffect(() => {
    if (!saida.pendente) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancelarSaida();
        return;
      }

      if (event.key !== "Tab") return;

      const botoes = [
        ...(document
          .querySelector(".admin-settings-saida")
          ?.querySelectorAll("button:not([disabled])") ?? []),
      ];

      if (!botoes.length) return;

      event.preventDefault();
      event.stopPropagation();

      const atual = botoes.indexOf(document.activeElement);
      const proximo = event.shiftKey
        ? (atual <= 0 ? botoes.length : atual) - 1
        : (atual + 1) % botoes.length;

      botoes[proximo].focus();
    };

    document.addEventListener("keydown", onKeyDown, true);

    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [saida.pendente, cancelarSaida]);

  function revisar() {
    if (!alteracoes.length) return;

    setFalha(null);
    setConfirmacao(alteracoes);
  }

  async function confirmar() {
    const payload = Object.fromEntries(
      confirmacao.map(({ name, depois }) => [name, depois])
    );

    try {
      setSalvando(true);

      await onSave(payload);

      setConfirmacao(null);
      toast.success("Configurações salvas.");
    } catch (err) {
      console.error(err);

      const mensagem = getSaveError(err);

      setConfirmacao(null);
      setFalha({ conflito: err?.response?.status === 409, mensagem });

      if (/CEP de origem/.test(mensagem)) {
        setError("origemCep", { type: "server", message: mensagem });
      }
    } finally {
      setSalvando(false);
    }
  }

  async function recarregar() {
    setFalha(null);
    await onReload();
  }

  const marca = (name) =>
    alterados.has(name) ? (
      <span className="admin-settings-alterado">Alterado</span>
    ) : null;

  const moneyRules = (extra) => ({
    validate: (value, values) => {
      if (!String(value ?? "").trim()) return "Informe o valor.";
      if (!MONEY_PATTERN.test(value.trim())) {
        return "Use um valor em reais, ex.: 35,00.";
      }

      return extra ? extra(parseDecimal(value), values) : true;
    },
  });

  // Preço da faixa não pode passar o da faixa seguinte (mesma regra do backend)
  const ateFaixa = (seguinte, mensagem) => (valor, values) => {
    const proximo = String(values[seguinte] ?? "").trim();

    return (
      !MONEY_PATTERN.test(proximo) || valor <= parseDecimal(proximo) || mensagem
    );
  };

  const kmRules = (extra) => ({
    validate: (value, values) => {
      if (!String(value ?? "").trim()) return "Informe a distância.";
      if (!KM_PATTERN.test(value.trim())) {
        return "Use km com até 1 casa decimal, ex.: 7 ou 7,5.";
      }

      const km = parseDecimal(value);

      if (km <= 0) return "A distância deve ser maior que zero.";
      if (km > 500) return "A distância máxima é 500 km.";

      return extra ? extra(km, values) : true;
    },
  });

  const campoMoney = (name, label, helperText, extra) => (
    <div className="admin-settings-campo">
      {marca(name)}
      <Input
        label={label}
        aria-label={label}
        inputMode="decimal"
        leftIcon={<span className="admin-settings-unidade">R$</span>}
        error={errors[name]?.message}
        helperText={helperText}
        fullWidth
        {...register(name, moneyRules(extra))}
      />
    </div>
  );

  const campoKm = (name, label, extra) => (
    <div className="admin-settings-campo">
      {marca(name)}
      <Input
        label={label}
        aria-label={label}
        inputMode="decimal"
        rightIcon={<span className="admin-settings-unidade">km</span>}
        error={errors[name]?.message}
        fullWidth
        {...register(name, kmRules(extra))}
      />
    </div>
  );

  // Resumo vivo das faixas (com os valores digitados, se válidos)
  const v = { ...toFormValues(settings.valores), ...formValues };
  const km1 = parseDecimal(v.faixa1MaxKm);
  const km2 = parseDecimal(v.faixa2MaxKm);
  const resumoValido =
    [km1, km2].every((km) => Number.isFinite(km) && km > 0) &&
    km1 < km2 &&
    ["faixa1Valor", "faixa2Valor", "faixa3Valor", "freteGratisAcimaDe"].every(
      (name) => MONEY_PATTERN.test(String(v[name] ?? "").trim())
    );
  const kmTexto = (km) => String(km).replace(".", ",");

  const avisos = [
    ...(settings.ausentes ?? []).map(
      (name) => `${CAMPOS[name].label}: sem valor cadastrado.`
    ),
    ...(settings.invalidas ?? []).map(
      (name) => `${CAMPOS[name].label}: valor atual inválido.`
    ),
  ];

  return (
    <>
      <form
        className="admin-settings-form"
        onSubmit={handleSubmit(revisar)}
        noValidate
      >
        {avisos.length > 0 && (
          <div className="admin-settings-aviso" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>
                Há configurações pendentes: o frete e os preços podem ficar
                indisponíveis até que sejam corrigidas.
              </strong>
              <ul>
                {avisos.map((aviso) => (
                  <li key={aviso}>{aviso}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <Card className="admin-settings-card">
          <Card.Content>
            <h2 className="admin-settings-card-titulo">Frete</h2>
            <p className="admin-settings-card-sub">
              Entrega local, calculada pela distância entre o CEP de origem e o
              CEP do cliente.
            </p>

            <div className="admin-settings-grade">
              {campoMoney(
                "freteGratisAcimaDe",
                "Frete grátis acima de",
                "Pedidos com subtotal acima deste valor não pagam frete (o valor exato ainda paga)."
              )}

              <div className="admin-settings-campo">
                {marca("origemCep")}
                <Controller
                  control={control}
                  name="origemCep"
                  rules={{
                    validate: (value) =>
                      onlyDigits(value).length === 8 ||
                      "Informe o CEP com 8 dígitos.",
                  }}
                  render={({ field, fieldState }) => (
                    <Input
                      label="CEP de origem"
                      aria-label="CEP de origem"
                      inputMode="numeric"
                      placeholder="00000-000"
                      maxLength={9}
                      value={field.value}
                      onChange={(event) =>
                        field.onChange(maskCep(event.target.value))
                      }
                      onBlur={field.onBlur}
                      error={fieldState.error?.message}
                      helperText="Endereço da loja. É conferido no serviço de CEP ao salvar."
                      fullWidth
                    />
                  )}
                />
              </div>
            </div>

            <fieldset className="admin-settings-faixas">
              <legend>Faixas por distância</legend>

              <div className="admin-settings-faixa">
                <span className="admin-settings-faixa-nome">Faixa 1</span>
                {campoKm(
                  "faixa1MaxKm",
                  "Faixa 1 — até",
                  (km, values) =>
                    km < parseDecimal(values.faixa2MaxKm) ||
                    "Deve ser menor que a distância da faixa 2."
                )}
                {campoMoney(
                  "faixa1Valor",
                  "Faixa 1 — valor",
                  undefined,
                  ateFaixa(
                    "faixa2Valor",
                    "Deve ser menor ou igual ao valor da faixa 2."
                  )
                )}
              </div>

              <div className="admin-settings-faixa">
                <span className="admin-settings-faixa-nome">Faixa 2</span>
                {campoKm("faixa2MaxKm", "Faixa 2 — até")}
                {campoMoney(
                  "faixa2Valor",
                  "Faixa 2 — valor",
                  undefined,
                  ateFaixa(
                    "faixa3Valor",
                    "Deve ser menor ou igual ao valor da faixa 3."
                  )
                )}
              </div>

              <div className="admin-settings-faixa">
                <span className="admin-settings-faixa-nome">Faixa 3</span>
                <p className="admin-settings-faixa-acima">Acima da faixa 2</p>
                {campoMoney("faixa3Valor", "Faixa 3 — valor")}
              </div>

              <p className="admin-settings-resumo" aria-live="polite">
                {resumoValido
                  ? `De 0 a ${kmTexto(km1)} km: ${formatMoney(parseDecimal(v.faixa1Valor))} · acima de ${kmTexto(km1)} até ${kmTexto(km2)} km: ${formatMoney(parseDecimal(v.faixa2Valor))} · acima de ${kmTexto(km2)} km: ${formatMoney(parseDecimal(v.faixa3Valor))} · grátis acima de ${formatMoney(parseDecimal(v.freteGratisAcimaDe))}. Os limites são inclusivos (exatamente ${kmTexto(km1)} km ainda é a faixa 1).`
                  : "Complete as faixas para ver o resumo."}
              </p>
            </fieldset>

            <div className="admin-settings-campo">
              {marca("cidadesCobertura")}
              <span className="admin-settings-rotulo">Cidades atendidas</span>
              <p className="admin-settings-card-sub">
                Só há entrega local para CEPs destes municípios.
              </p>
              <Controller
                control={control}
                name="cidadesCobertura"
                rules={{
                  validate: (value) =>
                    value.length > 0 || "Informe ao menos uma cidade atendida.",
                }}
                render={({ field, fieldState }) => (
                  <CidadesField
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                  />
                )}
              />
            </div>
          </Card.Content>
        </Card>

        <Card className="admin-settings-card">
          <Card.Content>
            <h2 className="admin-settings-card-titulo">Preços adicionais</h2>
            <p className="admin-settings-card-sub">
              Somados ao preço da camisa no carrinho e no pedido.
            </p>

            <div className="admin-settings-grade">
              {campoMoney(
                "personalizacaoPreco",
                "Personalização (nome e número)",
                "Disponível somente em produtos sob encomenda."
              )}
              {campoMoney(
                "tamanhoEspecialPreco",
                "Tamanho especial",
                "Valor padrão do adicional por tamanho. Vale para os tamanhos marcados com adicional padrão nas grades abaixo."
              )}
            </div>
          </Card.Content>
        </Card>

        <p className="admin-settings-nota">
          Os novos valores passam a valer imediatamente no cálculo de preços e
          de frete. Pedidos já realizados não são alterados.
        </p>

        {falha && (
          <div className="admin-settings-erro" role="alert">
            <p>{falha.mensagem}</p>

            {falha.conflito && (
              <Button
                type="button"
                variant="outlined"
                size="sm"
                startIcon={<RefreshCw size={14} aria-hidden="true" />}
                onClick={recarregar}
              >
                Recarregar valores atuais (descarta o que não foi salvo)
              </Button>
            )}
          </div>
        )}

        <div
          className={`admin-settings-acoes ${temAlteracoes ? "pendente" : ""}`}
        >
          <span className="admin-settings-pendentes" aria-live="polite">
            {temAlteracoes
              ? alteracoes.length === 1
                ? "1 alteração não salva"
                : `${alteracoes.length} alterações não salvas`
              : "Nenhuma alteração"}
          </span>

          <div className="admin-settings-botoes">
            <Button
              type="button"
              variant="text"
              color="secondary"
              disabled={!temAlteracoes || salvando}
              onClick={() => {
                setFalha(null);
                reset(toFormValues(settings.valores));
              }}
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              startIcon={<Save size={18} aria-hidden="true" />}
              disabled={!temAlteracoes || salvando}
            >
              Salvar alterações
            </Button>
          </div>
        </div>
      </form>

      <Modal
        open={Boolean(confirmacao)}
        onClose={() => !salvando && setConfirmacao(null)}
        title="Confirmar alterações"
        width={560}
      >
        <p className="admin-settings-modal-texto">
          Estes valores passam a valer imediatamente para a loja:
        </p>

        <ul className="admin-settings-diff">
          {(confirmacao ?? []).map(({ name, antes, depois }) => (
            <li key={name}>
              <strong>{CAMPOS[name].label}</strong>
              <span className="admin-settings-diff-antes">
                {exibir(name, antes)}
              </span>
              <span aria-hidden="true">→</span>
              <span className="admin-settings-diff-depois">
                {exibir(name, depois)}
              </span>
            </li>
          ))}
        </ul>

        <div className="admin-settings-modal-acoes">
          <Button
            variant="text"
            color="secondary"
            onClick={() => setConfirmacao(null)}
            disabled={salvando}
          >
            Voltar e revisar
          </Button>

          <Button ref={confirmarRef} onClick={confirmar} loading={salvando}>
            Confirmar e salvar
          </Button>
        </div>
      </Modal>

      {/* Direto no body: com o menu lateral aberto (celular/tablet), o
          conteúdo do admin fica inerte e a pergunta não poderia ser usada */}
      {createPortal(
        <Modal
          open={Boolean(saida.pendente)}
          onClose={saida.cancelar}
          title="Sair sem salvar?"
          width={480}
          className="admin-settings-saida"
        >
          <p className="admin-settings-modal-texto">
            {naoSalvas === 1
              ? "Há 1 alteração não salva. Se sair agora, ela será descartada."
              : `Há ${naoSalvas} alterações não salvas. Se sair agora, elas serão descartadas.`}
          </p>

          <div className="admin-settings-modal-acoes">
            <Button ref={continuarRef} onClick={saida.cancelar}>
              Continuar editando
            </Button>

            <Button variant="outlined" color="danger" onClick={saida.confirmar}>
              Sair sem salvar
            </Button>
          </div>
        </Modal>,
        document.body
      )}
    </>
  );
}
