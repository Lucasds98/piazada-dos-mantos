import { Controller, useFormContext } from "react-hook-form";
import { ChevronDown } from "lucide-react";

import "./Select.css";

export default function Select({
  name,
  label,
  error,
  helperText,
  options = [],
  placeholder = "Selecione...",
  fullWidth = false,
  className = "",
  ...props
}) {
  const methods = useFormContext();

  // Uso fora do FormProvider (ex.: {...register("campo")} ou value/onChange).
  // O name precisa chegar ao <select>: o onChange do register identifica o
  // campo por event.target.name; sem ele a escolha não entra no formulário.
  if (!methods || !name) {
    return (
      <div
        className={`mantos-select-wrapper ${
          fullWidth ? "mantos-select-wrapper--full" : ""
        } ${className}`}
      >
        {label && <label className="mantos-select-label">{label}</label>}

        <div
          className={`mantos-select-container ${
            error ? "mantos-select-container--error" : ""
          }`}
        >
          <select className="mantos-select" name={name} {...props}>
            <option value="">{placeholder}</option>

            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <ChevronDown size={18} className="mantos-select-icon" />
        </div>

        {(error || helperText) && (
          <small
            className={`mantos-select-helper ${
              error ? "mantos-select-helper--error" : ""
            }`}
          >
            {error || helperText}
          </small>
        )}
      </div>
    );
  }

  const {
    control,
    formState: { errors },
  } = methods;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div
          className={`mantos-select-wrapper ${
            fullWidth ? "mantos-select-wrapper--full" : ""
          } ${className}`}
        >
          {label && <label className="mantos-select-label">{label}</label>}

          <div
            className={`mantos-select-container ${
              errors[name] ? "mantos-select-container--error" : ""
            }`}
          >
            <select
              {...field}
              {...props}
              className="mantos-select"
              value={field.value ?? ""}
              onChange={(e) => {
                const value = e.target.value;

                field.onChange(value === "" ? null : Number(value));
              }}
            >
              <option value="">{placeholder}</option>

              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <ChevronDown size={18} className="mantos-select-icon" />
          </div>

          {errors[name] && (
            <small className="mantos-select-helper mantos-select-helper--error">
              {errors[name]?.message}
            </small>
          )}
        </div>
      )}
    />
  );
}
