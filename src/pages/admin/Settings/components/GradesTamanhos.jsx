import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  Select,
  Skeleton,
  Switch,
} from "../../../../components/Ui";
import useSizeGrades from "../../../../hooks/useSizeGrades";
import {
  ADICIONAL_PADRAO,
  ADICIONAL_PROPRIO,
  SEM_ADICIONAL,
  toSizeGradePayload,
  toSizeRow,
} from "../../../../mappers/size.mapper";
import { formatMoney } from "../../../../utils/cartItem";
import getApiErrorMessage from "../../../../utils/getApiErrorMessage";
import { GRADE_ADULTO, GRADE_INFANTIL } from "../../../../utils/sizeRules";

import { MONEY_PATTERN } from "../settingsForm";

import "./GradesTamanhos.css";

const GRADES = {
  [GRADE_ADULTO]: {
    titulo: "Grade adulto",
    uso: "Usada por todos os produtos que não são Kit infantil.",
  },
  [GRADE_INFANTIL]: {
    titulo: "Grade infantil (Kids)",
    uso: "Usada somente pelos produtos do tipo Kit infantil.",
  },
};

const NOME_MAX = 30;
const TAMANHOS_MAX = 50;

const normalizar = (nome) => nome.trim().replace(/\s+/g, " ").toLowerCase();

/** Erros por linha: { [chave]: { nome?, valorAdicional? } }. */
function validar(rows) {
  const erros = {};

  rows.forEach((row) => {
    const erro = {};
    const nome = normalizar(row.nome);

    if (!nome) {
      erro.nome = "Informe o tamanho.";
    } else if (
      rows.some((outra) => outra !== row && normalizar(outra.nome) === nome)
    ) {
      erro.nome = "Tamanho repetido nesta grade.";
    }

    if (
      row.tipoAdicional === ADICIONAL_PROPRIO &&
      !MONEY_PATTERN.test(row.valorAdicional.trim())
    ) {
      erro.valorAdicional = "Use um valor em reais, ex.: 15,00.";
    }

    if (Object.keys(erro).length) erros[row.chave] = erro;
  });

  return erros;
}

function emUsoTexto(quantidade) {
  return quantidade === 1
    ? "Em uso em 1 versão de produto"
    : `Em uso em ${quantidade} versões de produto`;
}

function GradeEditor({ dados, adicionalPadrao, onSave, onReload, onPendente }) {
  const { titulo, uso } = GRADES[dados.grade];
  const originais = useMemo(() => dados.tamanhos.map(toSizeRow), [dados]);

  const [rows, setRows] = useState(originais);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState(null);
  const novoRef = useRef(0);

  // Carregou, salvou ou recarregou: a lista reflete o backend
  useEffect(() => {
    setRows(originais);
    setMostrarErros(false);
    setFalha(null);
  }, [originais]);

  const payload = toSizeGradePayload(rows, dados);
  const alterada =
    JSON.stringify(payload) !==
    JSON.stringify(toSizeGradePayload(originais, dados));
  const erros = mostrarErros ? validar(rows) : {};

  useEffect(() => {
    onPendente(dados.grade, alterada);
  }, [onPendente, dados.grade, alterada]);

  const alterar = (chave, campos) =>
    setRows((atuais) =>
      atuais.map((row) => (row.chave === chave ? { ...row, ...campos } : row))
    );

  function mover(indice, passo) {
    setRows((atuais) => {
      const novas = [...atuais];
      const [row] = novas.splice(indice, 1);

      novas.splice(indice + passo, 0, row);
      return novas;
    });
  }

  function adicionar() {
    novoRef.current += 1;

    setRows((atuais) => [
      ...atuais,
      {
        chave: `novo-${novoRef.current}`,
        nome: "",
        codigoFornecedor: "",
        ativo: true,
        tipoAdicional: SEM_ADICIONAL,
        valorAdicional: "",
        versoesVinculadas: 0,
      },
    ]);
  }

  async function salvar() {
    if (Object.keys(validar(rows)).length) {
      setMostrarErros(true);
      return;
    }

    setSalvando(true);
    setFalha(null);

    try {
      await onSave(dados.grade, payload);

      toast.success(`${titulo} salva.`);
    } catch (err) {
      console.error(err, err?.response?.data);

      setFalha({
        conflito: err?.response?.status === 409,
        mensagem: getApiErrorMessage(
          err,
          err?.response
            ? "Não foi possível salvar a grade."
            : "Não foi possível conectar ao servidor. Suas alterações continuam na tela; tente novamente."
        ),
      });
    } finally {
      setSalvando(false);
    }
  }

  async function recarregar() {
    try {
      await onReload(dados.grade);
    } catch (err) {
      console.error(err);

      toast.error("Não foi possível recarregar a grade.");
    }
  }

  const opcoesAdicional = [
    { value: SEM_ADICIONAL, label: "Sem adicional" },
    {
      value: ADICIONAL_PADRAO,
      label:
        adicionalPadrao === null
          ? "Padrão (não configurado)"
          : `Padrão (${formatMoney(adicionalPadrao)})`,
    },
    { value: ADICIONAL_PROPRIO, label: "Valor próprio" },
  ];

  return (
    <section className="grade-tamanhos" aria-label={titulo}>
      <h3 className="grade-tamanhos-titulo">{titulo}</h3>
      <p className="admin-settings-card-sub">{uso}</p>

      {rows.length === 0 && (
        <p className="grade-tamanhos-vazia">
          Nenhum tamanho nesta grade. Adicione o primeiro abaixo.
        </p>
      )}

      <ol className="grade-tamanhos-lista">
        {rows.map((row, indice) => {
          const nome = row.nome.trim() || `tamanho ${indice + 1}`;
          const emUso = row.versoesVinculadas > 0;

          return (
            <li key={row.chave} className="grade-tamanhos-linha">
              <div className="grade-tamanhos-ordem">
                <IconButton
                  type="button"
                  size="sm"
                  aria-label={`Subir ${nome}`}
                  disabled={indice === 0 || salvando}
                  onClick={() => mover(indice, -1)}
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </IconButton>
                <span aria-label={`Posição ${indice + 1}`}>{indice + 1}</span>
                <IconButton
                  type="button"
                  size="sm"
                  aria-label={`Descer ${nome}`}
                  disabled={indice === rows.length - 1 || salvando}
                  onClick={() => mover(indice, 1)}
                >
                  <ArrowDown size={16} aria-hidden="true" />
                </IconButton>
              </div>

              <Input
                label="Tamanho"
                aria-label={`Tamanho na posição ${indice + 1}`}
                value={row.nome}
                maxLength={NOME_MAX}
                disabled={salvando}
                error={erros[row.chave]?.nome}
                onChange={(event) =>
                  alterar(row.chave, { nome: event.target.value })
                }
                fullWidth
              />

              <Select
                label="Adicional no preço"
                aria-label={`Adicional de ${nome}`}
                className="grade-tamanhos-adicional"
                placeholder="Selecione..."
                options={opcoesAdicional}
                value={row.tipoAdicional}
                disabled={salvando}
                onChange={(event) =>
                  alterar(row.chave, {
                    tipoAdicional: event.target.value || SEM_ADICIONAL,
                  })
                }
                fullWidth
              />

              {row.tipoAdicional === ADICIONAL_PROPRIO ? (
                <Input
                  label="Valor"
                  aria-label={`Valor do adicional de ${nome}`}
                  inputMode="decimal"
                  placeholder="0,00"
                  leftIcon={<span className="admin-settings-unidade">R$</span>}
                  value={row.valorAdicional}
                  disabled={salvando}
                  error={erros[row.chave]?.valorAdicional}
                  onChange={(event) =>
                    alterar(row.chave, { valorAdicional: event.target.value })
                  }
                  fullWidth
                />
              ) : (
                <span className="grade-tamanhos-sem-valor" />
              )}

              <Input
                label="Cód. fornecedor"
                aria-label={`Código do fornecedor de ${nome}`}
                value={row.codigoFornecedor}
                maxLength={50}
                disabled={salvando}
                onChange={(event) =>
                  alterar(row.chave, { codigoFornecedor: event.target.value })
                }
                fullWidth
              />

              <div className="grade-tamanhos-acoes">
                <Switch
                  checked={row.ativo}
                  disabled={salvando}
                  label={row.ativo ? "Ativo" : "Inativo"}
                  aria-label={`${nome} ativo`}
                  onChange={(event) =>
                    alterar(row.chave, { ativo: event.target.checked })
                  }
                />

                <IconButton
                  type="button"
                  size="sm"
                  aria-label={`Remover ${nome}`}
                  title={emUso ? emUsoTexto(row.versoesVinculadas) : undefined}
                  disabled={emUso || salvando}
                  onClick={() =>
                    setRows((atuais) =>
                      atuais.filter((item) => item.chave !== row.chave)
                    )
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </div>

              {emUso && (
                <small className="grade-tamanhos-uso">
                  {emUsoTexto(row.versoesVinculadas)}: não pode ser removido.
                </small>
              )}
            </li>
          );
        })}
      </ol>

      <Button
        type="button"
        variant="outlined"
        size="sm"
        startIcon={<Plus size={16} aria-hidden="true" />}
        disabled={salvando || rows.length >= TAMANHOS_MAX}
        onClick={adicionar}
      >
        Adicionar tamanho
      </Button>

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
              Recarregar esta grade (descarta o que não foi salvo)
            </Button>
          )}
        </div>
      )}

      <div className="admin-settings-acoes">
        <span className="admin-settings-pendentes" aria-live="polite">
          {!alterada
            ? "Nenhuma alteração"
            : payload.removidos.length
              ? `Alterações não salvas (${payload.removidos.length} a remover)`
              : "Alterações não salvas"}
        </span>

        <div className="admin-settings-botoes">
          <Button
            type="button"
            variant="text"
            color="secondary"
            disabled={!alterada || salvando}
            onClick={() => {
              setRows(originais);
              setMostrarErros(false);
              setFalha(null);
            }}
          >
            Cancelar
          </Button>

          <Button
            type="button"
            startIcon={<Save size={18} aria-hidden="true" />}
            disabled={!alterada}
            loading={salvando}
            onClick={salvar}
          >
            Salvar grade
          </Button>
        </div>
      </div>
    </section>
  );
}

/**
 * Grades de tamanhos adulto e infantil. O produto usa uma ou outra conforme o
 * tipo; a posição só define a ordem de exibição e não interfere no preço.
 *
 * adicionalPadrao: valor atual de "Tamanho especial" (null = não configurado).
 * onPendentes: informa quantas grades têm alterações não salvas.
 */
export default function GradesTamanhos({ adicionalPadrao, onPendentes }) {
  const { grades, loading, error, reload, saveGrade, reloadGrade } =
    useSizeGrades();

  const [pendentes, setPendentes] = useState({});
  const quantidade = Object.values(pendentes).filter(Boolean).length;

  useEffect(() => {
    onPendentes(quantidade);
  }, [onPendentes, quantidade]);

  const marcarPendente = useMemo(
    () => (grade, pendente) =>
      setPendentes((atuais) => ({ ...atuais, [grade]: pendente })),
    []
  );

  // Link direto para esta seção (/admin/settings#grades-de-tamanhos)
  const { hash } = useLocation();
  const secaoRef = useRef(null);

  useEffect(() => {
    if (hash === "#grades-de-tamanhos") secaoRef.current?.scrollIntoView?.();
  }, [hash]);

  return (
    <div id="grades-de-tamanhos" ref={secaoRef}>
      <Card className="admin-settings-card">
        <Card.Content>
          <h2 className="admin-settings-card-titulo">Grades de tamanhos</h2>
          <p className="admin-settings-card-sub">
            O produto usa a grade do seu tipo automaticamente. A ordem é a de
            exibição na loja e não muda o preço: o adicional é definido em cada
            tamanho. Cada grade é salva separadamente.
          </p>

          {loading && !grades ? (
            <div aria-busy="true">
              <Skeleton variant="rect" height={260} radius={12} />
            </div>
          ) : error && !grades ? (
            <EmptyState
              title="Não foi possível carregar as grades de tamanhos."
              description="Verifique sua conexão e tente novamente."
              action={<Button onClick={reload}>Tentar novamente</Button>}
            />
          ) : (
            grades.map((dados) => (
              <GradeEditor
                key={dados.grade}
                dados={dados}
                adicionalPadrao={adicionalPadrao}
                onSave={saveGrade}
                onReload={reloadGrade}
                onPendente={marcarPendente}
              />
            ))
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
