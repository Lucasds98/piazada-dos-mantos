import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  Button,
  Card,
  EmptyState,
  Pagination,
  Select,
  Skeleton,
  SkeletonRegion,
} from "../../../components/Ui";
import { EntitySearch } from "../../../components/Entity";

import useAdminUsers from "../../../hooks/useAdminUsers";

import UsersTable from "./components/UsersTable";
import {
  getUserLoadError,
  PERFIL_OPTIONS,
  SITUACAO_OPTIONS,
} from "./userLabels";

import "./Users.css";

const LIMIT = 20;
const BUSCA_DEBOUNCE_MS = 400;

const oneOf = (value, options) =>
  options.some((option) => option.value === value) ? value : "";

/**
 * Admin: usuários com busca (nome, e-mail, CPF), filtros e paginação feitos
 * no backend. Os filtros ficam na URL para o "voltar" do detalhe manter a
 * mesma página.
 */
export default function Users() {
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const busca = (params.get("busca") ?? "").trim();
  const perfil = oneOf(params.get("perfil"), PERFIL_OPTIONS);
  const situacao = oneOf(params.get("situacao"), SITUACAO_OPTIONS);

  const { users, total, totalPages, loading, refreshing, error, reload } =
    useAdminUsers({
      page,
      limit: LIMIT,
      busca,
      perfil,
      situacao,
    });

  // Vazio = remove da URL; mudar filtro volta para a página 1
  const update = useCallback(
    (changes, { replace = false } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);

          Object.entries(changes).forEach(([key, value]) => {
            if (value && value !== 1) next.set(key, String(value));
            else next.delete(key);
          });

          return next;
        },
        { replace }
      );
    },
    [setParams]
  );

  // Campo de busca com debounce (a URL só muda depois da pausa)
  const [termo, setTermo] = useState(busca);

  useEffect(() => {
    setTermo((atual) => (atual.trim() === busca ? atual : busca));
  }, [busca]);

  useEffect(() => {
    if (termo.trim() === busca) return undefined;

    const timer = setTimeout(
      () => update({ busca: termo.trim(), page: 1 }, { replace: true }),
      BUSCA_DEBOUNCE_MS
    );

    return () => clearTimeout(timer);
  }, [termo, busca, update]);

  // Página além do fim (ex.: filtro reduziu o total) → última página
  useEffect(() => {
    if (!loading && !error && total > 0 && page > totalPages) {
      update({ page: totalPages }, { replace: true });
    }
  }, [loading, error, total, page, totalPages, update]);

  const temFiltro = Boolean(busca || perfil || situacao);

  function limparFiltros() {
    setTermo("");
    update({ busca: "", perfil: "", situacao: "", page: 1 });
  }

  // Mesmo skeleton de antes, agora anunciado a leitores de tela
  const skeleton = (
    <SkeletonRegion
      label="Carregando usuários..."
      className="admin-users-skeleton"
    >
      {[1, 2, 3, 4, 5].map((item) => (
        <Skeleton key={item} variant="rect" height={56} radius={10} />
      ))}
    </SkeletonRegion>
  );

  // Troca de página/filtro → skeleton só no lugar da tabela; recarga dos
  // mesmos dados → tabela esmaecida
  const trocandoConsulta = loading && !refreshing;

  let content;

  if (trocandoConsulta && !users.length) {
    content = skeleton;
  } else if (error) {
    const falha = getUserLoadError(error, { lista: true });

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
  } else if (!users.length) {
    content = temFiltro ? (
      <EmptyState
        title="Nenhum usuário encontrado com esses filtros."
        description="Confira a busca (nome, e-mail ou CPF) e os filtros."
        action={<Button onClick={limparFiltros}>Limpar filtros</Button>}
      />
    ) : (
      <EmptyState
        title="Nenhum usuário cadastrado."
        description="Os usuários aparecem aqui assim que criarem uma conta."
      />
    );
  } else {
    content = (
      <div
        className={`admin-users-resultado ${refreshing ? "carregando" : ""}`}
        aria-busy={refreshing}
      >
        {trocandoConsulta ? skeleton : <UsersTable users={users} />}

        <div className="admin-users-paginacao">
          <span>
            Página {Math.min(page, totalPages)} de {totalPages}
          </span>

          <Pagination
            page={Math.min(page, totalPages)}
            totalPages={totalPages}
            onChange={(next) => update({ page: next })}
          />
        </div>
      </div>
    );
  }

  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>Usuários</h1>

          <p>Localize clientes e consulte ou corrija seus dados.</p>
        </div>

        <div className="admin-users-toolbar">
          <div className="admin-users-busca">
            <EntitySearch
              value={termo}
              onChange={(event) => setTermo(event.target.value)}
              placeholder="Nome, e-mail ou CPF..."
            />
          </div>

          <Select
            aria-label="Filtrar por perfil"
            placeholder="Todos os perfis"
            options={PERFIL_OPTIONS}
            value={perfil}
            onChange={(event) =>
              update({ perfil: event.target.value, page: 1 })
            }
          />

          <Select
            aria-label="Filtrar por situação"
            placeholder="Todas as situações"
            options={SITUACAO_OPTIONS}
            value={situacao}
            onChange={(event) =>
              update({ situacao: event.target.value, page: 1 })
            }
          />
        </div>

        {!error && (users.length > 0 || !loading) && (
          <p className="admin-users-contagem" aria-live="polite">
            {total === 1 ? "1 usuário" : `${total} usuários`}
            {temFiltro ? " encontrados" : ""}
          </p>
        )}

        {content}
      </Card.Content>
    </Card>
  );
}
