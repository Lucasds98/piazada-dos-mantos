import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
} from "../../../components/Ui";
import AddressList from "../../../components/Address/AddressList";

import { useAuthContext } from "../../../contexts/AuthContext";
import useAdminUser from "../../../hooks/useAdminUser";
import { formatMoney } from "../../../utils/cartItem";
import {
  formatOrderDate,
  getOrderStatusColor,
  getOrderStatusLabel,
} from "../../../utils/order";

import UserEditForm from "./components/UserEditForm";
import {
  getPerfilColor,
  getUserLoadError,
  PERFIL_LABEL,
  PROVIDER_LABEL,
} from "./userLabels";

import "./Users.css";

const ID_VALIDO = /^[1-9]\d*$/;

/** Admin: detalhe do usuário (dados, endereços e pedidos) + edição. */
export default function UserDetail() {
  const { id } = useParams();
  const location = useLocation();

  // Volta para a mesma página/filtros da lista, quando veio de lá
  const voltar = `/admin/users${location.state?.voltar ?? ""}`;

  return (
    <div className="admin-user">
      <Link to={voltar} className="admin-user-voltar">
        <ArrowLeft size={16} aria-hidden="true" />
        Usuários
      </Link>

      {ID_VALIDO.test(id ?? "") ? (
        <UserDetailContent key={id} id={id} />
      ) : (
        <NaoEncontrado />
      )}
    </div>
  );
}

function NaoEncontrado() {
  const navigate = useNavigate();

  return (
    <EmptyState
      title="Usuário não encontrado."
      action={
        <Button onClick={() => navigate("/admin/users")}>Ver usuários</Button>
      }
    />
  );
}

function UserDetailContent({ id }) {
  const { user, loading, error, reload, saveUser } = useAdminUser(id);
  const { user: logado, reloadUser } = useAuthContext();

  async function salvar(changes) {
    const updated = await saveUser(changes);

    // Editou a própria conta: o header reflete o novo nome
    if (updated.id === logado?.id) await reloadUser();

    return updated;
  }

  if (loading && !user) {
    return (
      <div className="admin-user-layout" aria-busy="true">
        <Skeleton variant="rect" height={420} radius={14} />
        <Skeleton variant="rect" height={320} radius={14} />
      </div>
    );
  }

  if (error && !user) {
    const falha = getUserLoadError(error);

    if (falha.notFound) return <NaoEncontrado />;

    return (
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
  }

  const { pedidos, enderecos } = user;

  return (
    <>
      <header className="admin-user-cabecalho">
        <div>
          <h1>{user.nome}</h1>
          <p>{user.email}</p>
        </div>

        <div className="admin-user-badges">
          <Badge color={getPerfilColor(user.perfil)} variant="outlined">
            {PERFIL_LABEL[user.perfil] ?? user.perfil}
          </Badge>
          <Badge color={user.ativo ? "success" : "danger"} variant="outlined">
            {user.ativo ? "Ativo" : "Inativo"}
          </Badge>
        </div>
      </header>

      <div className="admin-user-layout">
        <div className="admin-user-principal">
          <Card className="admin-user-card">
            <Card.Content>
              <h2 className="admin-user-card-titulo">Dados pessoais</h2>

              <UserEditForm user={user} onSave={salvar} onReload={reload} />
            </Card.Content>
          </Card>

          <Card className="admin-user-card">
            <Card.Content>
              <h2 className="admin-user-card-titulo">
                Pedidos <span>({pedidos.total})</span>
              </h2>

              {pedidos.recentes.length ? (
                <>
                  <ul className="admin-user-pedidos">
                    {pedidos.recentes.map((order) => (
                      <li key={order.id}>
                        <Link
                          to={`/admin/orders/${order.id}`}
                          className="admin-user-pedido"
                          aria-label={`Abrir pedido ${order.codigo}`}
                        >
                          <span className="admin-user-pedido-codigo">
                            {order.codigo}
                          </span>
                          <span className="admin-user-pedido-data">
                            {formatOrderDate(order.createdAt)}
                          </span>
                          <Badge
                            color={getOrderStatusColor(order.status)}
                            variant="outlined"
                            size="sm"
                          >
                            {getOrderStatusLabel(order.status)}
                          </Badge>
                          <span className="admin-user-pedido-etapa">
                            {order.acompanhamentoAtual?.rotulo ?? "—"}
                          </span>
                          <strong className="admin-user-pedido-total">
                            {formatMoney(order.total)}
                          </strong>
                        </Link>
                      </li>
                    ))}
                  </ul>

                  {pedidos.total > pedidos.recentes.length && (
                    <p className="admin-user-nota">
                      Mostrando os {pedidos.recentes.length} pedidos mais
                      recentes de {pedidos.total}.
                    </p>
                  )}
                </>
              ) : (
                <p className="admin-user-nota">Nenhum pedido realizado.</p>
              )}
            </Card.Content>
          </Card>

          <Card className="admin-user-card">
            <Card.Content>
              <h2 className="admin-user-card-titulo">
                Endereços <span>({enderecos.length})</span>
              </h2>

              {enderecos.length ? (
                <AddressList addresses={enderecos} />
              ) : (
                <p className="admin-user-nota">Nenhum endereço cadastrado.</p>
              )}

              <p className="admin-user-nota">
                Os endereços são gerenciados pelo próprio cliente em Minha
                Conta. Cada pedido guarda uma cópia do endereço de entrega.
              </p>
            </Card.Content>
          </Card>
        </div>

        <aside className="admin-user-lateral">
          <Card className="admin-user-card">
            <Card.Content>
              <h2 className="admin-user-card-titulo">Conta</h2>

              <dl className="admin-user-dados">
                <div>
                  <dt>Perfil</dt>
                  <dd>{PERFIL_LABEL[user.perfil] ?? user.perfil}</dd>
                </div>
                <div>
                  <dt>Situação</dt>
                  <dd>{user.ativo ? "Ativo" : "Inativo"}</dd>
                </div>
                <div>
                  <dt>Login</dt>
                  <dd>{PROVIDER_LABEL[user.provider] ?? user.provider}</dd>
                </div>
                <div>
                  <dt>Cadastro</dt>
                  <dd>{formatOrderDate(user.createdAt, { withTime: true })}</dd>
                </div>
                <div>
                  <dt>Última atualização</dt>
                  <dd>{formatOrderDate(user.updatedAt, { withTime: true })}</dd>
                </div>
                <div>
                  <dt>Pedidos</dt>
                  <dd>{pedidos.total}</dd>
                </div>
                <div>
                  <dt>Favoritos</dt>
                  <dd>{user.favoritos}</dd>
                </div>
              </dl>

              <p className="admin-user-nota admin-user-nota-conta">
                Perfil, situação, e-mail e senha não são alterados por aqui. Se
                precisar trocar a senha, o próprio cliente usa &quot;Esqueci
                minha senha&quot; na tela de login.
              </p>
            </Card.Content>
          </Card>
        </aside>
      </div>
    </>
  );
}
