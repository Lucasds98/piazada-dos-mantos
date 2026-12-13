import { useId, useState } from "react";
import { Plus, X } from "lucide-react";

import { Button, Input } from "../../../../components/Ui";

import { normalizeCidade } from "../settingsForm";

const NOME_VALIDO = /^\p{L}[\p{L}' .-]*$/u;

/**
 * Lista de municípios atendidos (gravada pelo backend separada por vírgula).
 * Enter ou "Adicionar" inclui; o × de cada cidade remove.
 */
export default function CidadesField({ value, onChange, error }) {
  const [nova, setNova] = useState("");
  const [aviso, setAviso] = useState("");
  const listaId = useId();

  function adicionar() {
    const nome = nova.trim().replace(/\s+/g, " ");

    if (!nome) return;

    if (nome.length > 60 || !NOME_VALIDO.test(nome)) {
      setAviso("Use apenas letras, espaços, hífen ou apóstrofo (sem vírgula).");
      return;
    }

    if (
      value.some((cidade) => normalizeCidade(cidade) === normalizeCidade(nome))
    ) {
      setAviso(`"${nome}" já está na lista.`);
      return;
    }

    onChange([...value, nome]);
    setNova("");
    setAviso("");
  }

  return (
    <div className="admin-settings-cidades">
      <div className="admin-settings-cidades-nova">
        <Input
          label="Adicionar cidade"
          aria-label="Adicionar cidade"
          placeholder="Ex.: Colombo"
          value={nova}
          maxLength={60}
          error={aviso || undefined}
          onChange={(event) => {
            setNova(event.target.value);
            setAviso("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              adicionar();
            }
          }}
          fullWidth
        />

        <Button
          type="button"
          variant="outlined"
          startIcon={<Plus size={16} aria-hidden="true" />}
          onClick={adicionar}
          disabled={!nova.trim()}
        >
          Adicionar
        </Button>
      </div>

      <p className="admin-settings-cidades-titulo" id={listaId}>
        {value.length === 1
          ? "1 cidade atendida"
          : `${value.length} cidades atendidas`}
      </p>

      <ul className="admin-settings-cidades-lista" aria-labelledby={listaId}>
        {value.map((cidade) => (
          <li key={normalizeCidade(cidade)}>
            <span>{cidade}</span>
            <button
              type="button"
              aria-label={`Remover ${cidade}`}
              onClick={() => onChange(value.filter((item) => item !== cidade))}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p className="admin-settings-erro-campo" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
