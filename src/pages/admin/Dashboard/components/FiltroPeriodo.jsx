import { useState } from "react";

import {
  DATA_MINIMA,
  PERIODOS,
  paraDataISO,
  somarDias,
  validarDatas,
} from "../../../../utils/dashboard";

/** Períodos prontos e datas livres. Só avisa a tela com datas válidas. */
export default function FiltroPeriodo({ intervalo, onChange }) {
  const [datas, setDatas] = useState(() => datasDoIntervalo(intervalo));

  const personalizado = intervalo.periodo === "personalizado";
  const erro = personalizado ? validarDatas(datas.de, datas.ate) : null;
  const hoje = paraDataISO(new Date());

  function escolher(periodo) {
    if (periodo !== "personalizado") {
      onChange({ periodo });
      return;
    }

    // Parte das datas que já estão na tela
    const iniciais = datasDoIntervalo(intervalo);

    setDatas(iniciais);
    onChange({ periodo, ...iniciais });
  }

  function mudarData(campo, valor) {
    const novas = { ...datas, [campo]: valor };

    setDatas(novas);

    if (!validarDatas(novas.de, novas.ate)) {
      onChange({ periodo: "personalizado", ...novas });
    }
  }

  return (
    <div className="painel-filtro">
      <div
        className="painel-filtro__opcoes"
        role="group"
        aria-label="Período dos indicadores"
      >
        {PERIODOS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={intervalo.periodo === value}
            onClick={() => escolher(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {personalizado && (
        <div className="painel-filtro__datas">
          {[
            ["de", "De"],
            ["ate", "Até"],
          ].map(([campo, rotulo]) => (
            <label key={campo} htmlFor={`painel-${campo}`}>
              {rotulo}
              <input
                id={`painel-${campo}`}
                type="date"
                min={DATA_MINIMA}
                max={hoje}
                value={datas[campo]}
                aria-invalid={Boolean(erro)}
                aria-describedby={erro ? "painel-datas-erro" : undefined}
                onChange={(event) => mudarData(campo, event.target.value)}
              />
            </label>
          ))}

          {erro && (
            <p id="painel-datas-erro" role="alert">
              {erro} Os números continuam no período anterior.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function datasDoIntervalo({ inicio, fim }) {
  const ate = somarDias(fim, -1);

  return {
    de: paraDataISO(inicio ?? somarDias(ate, -29)),
    ate: paraDataISO(ate),
  };
}
