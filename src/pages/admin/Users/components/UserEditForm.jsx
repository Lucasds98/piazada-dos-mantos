import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Lock, RefreshCw, Save } from "lucide-react";
import toast from "react-hot-toast";

import { Button, FormGrid, Input, Modal } from "../../../../components/Ui";
import {
  maskCpf,
  maskTelefone,
  onlyDigits,
} from "../../../../mappers/address.mapper";

const CAMPOS = [
  { name: "nome", label: "Nome completo" },
  { name: "telefone", label: "Telefone" },
  { name: "cpf", label: "CPF" },
];

const toFormValues = (user) => ({
  nome: user?.nome ?? "",
  telefone: maskTelefone(user?.telefone ?? ""),
  cpf: maskCpf(user?.cpf ?? ""),
});

// Valor como a API recebe (só dígitos; vazio = remover)
const toApiValue = (name, value) =>
  name === "nome" ? value.trim() : onlyDigits(value);

const exibir = (name, value) => {
  if (!value) return "";
  if (name === "telefone") return maskTelefone(value);
  if (name === "cpf") return maskCpf(value);
  return value;
};

function getSaveError(err) {
  const message = err?.response?.data?.message;

  if (!err?.response) {
    return "Não foi possível conectar ao servidor. Suas alterações continuam no formulário; tente novamente.";
  }

  if (Array.isArray(message)) return message.join(" ");

  if (typeof message === "string" && message) return message;

  return "Não foi possível salvar os dados do usuário.";
}

/**
 * Dados pessoais editáveis pelo admin: nome, telefone e CPF. Antes de gravar,
 * mostra o que muda (antes → depois) e pede confirmação. E-mail, perfil,
 * situação e senha não são editáveis aqui.
 */
export default function UserEditForm({ user, onSave, onReload }) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, dirtyFields, isDirty },
  } = useForm({ defaultValues: toFormValues(user), mode: "onBlur" });

  const [confirmacao, setConfirmacao] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState(null);

  const confirmarRef = useRef(null);

  // Usuário carregado/salvo/recarregado: o formulário reflete o backend
  useEffect(() => {
    reset(toFormValues(user));
  }, [user, reset]);

  useEffect(() => {
    if (confirmacao) confirmarRef.current?.focus();
  }, [confirmacao]);

  function onSubmit(values) {
    const alteracoes = CAMPOS.map(({ name, label }) => ({
      name,
      label,
      antes: user[name] ?? "",
      depois: toApiValue(name, values[name]),
    })).filter(({ antes, depois }) => antes !== depois);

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
      toast.success("Dados do usuário atualizados.");
    } catch (err) {
      console.error(err);

      setConfirmacao(null);
      setFalha({
        conflito: err?.response?.status === 409,
        mensagem: getSaveError(err),
      });
    } finally {
      setSalvando(false);
    }
  }

  async function recarregar() {
    setFalha(null);
    await onReload();
  }

  const alterado = (name) =>
    dirtyFields[name] ? (
      <span className="admin-user-alterado">Alterado</span>
    ) : null;

  const masked = (name, mask, rules, props) => (
    <Controller
      control={control}
      name={name}
      rules={rules}
      render={({ field, fieldState }) => (
        <Input
          {...props}
          value={field.value}
          onChange={(event) => field.onChange(mask(event.target.value))}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          fullWidth
        />
      )}
    />
  );

  return (
    <>
      <form
        className="admin-user-form"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <FormGrid columns={2}>
          <div className="admin-user-campo">
            {alterado("nome")}
            <Input
              label="Nome completo"
              aria-label="Nome completo"
              error={errors.nome?.message}
              fullWidth
              {...register("nome", {
                validate: (value) => !!value.trim() || "Informe o nome.",
                maxLength: {
                  value: 120,
                  message: "O nome deve ter no máximo 120 caracteres.",
                },
              })}
            />
          </div>

          <div className="admin-user-campo">
            <Input
              label="E-mail"
              aria-label="E-mail"
              value={user.email}
              readOnly
              aria-readonly="true"
              rightIcon={<Lock size={16} aria-hidden="true" />}
              helperText="Usado no login; não pode ser alterado por aqui."
              fullWidth
            />
          </div>

          <div className="admin-user-campo">
            {alterado("telefone")}
            {masked(
              "telefone",
              maskTelefone,
              {
                validate: (value) =>
                  !onlyDigits(value) ||
                  [10, 11].includes(onlyDigits(value).length) ||
                  "Informe DDD + número.",
              },
              {
                label: "Telefone",
                "aria-label": "Telefone",
                placeholder: "(41) 99999-9999",
                inputMode: "tel",
                maxLength: 15,
              }
            )}
          </div>

          <div className="admin-user-campo">
            {alterado("cpf")}
            {masked(
              "cpf",
              maskCpf,
              {
                validate: (value) =>
                  !onlyDigits(value) ||
                  onlyDigits(value).length === 11 ||
                  "CPF incompleto.",
              },
              {
                label: "CPF",
                "aria-label": "CPF",
                placeholder: "000.000.000-00",
                inputMode: "numeric",
                maxLength: 14,
              }
            )}
          </div>
        </FormGrid>

        {falha && (
          <div className="admin-user-erro" role="alert">
            <p>{falha.mensagem}</p>

            {falha.conflito && (
              <Button
                type="button"
                variant="outlined"
                size="sm"
                startIcon={<RefreshCw size={14} aria-hidden="true" />}
                onClick={recarregar}
              >
                Recarregar dados (descarta o que não foi salvo)
              </Button>
            )}
          </div>
        )}

        <div className="admin-user-form-acoes">
          <Button
            type="submit"
            startIcon={<Save size={18} aria-hidden="true" />}
            disabled={!isDirty || salvando}
          >
            Revisar e salvar
          </Button>

          {isDirty && (
            <Button
              type="button"
              variant="text"
              color="secondary"
              onClick={() => {
                setFalha(null);
                reset(toFormValues(user));
              }}
              disabled={salvando}
            >
              Descartar alterações
            </Button>
          )}
        </div>
      </form>

      <Modal
        open={Boolean(confirmacao)}
        onClose={() => !salvando && setConfirmacao(null)}
        title="Confirmar alterações"
        width={520}
      >
        <p className="admin-user-modal-texto">
          Os dados de <strong>{user.nome}</strong> serão alterados:
        </p>

        <ul className="admin-user-diff">
          {(confirmacao ?? []).map(({ name, label, antes, depois }) => (
            <li key={name}>
              <strong>{label}</strong>
              <span className="admin-user-diff-antes">
                {exibir(name, antes) || "—"}
              </span>
              <span aria-hidden="true">→</span>
              <span className="admin-user-diff-depois">
                {depois ? exibir(name, depois) : "(será removido)"}
              </span>
            </li>
          ))}
        </ul>

        <div className="admin-user-modal-acoes">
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
    </>
  );
}
