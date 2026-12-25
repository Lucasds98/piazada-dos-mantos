import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";

import useCountries from "../../../hooks/useCountries";
import useSports from "../../../hooks/useSports";

import {
  Button,
  Input,
  Modal,
  Select,
  //   UploadImage,
} from "../../../components/Ui";

export default function LeagueModal({ open, league, onClose, onSave }) {
  const { countries } = useCountries();
  const { sports } = useSports();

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
      sportId: "",
    },
  });

  const nome = useWatch({
    control,
    name: "nome",
  });

  //   const logo = useWatch({
  //     control,
  //     name: "logo",
  //   });

  // Reinicia a cada abertura: o modal fica montado com open=false, então sem
  // isto um novo cadastro reaproveitaria valores e erros da abertura anterior
  // (fechar sem salvar, salvar, reabrir a mesma edição). Só roda quando o
  // modal abre ou troca de registro: não apaga o que está sendo digitado.
  useEffect(() => {
    if (!open) return;

    if (league) {
      reset({
        nome: league.nome || "",
        slug: league.slug || "",
        logo: league.logo || "",
        countryId: league.countryId || "",
        sportId: league.sportId || "",
      });

      return;
    }

    reset({
      nome: "",
      slug: "",
      logo: "",
      countryId: "",
      sportId: "",
    });
  }, [open, league, reset]);

  useEffect(() => {
    if (league) return;

    const slug = (nome || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");

    setValue("slug", slug);
  }, [nome, league, setValue]);

  const countryOptions = useMemo(
    () =>
      countries.map((country) => ({
        value: country.id,
        label: country.nome,
      })),
    [countries]
  );

  const sportOptions = useMemo(
    () =>
      sports.map((sport) => ({
        value: sport.id,
        label: sport.nome,
      })),
    [sports]
  );

  async function submit(data) {
    await onSave({
      ...league,
      ...data,
      countryId: Number(data.countryId),
      sportId: Number(data.sportId),
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={league ? "Editar Liga" : "Nova Liga"}
      width={650}
    >
      <form onSubmit={handleSubmit(submit)}>
        <Input
          label="Nome"
          placeholder="Premier League"
          error={errors.nome?.message}
          {...register("nome", {
            required: "Informe o nome.",
          })}
        />

        <Input
          label="Slug"
          placeholder="premier-league"
          error={errors.slug?.message}
          {...register("slug", {
            required: "Informe o slug.",
          })}
        />

        <Select
          label="Esporte"
          options={sportOptions}
          error={errors.sportId?.message}
          {...register("sportId", {
            required: "Selecione um esporte.",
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
          placeholder="https://piazadadosmantos.com/imagens/leagues/brasileirao.png"
          error={errors.logo?.message}
          {...register("logo", {
            required: "Informe a URL do escudo.",
          })}
        />

        {/* <UploadImage
          label="Escudo"
          value={logo}
          onChange={(file) => {
            if (!file) {
              setValue("logo", "");
              return;
            }

            const preview = URL.createObjectURL(file);

            setValue("logo", preview);
          }}
        /> */}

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
