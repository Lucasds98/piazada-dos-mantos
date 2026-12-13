import { Link, useLocation } from "react-router-dom";

import { Badge } from "../../../../components/Ui";
import { maskTelefone } from "../../../../mappers/address.mapper";
import { formatOrderDate } from "../../../../utils/order";

import { getPerfilColor, PERFIL_LABEL } from "../userLabels";

/**
 * Tabela de usuários (só leitura; cada linha abre o detalhe). Em telas
 * estreitas vira uma lista de cartões (rótulos via data-label).
 */
export default function UsersTable({ users }) {
  const location = useLocation();

  // O detalhe volta para a mesma página/filtros da lista
  const linkState = { voltar: location.search };

  return (
    <div className="entity-table-wrapper">
      <table className="entity-table admin-users-table">
        <thead>
          <tr>
            <th>Usuário</th>
            <th>Telefone</th>
            <th>Perfil</th>
            <th>Situação</th>
            <th>Cadastro</th>
            <th style={{ textAlign: "right" }}>Pedidos</th>
            <th aria-label="Ações" />
          </tr>
        </thead>

        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <td data-label="Usuário">
                <Link
                  to={`/admin/users/${user.id}`}
                  state={linkState}
                  className="admin-users-nome"
                  title={user.nome}
                >
                  {user.nome}
                </Link>
                <span className="admin-users-sub" title={user.email}>
                  {user.email}
                </span>
              </td>

              <td data-label="Telefone">
                {user.telefone ? maskTelefone(user.telefone) : "—"}
              </td>

              <td data-label="Perfil">
                <Badge
                  color={getPerfilColor(user.perfil)}
                  variant="outlined"
                  size="sm"
                >
                  {PERFIL_LABEL[user.perfil] ?? user.perfil}
                </Badge>
              </td>

              <td data-label="Situação">
                <Badge
                  color={user.ativo ? "success" : "danger"}
                  variant="outlined"
                  size="sm"
                >
                  {user.ativo ? "Ativo" : "Inativo"}
                </Badge>
              </td>

              <td data-label="Cadastro">{formatOrderDate(user.createdAt)}</td>

              <td data-label="Pedidos" className="admin-users-pedidos">
                {user.pedidos}
              </td>

              <td className="admin-users-acoes">
                <Link
                  to={`/admin/users/${user.id}`}
                  state={linkState}
                  className="admin-users-abrir"
                  aria-label={`Abrir ${user.nome}`}
                >
                  Abrir
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
