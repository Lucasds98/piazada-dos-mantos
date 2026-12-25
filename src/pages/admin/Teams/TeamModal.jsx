import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";

import useCountries from "../../../hooks/useCountries";

import { Button, Input, Modal, Select } from "../../../components/Ui";
import useLeagues from "../../../hooks/useLeague";

export default function TeamModal({ open, team, onClose, onSave }) {
  const { countries } = useCountries();

  const { leagues } = useLeagues();

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      nome: "",
      slug: "",
      logo: "",
      countryId: "",
      leagueId: "",
    },
  });

  const nome = useWatch({
    control,
    name: "nome",
  });

  // Reinicia a cada abertura: o modal fica montado com open=false, então sem
  // isto um novo cadastro reaproveitaria valores e erros da abertura anterior
  // (fechar sem salvar, salvar, reabrir a mesma edição). Só roda quando o
  // modal abre ou troca de registro: não apaga o que está sendo digitado.
  useEffect(() => {
    if (!open) return;

    if (team) {
      reset({
        nome: team.nome || "",
        slug: team.slug || "",
        logo: team.logo || "",
        countryId: team.countryId || "",
        leagueId: team.leagueId || "",
      });

      return;
    }

    reset({
      nome: "",
      slug: "",
      logo: "",
      countryId: "",
      leagueId: "",
    });
  }, [open, team, reset]);

  useEffect(() => {
    if (team) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");

    setValue("slug", slug);
  }, [nome, team, setValue]);

  const countryOptions = useMemo(
    () =>
      countries.map((country) => ({
        value: country.id,
        label: country.nome,
      })),
    [countries]
  );

  const leagueOptions = useMemo(
    () =>
      leagues.map((league) => ({
        value: league.id,
        label: league.nome,
      })),
    [leagues]
  );

  async function submit(data) {
    await onSave({
      ...team,
      ...data,
      countryId: Number(data.countryId),
      leagueId: Number(data.leagueId),
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={team ? "Editar Time" : "Novo Time"}
      width={650}
    >
      <form onSubmit={handleSubmit(submit)}>
        <Input
          label="Nome"
          placeholder="Flamengo"
          error={errors.nome?.message}
          {...register("nome", {
            required: "Informe o nome.",
          })}
        />

        <Input
          label="Slug"
          placeholder="flamengo"
          error={errors.slug?.message}
          {...register("slug", {
            required: "Informe o slug.",
          })}
        />

        <Select
          label="Liga"
          options={leagueOptions}
          error={errors.leagueId?.message}
          {...register("leagueId", {
            required: "Selecione uma liga.",
          })}
        />

        <Select
          label="País"
          options={countryOptions}
          error={errors.countryId?.message}
          {...register("countryId", {
            required: "Selecione um país.",
          })}
        />

        <Input
          label="Escudo"
          placeholder="https://piazadadosmantos.com/imagens/teams/flamengo.png"
          error={errors.logo?.message}
          {...register("logo")}
        />

        <div className="entity-modal-actions">
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            onClick={onClose}
          >
            Cancelar
          </Button>

          <Button type="submit" loading={isSubmitting}>
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
