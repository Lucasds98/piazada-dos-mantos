import { useForm, useWatch } from "react-hook-form";
import { KeyRound } from "lucide-react";
import toast from "react-hot-toast";

import { Button, PasswordInput } from "../../../components/Ui";
import PasswordStrength from "../../../components/auth/PasswordStrength";
import getApiErrorMessage from "../../../utils/getApiErrorMessage";

// Mesma regra do cadastro (backend: auth/dto/register.dto.ts)
const SENHA_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/;

const VAZIO = { senhaAtual: "", novaSenha: "", confirmacaoSenha: "" };

/** Troca de senha com a senha atual (o backend grava somente o hash). */
export default function Seguranca({ account }) {
  const { profile, changePassword } = account;

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: VAZIO, mode: "onBlur" });

  const novaSenha = useWatch({ control, name: "novaSenha" });

  // Conta criada por login social não tem senha local
  const semSenhaLocal = profile && profile.provider !== "LOCAL";

  async function onSubmit(values) {
    try {
      await changePassword(values);

      toast.success("Senha alterada com sucesso.");
      reset(VAZIO);
    } catch (err) {
      console.error(err);

      toast.error(getApiErrorMessage(err, "Não foi possível alterar a senha."));
    }
  }

  return (
    <form
      className="minha-conta-form minha-conta-form-senha"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      {semSenhaLocal && (
        <p className="minha-conta-aviso" role="note">
          Sua conta foi criada com login social e pode não ter senha cadastrada.
          Nesse caso, saia da conta e use &quot;Esqueci minha senha&quot; na
          tela de login para criar uma.
        </p>
      )}

      <PasswordInput
        label="Senha atual"
        aria-label="Senha atual"
        autoComplete="current-password"
        error={!!errors.senhaAtual}
        helperText={errors.senhaAtual?.message}
        fullWidth
        {...register("senhaAtual", {
          required: "Informe a senha atual.",
        })}
      />

      <PasswordInput
        label="Nova senha"
        aria-label="Nova senha"
        autoComplete="new-password"
        error={!!errors.novaSenha}
        helperText={errors.novaSenha?.message}
        fullWidth
        {...register("novaSenha", {
          required: "Informe a nova senha.",
          minLength: {
            value: 8,
            message: "A senha deve possuir pelo menos 8 caracteres.",
          },
          pattern: {
            value: SENHA_PATTERN,
            message:
              "Use letras maiúsculas e minúsculas, um número e um caractere especial.",
          },
          validate: (value, values) =>
            value !== values.senhaAtual ||
            "A nova senha deve ser diferente da senha atual.",
        })}
      />

      {novaSenha && <PasswordStrength password={novaSenha} />}

      <PasswordInput
        label="Confirmar nova senha"
        aria-label="Confirmar nova senha"
        autoComplete="new-password"
        error={!!errors.confirmacaoSenha}
        helperText={errors.confirmacaoSenha?.message}
        fullWidth
        {...register("confirmacaoSenha", {
          required: "Confirme a nova senha.",
          validate: (value, values) =>
            value === values.novaSenha ||
            "A confirmação não confere com a nova senha.",
        })}
      />

      <p className="minha-conta-nota">
        Esqueceu a senha atual? Saia da conta e use &quot;Esqueci minha
        senha&quot; na tela de login.
      </p>

      <div className="minha-conta-acoes">
        <Button
          type="submit"
          startIcon={<KeyRound size={18} />}
          loading={isSubmitting}
        >
          Alterar senha
        </Button>
      </div>
    </form>
  );
}
